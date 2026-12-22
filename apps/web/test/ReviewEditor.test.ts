import { flushPromises, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h, ref } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@metrack/domain';
import ReviewEditor from '../src/components/ReviewEditor.vue';
import { Session } from '../src/auth/Session';
import { sessionKey } from '../src/auth/sessionKey';
import { ReviewDrafts } from '../src/logic/review/ReviewDrafts';
import { reviewDraftsKey } from '../src/logic/review/reviewDraftsKey';
import { fakeApi } from './fakeApi';
import { mountWithApi } from './mountWithApi';

const HASH_A = 'a'.repeat(64);
const HASH_B = 'b'.repeat(64);

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (cause: unknown) => void;
  const promise = new Promise<T>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  return { promise, resolve, reject };
}

function image(name: string): File {
  return new File([new Uint8Array([1, 2, 3])], name, { type: 'image/png' });
}

const mounted: VueWrapper[] = [];

afterEach(() => {
  vi.unstubAllGlobals();
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
});

async function mountEditor(
  options: {
    uploadImage?: (file: Blob) => Promise<unknown>;
    text?: string;
    saved?: string;
    canUpload?: boolean;
    drafts?: ReviewDrafts;
    draftKey?: string | null;
  } = {},
) {
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL() {} }),
  );
  const drafts = options.drafts ?? new ReviewDrafts(memoryStorage());
  const session = new Session(fakeApi({}));
  session.signedIn({ id: 1, name: 'U', email: null, role: 'trusted' as User['role'] });
  const model = ref(options.text ?? '');
  const Host = defineComponent({
    setup: () => () =>
      h(ReviewEditor, {
        id: 'review',
        modelValue: model.value,
        'onUpdate:modelValue': (value: string) => {
          model.value = value;
        },
        saved: options.saved ?? '',
        draftKey: options.draftKey === undefined ? 'draft' : options.draftKey,
        canUpload: options.canUpload ?? true,
      }),
  });
  const { wrapper: host } = await mountWithApi(
    Host,
    { images: { uploadImage: (options.uploadImage ?? vi.fn()) as never } },
    {},
    { [sessionKey as symbol]: session, [reviewDraftsKey as symbol]: drafts },
  );
  mounted.push(host as VueWrapper);
  const wrapper = host.findComponent(ReviewEditor) as unknown as VueWrapper;
  return { wrapper, host, drafts, model };
}

function textOf(wrapper: VueWrapper): string {
  return (wrapper.get('textarea').element as HTMLTextAreaElement).value;
}

function paste(wrapper: VueWrapper, files: File[]): Event {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files } });
  wrapper.get('textarea').element.dispatchEvent(event);
  return event;
}

describe('ReviewEditor', () => {
  it('inserts a marker for each pasted image at the cursor and swaps it for the stored image', async () => {
    const first = deferred<{ ref: string }>();
    const second = deferred<{ ref: string }>();
    const uploadImage = vi
      .fn()
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);
    const { wrapper, model } = await mountEditor({ uploadImage, text: 'Start. End.' });
    const area = wrapper.get('textarea').element as HTMLTextAreaElement;
    area.setSelectionRange(6, 6);

    const event = paste(wrapper, [image('one.png'), image('two.png')]);
    await flushPromises();
    expect(event.defaultPrevented).toBe(true);
    expect(textOf(wrapper)).toMatch(
      /^Start\.\n\n!\[Uploading image\.\.\.\]\(upload:\w+\)\n\n!\[Uploading image\.\.\.\]\(upload:\w+\)\n\nEnd\.$/,
    );
    expect(wrapper.findAll('[data-test="upload"]')).toHaveLength(2);
    expect(wrapper.emitted('busy')?.at(-1)).toEqual([true]);

    second.resolve({ ref: `/api/images/${HASH_B}` });
    await flushPromises();
    first.resolve({ ref: `/api/images/${HASH_A}` });
    await flushPromises();
    expect(textOf(wrapper)).toBe(
      `Start.\n\n![](/api/images/${HASH_A})\n\n![](/api/images/${HASH_B})\n\nEnd.`,
    );
    expect(model.value).toBe(textOf(wrapper));
    expect(wrapper.findAll('[data-test="upload"]')).toHaveLength(0);
    expect(wrapper.emitted('busy')?.at(-1)).toEqual([false]);
  });

  it('keeps the text when an upload fails and retries it in place', async () => {
    const uploadImage = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ref: `/api/images/${HASH_A}` });
    const { wrapper } = await mountEditor({ uploadImage, text: 'My review' });
    const area = wrapper.get('textarea').element as HTMLTextAreaElement;
    area.setSelectionRange(9, 9);
    paste(wrapper, [image('shot.png')]);
    await flushPromises();

    expect(textOf(wrapper)).toMatch(/^My review\n\n!\[Image not uploaded\]\(upload:\w+\)$/);
    const row = wrapper.get('[data-test="upload"]');
    expect(row.attributes('data-status')).toBe('failed');
    expect(row.text()).toContain('offline');
    expect(wrapper.emitted('busy')?.at(-1)).toEqual([true]);

    await row.get('[data-test="retry"]').trigger('click');
    await flushPromises();
    expect(uploadImage).toHaveBeenCalledTimes(2);
    expect(textOf(wrapper)).toBe(`My review\n\n![](/api/images/${HASH_A})`);
    expect(wrapper.emitted('busy')?.at(-1)).toEqual([false]);
  });

  it('removes a failed image from the text', async () => {
    const uploadImage = vi.fn().mockRejectedValue(new Error('too big'));
    const { wrapper } = await mountEditor({ uploadImage, text: 'Keep this' });
    (wrapper.get('textarea').element as HTMLTextAreaElement).setSelectionRange(9, 9);
    paste(wrapper, [image('big.png')]);
    await flushPromises();
    await wrapper.get('[data-test="remove"]').trigger('click');
    expect(textOf(wrapper)).toBe('Keep this\n\n');
    expect(wrapper.find('[data-test="upload"]').exists()).toBe(false);
    expect(wrapper.emitted('busy')?.at(-1)).toEqual([false]);
  });

  it('forgets an upload whose marker was deleted by hand', async () => {
    const pending = deferred<{ ref: string }>();
    const { wrapper } = await mountEditor({ uploadImage: () => pending.promise, text: '' });
    paste(wrapper, [image('a.png')]);
    await flushPromises();
    await wrapper.get('textarea').setValue('Changed my mind');
    expect(wrapper.find('[data-test="upload"]').exists()).toBe(false);
    pending.resolve({ ref: `/api/images/${HASH_A}` });
    await flushPromises();
    expect(textOf(wrapper)).toBe('Changed my mind');
  });

  it('uploads dropped and chosen images', async () => {
    const uploadImage = vi.fn().mockResolvedValue({ ref: `/api/images/${HASH_A}` });
    const { wrapper } = await mountEditor({ uploadImage });
    const drop = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(drop, 'dataTransfer', {
      value: { types: ['Files'], files: [image('drop.png'), new File(['x'], 'notes.txt')] },
    });
    wrapper.get('textarea').element.dispatchEvent(drop);
    await flushPromises();
    expect(drop.defaultPrevented).toBe(true);
    expect(uploadImage).toHaveBeenCalledTimes(1);

    const input = wrapper.get('[data-test="attach-input"]');
    expect(input.attributes('accept')).toBe('image/*');
    expect(input.attributes('multiple')).toBeDefined();
    Object.defineProperty(input.element, 'files', {
      value: [image('a.png'), image('b.png')],
      configurable: true,
    });
    await input.trigger('change');
    await flushPromises();
    expect(uploadImage).toHaveBeenCalledTimes(3);
    expect(textOf(wrapper).match(/!\[\]\(\/api\/images\//g)).toHaveLength(3);
  });

  it('offers no uploads to a user who may not add images and lets plain text paste through', async () => {
    const uploadImage = vi.fn();
    const { wrapper } = await mountEditor({ uploadImage, canUpload: false });
    expect(wrapper.find('[data-test="attach"]').exists()).toBe(false);
    const event = paste(wrapper, [image('a.png')]);
    await flushPromises();
    expect(event.defaultPrevented).toBe(false);
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it('previews the review with the renderer of the public pages', async () => {
    const { wrapper } = await mountEditor({
      text: `# Title\n\n![Hall](/api/images/${HASH_A})\n\n<script>x</script>`,
    });
    await wrapper.get('[data-test="mode-preview"]').trigger('click');
    const preview = wrapper.get('[data-test="review-preview"]');
    expect(preview.find('h2').text()).toBe('Title');
    expect(preview.find('img').attributes('src')).toBe(`/api/images/${HASH_A}`);
    expect(preview.find('script').exists()).toBe(false);
    expect(wrapper.get('.panes').attributes('data-mode')).toBe('preview');
  });

  it('keeps the text on the device while it is written and recovers it', async () => {
    const drafts = new ReviewDrafts(memoryStorage());
    const first = await mountEditor({ drafts, text: 'Saved', saved: 'Saved' });
    await first.wrapper.get('textarea').setValue('A long review in progress');
    expect(drafts.read('draft')?.text).toBe('A long review in progress');
    for (const wrapper of mounted.splice(0)) wrapper.unmount();

    const second = await mountEditor({ drafts, text: 'Saved', saved: 'Saved' });
    expect(textOf(second.wrapper)).toBe('A long review in progress');
    expect(second.model.value).toBe('A long review in progress');
    expect(second.wrapper.text()).toContain('Recovered a review you had not saved');
    await second.wrapper.get('[data-test="discard-draft"]').trigger('click');
    expect(textOf(second.wrapper)).toBe('Saved');
    expect(drafts.read('draft')).toBeNull();
  });

  it('drops a draft that matches the saved review and keeps none without a key', async () => {
    const drafts = new ReviewDrafts(memoryStorage());
    drafts.write('draft', 'Saved');
    const { wrapper } = await mountEditor({ drafts, text: 'Saved', saved: 'Saved' });
    expect(wrapper.find('[data-test="discard-draft"]').exists()).toBe(false);
    expect(drafts.read('draft')).toBeNull();

    const anonymous = await mountEditor({ drafts, draftKey: null });
    await anonymous.wrapper.get('textarea').setValue('Typed');
    expect(drafts.read('draft')).toBeNull();
  });
});
