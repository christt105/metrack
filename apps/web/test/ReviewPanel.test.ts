import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { User } from '@metrack/domain';
import type { AnyDetail } from '../src/api/AnyDetail';
import { Session } from '../src/auth/Session';
import { sessionKey } from '../src/auth/sessionKey';
import ReviewPanel from '../src/components/ReviewPanel.vue';
import { ReviewDrafts } from '../src/logic/review/ReviewDrafts';
import { reviewDraftsKey } from '../src/logic/review/reviewDraftsKey';
import { fakeApi } from './fakeApi';
import { mountWithApi } from './mountWithApi';

function memoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

function signedIn(role: User['role']) {
  const session = new Session(fakeApi({}));
  session.signedIn({ id: 3, name: 'U', email: null, role });
  const drafts = new ReviewDrafts(memoryStorage());
  return {
    drafts,
    provide: { [sessionKey as symbol]: session, [reviewDraftsKey as symbol]: drafts },
  };
}

const movie = { id: 4, title: 'Heat', review: 'Tense and clean.' } as unknown as AnyDetail;

describe('ReviewPanel', () => {
  it('shows the review once, as a quote, with an edit button', async () => {
    const { wrapper } = await mountWithApi(
      ReviewPanel,
      {},
      { collection: 'movies', detail: movie },
    );
    expect(wrapper.findAll('blockquote')).toHaveLength(1);
    expect(wrapper.find('textarea').exists()).toBe(false);
    expect(wrapper.find('.edit-review').text()).toBe('Edit review');
  });

  it('renders the review as Markdown inside the quote', async () => {
    const hash = 'b'.repeat(64);
    const detail = {
      id: 5,
      title: 'Wind Waker',
      review: `## 2019-01-30\n\n![Hall](/api/images/${hash})\n\nSee [[Diario Zelda]] <script>alert(1)</script><img src=x onerror=alert(2)>`,
    } as unknown as AnyDetail;
    const { wrapper } = await mountWithApi(ReviewPanel, {}, { collection: 'games', detail });
    const quote = wrapper.find('blockquote.review');
    expect(quote.find('h3').text()).toBe('2019-01-30');
    expect(quote.find('img').attributes('src')).toBe(`/api/images/${hash}`);
    expect(quote.text()).toContain('See Diario Zelda');
    expect(quote.text()).not.toContain('[[');
    expect(quote.find('script').exists()).toBe(false);
    expect(quote.findAll('img')).toHaveLength(1);
    expect(quote.html()).toContain('&lt;img src=x onerror=alert(2)&gt;');
  });

  it('turns the quote into a textarea in place and saves it', async () => {
    const patch = vi.fn().mockResolvedValue({ ...movie, review: 'Better.' });
    const { wrapper } = await mountWithApi(
      ReviewPanel,
      { library: { patch } },
      { collection: 'movies', detail: movie },
    );
    await wrapper.find('.edit-review').trigger('click');
    expect(wrapper.find('blockquote').exists()).toBe(false);
    const field = wrapper.find('textarea');
    expect((field.element as HTMLTextAreaElement).value).toBe('Tense and clean.');
    await field.setValue('  Better.  ');
    await wrapper.find('button.primary').trigger('click');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('movies', 4, { review: 'Better.' }, {});
    expect(wrapper.emitted('saved')).toHaveLength(1);
    expect(wrapper.find('textarea').exists()).toBe(false);
  });

  it('cancels without saving', async () => {
    const patch = vi.fn();
    const { wrapper } = await mountWithApi(
      ReviewPanel,
      { library: { patch } },
      { collection: 'movies', detail: movie },
    );
    await wrapper.find('.edit-review').trigger('click');
    await wrapper.find('textarea').setValue('changed');
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('confirm', confirm);
    const cancel = () => wrapper.findAll('button').find((b) => b.text() === 'Cancel');
    await cancel()?.trigger('click');
    expect(wrapper.find('textarea').exists()).toBe(true);
    await cancel()?.trigger('click');
    expect(confirm).toHaveBeenCalledTimes(2);
    vi.unstubAllGlobals();
    expect(patch).not.toHaveBeenCalled();
    expect(wrapper.find('blockquote').text()).toContain('Tense and clean.');
  });

  it('offers to add a review when there is none and clears with a blank one', async () => {
    const patch = vi.fn().mockResolvedValue({ ...movie, review: null });
    const { wrapper } = await mountWithApi(
      ReviewPanel,
      { library: { patch } },
      { collection: 'movies', detail: movie },
    );
    await wrapper.find('.edit-review').trigger('click');
    await wrapper.find('textarea').setValue('   ');
    await wrapper.find('button.primary').trigger('click');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('movies', 4, { review: null }, {});
    const empty = await mountWithApi(
      ReviewPanel,
      {},
      { collection: 'movies', detail: { ...movie, review: null } as AnyDetail },
    );
    expect(empty.wrapper.find('blockquote').exists()).toBe(false);
    expect(empty.wrapper.find('.edit-review').text()).toBe('Add review');
  });

  it('saves a pending review as a draft or publishes it', async () => {
    const pending = { ...movie, pendingReview: true } as AnyDetail;
    const patch = vi.fn().mockResolvedValue(pending);
    const { wrapper } = await mountWithApi(
      ReviewPanel,
      { library: { patch } },
      { collection: 'movies', detail: pending },
    );
    await wrapper.find('.edit-review').trigger('click');
    expect(wrapper.text()).toContain('stay out of the public page');
    expect(wrapper.find('button.publish').text()).toBe('Save and publish');
    await wrapper.find('textarea').setValue('Draft');
    await wrapper.find('button.save').trigger('click');
    await flushPromises();
    expect(patch).toHaveBeenLastCalledWith('movies', 4, { review: 'Draft' }, {});
    await wrapper.find('.edit-review').trigger('click');
    await wrapper.find('textarea').setValue('Final');
    await wrapper.find('button.publish').trigger('click');
    await flushPromises();
    expect(patch).toHaveBeenLastCalledWith(
      'movies',
      4,
      { review: 'Final', pendingReview: false },
      {},
    );
  });

  it('shows a single Save when the item is not pending', async () => {
    const { wrapper } = await mountWithApi(
      ReviewPanel,
      {},
      { collection: 'movies', detail: movie },
    );
    await wrapper.find('.edit-review').trigger('click');
    expect(wrapper.find('button.publish').exists()).toBe(false);
    expect(wrapper.find('button.save').text()).toBe('Save');
  });

  it('lets a trusted user add images and holds Save until they are uploaded', async () => {
    let finish!: (value: { ref: string }) => void;
    const uploadImage = vi.fn(() => new Promise<{ ref: string }>((resolve) => (finish = resolve)));
    const patch = vi.fn().mockResolvedValue(movie);
    const { provide } = signedIn('trusted');
    const { wrapper } = await mountWithApi(
      ReviewPanel,
      { library: { patch }, images: { uploadImage: uploadImage as never } },
      { collection: 'movies', detail: movie },
      provide,
    );
    await wrapper.find('.edit-review').trigger('click');
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
    });
    wrapper.get('textarea').element.dispatchEvent(event);
    await flushPromises();
    expect(wrapper.find('button.save').attributes('disabled')).toBeDefined();
    expect(wrapper.text()).toContain('Wait for the images to finish uploading');
    finish({ ref: `/api/images/${'c'.repeat(64)}` });
    await flushPromises();
    expect(wrapper.find('button.save').attributes('disabled')).toBeUndefined();
    await wrapper.find('button.save').trigger('click');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith(
      'movies',
      4,
      { review: `Tense and clean.\n\n![](/api/images/${'c'.repeat(64)})` },
      {},
    );
    wrapper.unmount();
  });

  it('offers no image uploads to a normal user', async () => {
    const { provide } = signedIn('normal');
    const { wrapper } = await mountWithApi(
      ReviewPanel,
      {},
      { collection: 'movies', detail: movie },
      provide,
    );
    await wrapper.find('.edit-review').trigger('click');
    expect(wrapper.find('[data-test="attach"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('recovers an unsaved review on this device and forgets it once saved', async () => {
    const { drafts, provide } = signedIn('owner');
    const patch = vi.fn().mockResolvedValue({ ...movie, review: 'Long draft' });
    const first = await mountWithApi(
      ReviewPanel,
      { library: { patch } },
      { collection: 'movies', detail: movie },
      provide,
    );
    await first.wrapper.find('.edit-review').trigger('click');
    await first.wrapper.find('textarea').setValue('Long draft');
    first.wrapper.unmount();
    expect(drafts.read('metrack.reviewDraft.3.movies.4')?.text).toBe('Long draft');

    const second = await mountWithApi(
      ReviewPanel,
      { library: { patch } },
      { collection: 'movies', detail: movie },
      provide,
    );
    await second.wrapper.find('.edit-review').trigger('click');
    expect((second.wrapper.find('textarea').element as HTMLTextAreaElement).value).toBe(
      'Long draft',
    );
    await second.wrapper.find('button.save').trigger('click');
    await flushPromises();
    expect(patch).toHaveBeenCalledWith('movies', 4, { review: 'Long draft' }, {});
    expect(drafts.read('metrack.reviewDraft.3.movies.4')).toBeNull();
    second.wrapper.unmount();
  });
});
