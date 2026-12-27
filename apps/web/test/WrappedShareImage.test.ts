import { enableAutoUnmount, flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WrappedShareImage from '../src/components/wrapped/WrappedShareImage.vue';
import { mountWithApi } from './mountWithApi';
import { item, wrappedSummary } from './wrappedSummary';

const image = vi.hoisted(() => ({
  render: vi.fn(),
  share: vi.fn(),
}));

vi.mock('@metrack/site/wrapped-image', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@metrack/site/wrapped-image')>()),
  renderWrappedImage: image.render,
  shareWrappedImage: image.share,
}));

enableAutoUnmount(afterEach);

const PNG = { size: 10, type: 'image/png' };

beforeEach(() => {
  image.render.mockReset().mockResolvedValue(PNG);
  image.share.mockReset().mockResolvedValue('downloaded');
});

async function mountImage(publicSummary = vi.fn().mockResolvedValue(wrappedSummary())) {
  const summary = vi.fn();
  const mounted = await mountWithApi(
    WrappedShareImage,
    { wrapped: { publicSummary, summary } },
    { year: 2026, handle: 'ana', name: 'Ana' },
  );
  return { ...mounted, publicSummary, summary };
}

describe('WrappedShareImage', () => {
  it('offers the story and the post format, story first', async () => {
    const { wrapper } = await mountImage();
    const story = wrapper.find('[data-test="format-story"]');
    const post = wrapper.find('[data-test="format-post"]');
    expect(story.attributes('aria-pressed')).toBe('true');
    expect(post.attributes('aria-pressed')).toBe('false');
    expect(wrapper.find('[role="group"]').attributes('aria-label')).toBe('Image format');
    await post.trigger('click');
    expect(post.attributes('aria-pressed')).toBe('true');
    expect(story.attributes('aria-pressed')).toBe('false');
  });

  it('says so far on the image while the year is running', async () => {
    const { wrapper } = await mountImage(
      vi.fn().mockResolvedValue({ ...wrappedSummary(), inProgress: true }),
    );
    await wrapper.find('[data-test="share-image"]').trigger('click');
    await flushPromises();
    expect(image.render.mock.calls[0]![1]).toMatchObject({ title: "Ana's 2026 so far" });
  });

  it('draws the chosen format from the public summary and shares it', async () => {
    const { wrapper, publicSummary, summary } = await mountImage(
      vi
        .fn()
        .mockResolvedValue(
          wrappedSummary({ covers: [item(1, { cover: '/api/images/' + 'a'.repeat(64) })] }),
        ),
    );
    await wrapper.find('[data-test="format-post"]').trigger('click');
    await wrapper.find('[data-test="share-image"]').trigger('click');
    await flushPromises();
    expect(publicSummary).toHaveBeenCalledWith(2026);
    expect(summary).not.toHaveBeenCalled();
    const [host, content, format] = image.render.mock.calls[0]!;
    expect(host).toBe(window);
    expect(format).toBe('post');
    expect(content).toMatchObject({
      title: "Ana's 2026",
      address: `${window.location.host}/u/ana`,
      covers: [`/api/images/${'a'.repeat(64)}?w=342`],
      fileName: 'metrack-wrapped-2026',
    });
    expect(image.share).toHaveBeenCalledWith(window, PNG, content, 'post');
    expect(wrapper.find('[data-test="share-image-status"]').text()).toBe('Image downloaded.');
  });

  it('shares the drawn image at once on the next tap', async () => {
    image.share.mockResolvedValueOnce('blocked').mockResolvedValueOnce('shared');
    const { wrapper, publicSummary } = await mountImage();
    await wrapper.find('[data-test="share-image"]').trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('The image is ready, tap again to share it.');
    await wrapper.find('[data-test="share-image"]').trigger('click');
    await flushPromises();
    expect(image.render).toHaveBeenCalledTimes(1);
    expect(publicSummary).toHaveBeenCalledTimes(1);
    expect(wrapper.find('[data-test="share-image-status"]').text()).toBe('Shared.');
  });

  it('says nothing when the share is cancelled and tells a failure', async () => {
    image.share.mockResolvedValueOnce('cancelled');
    const { wrapper } = await mountImage();
    await wrapper.find('[data-test="share-image"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="share-image-status"]').text()).toBe('');
    image.render.mockRejectedValueOnce(new Error('no canvas'));
    await wrapper.find('[data-test="format-post"]').trigger('click');
    await wrapper.find('[data-test="share-image"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="share-image-status"]').text()).toBe(
      'The image could not be made.',
    );
  });
});
