import { flushPromises } from '@vue/test-utils';
import { describe, expect, it, vi } from 'vitest';
import type { PushDevice } from '@metrack/domain';
import PushPanel from '../src/components/PushPanel.vue';
import { BrowserPush } from '../src/pwa/BrowserPush';
import type { BrowserPushEnvironment } from '../src/pwa/BrowserPushEnvironment';
import { mountWithApi } from './mountWithApi';

const KEY =
  'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4';
const configured = { configured: true, publicKey: KEY };
const phone: PushDevice = {
  id: 4,
  label: 'Chrome on Android',
  createdAt: '2026-12-01T10:00:00.000Z',
  lastSuccessAt: '2026-12-02T09:00:00.000Z',
};
const laptop: PushDevice = {
  id: 5,
  label: 'Firefox on Linux',
  createdAt: '2026-12-02T10:00:00.000Z',
  lastSuccessAt: null,
};

function fakeBrowser(options: {
  permission?: NotificationPermission;
  answer?: NotificationPermission;
  subscribed?: boolean;
  unsupported?: boolean;
  deviceId?: number;
}) {
  const stored = new Map<string, string>();
  if (options.deviceId) stored.set('metrack.push.device', String(options.deviceId));
  let subscription: {
    endpoint: string;
    unsubscribe: () => Promise<boolean>;
    toJSON: () => unknown;
  } | null = options.subscribed
    ? {
        endpoint: 'https://push.example/here',
        unsubscribe: vi.fn(async () => {
          subscription = null;
          return true;
        }),
        toJSON: () => ({ keys: { p256dh: 'P', auth: 'A' } }),
      }
    : null;
  const subscribe = vi.fn(async () => {
    subscription = {
      endpoint: 'https://push.example/new',
      unsubscribe: vi.fn(async () => true),
      toJSON: () => ({ keys: { p256dh: 'P', auth: 'A' } }),
    };
    return subscription;
  });
  const requestPermission = vi.fn(async () => options.answer ?? 'granted');
  const env: BrowserPushEnvironment = options.unsupported
    ? {}
    : {
        Notification: { permission: options.permission ?? 'default', requestPermission },
        PushManager: {},
        storage: {
          getItem: (key) => stored.get(key) ?? null,
          setItem: (key, value) => void stored.set(key, value),
          removeItem: (key) => void stored.delete(key),
        },
        serviceWorker: {
          ready: Promise.resolve({
            pushManager: { getSubscription: async () => subscription, subscribe },
          }) as unknown as Promise<ServiceWorkerRegistration>,
        },
      };
  return { browser: new BrowserPush(env), requestPermission, subscribe, stored };
}

function api(overrides: Record<string, unknown> = {}) {
  return {
    push: {
      status: vi.fn().mockResolvedValue(configured),
      devices: vi.fn().mockResolvedValue([]),
      subscribe: vi.fn().mockResolvedValue(phone),
      unsubscribe: vi.fn().mockResolvedValue(undefined),
      removeDevice: vi.fn().mockResolvedValue(undefined),
      test: vi.fn().mockResolvedValue({ devices: 1, delivered: 1 }),
      ...overrides,
    },
  };
}

describe('PushPanel', () => {
  it('asks for permission only when the button is clicked, then registers the device', async () => {
    const fake = fakeBrowser({});
    const fakeApi = api({
      devices: vi.fn().mockResolvedValueOnce([]).mockResolvedValue([phone]),
    });
    const { wrapper } = await mountWithApi(PushPanel, fakeApi, { browser: fake.browser });
    await flushPromises();
    expect(fake.requestPermission).not.toHaveBeenCalled();
    expect(wrapper.find('[data-test="push-empty"]').exists()).toBe(true);

    await wrapper.find('[data-test="push-on"]').trigger('click');
    await flushPromises();
    expect(fake.requestPermission).toHaveBeenCalledTimes(1);
    expect(fake.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: expect.any(Uint8Array),
    });
    expect(fakeApi.push.subscribe).toHaveBeenCalledWith({
      endpoint: 'https://push.example/new',
      keys: { p256dh: 'P', auth: 'A' },
    });
    expect(fake.stored.get('metrack.push.device')).toBe('4');
    expect(wrapper.find('[data-test="push-here"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="push-on"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="push-devices"]').text()).toContain('Chrome on Android');
    expect(wrapper.find('[data-test="push-devices"]').text()).toContain('(this device)');
  });

  it('explains a refused permission without registering anything', async () => {
    const fake = fakeBrowser({ answer: 'denied' });
    const fakeApi = api();
    const { wrapper } = await mountWithApi(PushPanel, fakeApi, { browser: fake.browser });
    await flushPromises();
    await wrapper.find('[data-test="push-on"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-test="push-reason"]').text()).toContain('blocked');
    expect(fakeApi.push.subscribe).not.toHaveBeenCalled();
  });

  it('shows the blocked message instead of the button when permission is already denied', async () => {
    const fake = fakeBrowser({ permission: 'denied' });
    const { wrapper } = await mountWithApi(PushPanel, api(), { browser: fake.browser });
    await flushPromises();
    expect(wrapper.find('[data-test="push-denied"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="push-on"]').exists()).toBe(false);
  });

  it('says so when the browser cannot receive push', async () => {
    const fake = fakeBrowser({ unsupported: true });
    const { wrapper } = await mountWithApi(PushPanel, api(), { browser: fake.browser });
    await flushPromises();
    expect(wrapper.find('[data-test="push-unsupported"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="push-on"]').exists()).toBe(false);
  });

  it('says so when the server has no VAPID keys and offers nothing else', async () => {
    const fake = fakeBrowser({});
    const { wrapper } = await mountWithApi(
      PushPanel,
      api({ status: vi.fn().mockResolvedValue({ configured: false, publicKey: null }) }),
      { browser: fake.browser },
    );
    await flushPromises();
    expect(wrapper.find('[data-test="push-not-configured"]').exists()).toBe(true);
    expect(wrapper.find('[data-test="push-on"]').exists()).toBe(false);
    expect(wrapper.find('[data-test="push-test"]').exists()).toBe(false);
  });

  it('turns this device off in the browser and on the server', async () => {
    const fake = fakeBrowser({ subscribed: true, deviceId: 4 });
    const fakeApi = api({
      devices: vi.fn().mockResolvedValueOnce([phone]).mockResolvedValue([]),
    });
    const { wrapper } = await mountWithApi(PushPanel, fakeApi, { browser: fake.browser });
    await flushPromises();
    expect(wrapper.find('[data-test="push-here"]').exists()).toBe(true);
    await wrapper.find('[data-test="push-off"]').trigger('click');
    await flushPromises();
    expect(fakeApi.push.unsubscribe).toHaveBeenCalledWith('https://push.example/here');
    expect(fake.stored.has('metrack.push.device')).toBe(false);
    expect(wrapper.find('[data-test="push-on"]').exists()).toBe(true);
  });

  it('lists the devices, removes another one by id and sends a test', async () => {
    const fake = fakeBrowser({ subscribed: true, deviceId: 4 });
    const fakeApi = api({
      devices: vi.fn().mockResolvedValue([phone, laptop]),
      test: vi.fn().mockResolvedValue({ devices: 2, delivered: 1 }),
    });
    const { wrapper } = await mountWithApi(PushPanel, fakeApi, { browser: fake.browser });
    await flushPromises();
    const items = wrapper.findAll('[data-test="push-devices"] li');
    expect(items).toHaveLength(2);
    expect(items[0]!.text()).toContain('last delivered 2026-12-02');
    expect(items[1]!.text()).toContain('Firefox on Linux');

    await items[1]!.find('[data-test="push-remove"]').trigger('click');
    await flushPromises();
    expect(fakeApi.push.removeDevice).toHaveBeenCalledWith(5);
    expect(fakeApi.push.unsubscribe).not.toHaveBeenCalled();

    await wrapper.find('[data-test="push-test"]').trigger('click');
    await flushPromises();
    expect(fakeApi.push.test).toHaveBeenCalledWith({
      title: 'metrack',
      message: 'Notifications are working on this device.',
    });
    expect(wrapper.find('[data-test="push-notice"]').text()).toBe('Sent to 1 of 2 devices.');
  });

  it('also cancels the browser subscription when the removed device is this one', async () => {
    const fake = fakeBrowser({ subscribed: true, deviceId: 4 });
    const fakeApi = api({ devices: vi.fn().mockResolvedValue([phone]) });
    const { wrapper } = await mountWithApi(PushPanel, fakeApi, { browser: fake.browser });
    await flushPromises();
    await wrapper.find('[data-test="push-remove"]').trigger('click');
    await flushPromises();
    expect(fakeApi.push.removeDevice).toHaveBeenCalledWith(4);
    expect(fake.stored.has('metrack.push.device')).toBe(false);
  });

  it('does not offer the test without a device', async () => {
    const { wrapper } = await mountWithApi(PushPanel, api(), { browser: fakeBrowser({}).browser });
    await flushPromises();
    expect(wrapper.find('[data-test="push-test"]').attributes('disabled')).toBeDefined();
  });

  it('turns the review notifications off and on, and keeps the box as stored when saving fails', async () => {
    const fake = fakeBrowser({});
    const updateAlerts = vi
      .fn()
      .mockResolvedValueOnce({ reviewAlerts: false })
      .mockRejectedValueOnce(new Error('offline'));
    const { wrapper } = await mountWithApi(
      PushPanel,
      { ...api(), settings: { updateAlerts } },
      {
        browser: fake.browser,
        alerts: { reviewAlerts: true, communityAlerts: true, commentAlerts: true },
      },
    );
    await flushPromises();
    const box = wrapper.get('[data-test="review-alerts"]');
    expect((box.element as HTMLInputElement).checked).toBe(true);
    expect(wrapper.text()).toContain('left to review');
    await box.setValue(false);
    await flushPromises();
    expect(updateAlerts).toHaveBeenCalledWith({ reviewAlerts: false });
    expect((box.element as HTMLInputElement).checked).toBe(false);
    await box.setValue(true);
    await flushPromises();
    expect(updateAlerts).toHaveBeenLastCalledWith({ reviewAlerts: true });
    expect((box.element as HTMLInputElement).checked).toBe(false);
  });

  it.each([
    ['community-alerts', 'communityAlerts', 'Activity from people I follow'],
    ['comment-alerts', 'commentAlerts', 'Comments and reactions on my entries'],
  ] as const)('saves the %s switch on its own', async (test, key, label) => {
    const alerts = { reviewAlerts: true, communityAlerts: false, commentAlerts: false };
    const updateAlerts = vi.fn().mockResolvedValue({ ...alerts, [key]: true });
    const { wrapper } = await mountWithApi(
      PushPanel,
      { ...api(), settings: { updateAlerts } },
      { browser: fakeBrowser({}).browser, alerts },
    );
    await flushPromises();
    const box = wrapper.get<HTMLInputElement>(`[data-test="${test}"]`);
    expect(box.element.checked).toBe(false);
    expect(wrapper.text()).toContain(label);
    await box.setValue(true);
    await flushPromises();
    expect(updateAlerts).toHaveBeenCalledExactlyOnceWith({ [key]: true });
    expect(box.element.checked).toBe(true);
    expect(wrapper.findAll<HTMLInputElement>('.alert input:checked')).toHaveLength(2);
  });

  it('hides the switches while the server cannot send notifications', async () => {
    const fake = fakeBrowser({});
    const { wrapper } = await mountWithApi(
      PushPanel,
      api({ status: vi.fn().mockResolvedValue({ configured: false, publicKey: null }) }),
      { browser: fake.browser },
    );
    await flushPromises();
    expect(wrapper.find('.alert').exists()).toBe(false);
  });
});
