<script setup lang="ts">
import { computed, ref } from 'vue';
import type { PushDevice, UserSettings } from '@metrack/domain';
import { useApi } from '../composables/useApi';
import { useLoader } from '../composables/useLoader';
import { useMessages } from '../composables/useMessages';
import { BrowserPush } from '../pwa/BrowserPush';
import ErrorNotice from './ErrorNotice.vue';

const messages = useMessages();
type Alert = 'reviewAlerts' | 'communityAlerts' | 'commentAlerts';
const ALERTS = [
  { key: 'reviewAlerts', test: 'review-alerts' },
  { key: 'communityAlerts', test: 'community-alerts' },
  { key: 'commentAlerts', test: 'comment-alerts' },
] as const;

const props = defineProps<{ browser?: BrowserPush; alerts?: Pick<UserSettings, Alert> }>();
const browser =
  props.browser ??
  new BrowserPush({
    Notification: 'Notification' in window ? Notification : undefined,
    PushManager: 'PushManager' in window ? window.PushManager : undefined,
    storage: window.localStorage,
    serviceWorker: navigator.serviceWorker,
  });

const api = useApi();
const { data: state, error: loadError, reload } = useLoader(load);
const busy = ref(false);
const error = ref<unknown>(null);
const reason = ref<string | null>(null);
const notice = ref<string | null>(null);
const alertsOn = ref<Record<Alert, boolean>>({
  reviewAlerts: props.alerts?.reviewAlerts ?? true,
  communityAlerts: props.alerts?.communityAlerts ?? true,
  commentAlerts: props.alerts?.commentAlerts ?? true,
});
const saving = ref<Alert | null>(null);

async function load() {
  const [status, devices, subscription] = await Promise.all([
    api.push.status(),
    api.push.devices(),
    browser.supported ? browser.subscription() : Promise.resolve(null),
  ]);
  return { status, devices, subscribed: subscription !== null };
}

const configured = computed(() => state.value?.status.configured === true);
const here = computed(
  () =>
    state.value !== null &&
    state.value.subscribed &&
    state.value.devices.some((device) => device.id === browser.deviceId),
);
const denied = computed(() => browser.permission === 'denied');

const day = (iso: string | null): string | null => iso?.slice(0, 10) ?? null;
const details = (device: PushDevice): string =>
  messages.pushAlerts.details(day(device.createdAt) ?? '', day(device.lastSuccessAt));

async function act(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  error.value = null;
  reason.value = null;
  notice.value = null;
  try {
    await action();
    await reload();
  } catch (cause) {
    reason.value = reasonFor(cause);
    if (reason.value === null) error.value = cause;
  } finally {
    busy.value = false;
  }
}

function reasonFor(cause: unknown): string | null {
  if (!(cause instanceof Error)) return null;
  if (cause.message === 'permission_denied') return messages.pushAlerts.denied;
  if (cause.message === 'no_service_worker') return messages.pushAlerts.noServiceWorker;
  return null;
}

const turnOn = () =>
  act(async () => {
    const status = state.value?.status;
    if (!status?.publicKey) return;
    const subscription = await browser.subscribe(status.publicKey);
    browser.rememberDevice((await api.push.subscribe(subscription)).id);
  });

const turnOff = () =>
  act(async () => {
    const endpoint = await browser.unsubscribe();
    browser.forgetDevice();
    if (endpoint) await api.push.unsubscribe(endpoint);
  });

const remove = (device: PushDevice) =>
  act(async () => {
    if (device.id === browser.deviceId) {
      await browser.unsubscribe();
      browser.forgetDevice();
    }
    await api.push.removeDevice(device.id);
  });

async function toggleAlert(key: Alert, event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  saving.value = key;
  error.value = null;
  try {
    const stored = await api.settings.updateAlerts({ [key]: input.checked });
    alertsOn.value[key] = stored[key];
  } catch (cause) {
    error.value = cause;
  } finally {
    input.checked = alertsOn.value[key];
    saving.value = null;
  }
}

const test = () =>
  act(async () => {
    const result = await api.push.test({
      title: messages.pushAlerts.testTitle,
      message: messages.pushAlerts.testMessage,
    });
    notice.value = messages.pushAlerts.testResult(result.devices, result.delivered);
  });
</script>

<template>
  <div class="panel" data-test="push-alerts">
    <h2>{{ messages.pushAlerts.title }}</h2>
    <p class="muted">{{ messages.pushAlerts.hint }}</p>
    <ErrorNotice :error="loadError" />
    <template v-if="state">
      <p v-if="!configured" class="muted" data-test="push-not-configured">
        {{ messages.pushAlerts.notConfigured }}
      </p>
      <p v-else-if="!browser.supported" class="muted" data-test="push-unsupported">
        {{ messages.pushAlerts.unsupported }}
      </p>
      <template v-else>
        <p v-if="denied" class="muted" data-test="push-denied">{{ messages.pushAlerts.denied }}</p>
        <button
          v-else-if="!here"
          type="button"
          data-test="push-on"
          :disabled="busy"
          @click="turnOn"
        >
          {{ messages.pushAlerts.turnOn }}
        </button>
        <template v-else>
          <p data-test="push-here">{{ messages.pushAlerts.active }}</p>
          <button type="button" data-test="push-off" :disabled="busy" @click="turnOff">
            {{ messages.pushAlerts.turnOff }}
          </button>
        </template>
      </template>
      <template v-if="configured">
        <div v-for="{ key, test: testId } in ALERTS" :key="key" class="alert">
          <label class="check tap">
            <input
              type="checkbox"
              :name="key"
              :data-test="testId"
              :checked="alertsOn[key]"
              :disabled="saving !== null"
              @change="toggleAlert(key, $event)"
            />
            <span>{{ messages.pushAlerts[key] }}</span>
          </label>
          <small class="muted">{{ messages.pushAlerts[`${key}Hint`] }}</small>
        </div>
        <h3>{{ messages.pushAlerts.devices }}</h3>
        <p v-if="state.devices.length === 0" class="muted" data-test="push-empty">
          {{ messages.pushAlerts.noDevices }}
        </p>
        <ul v-else class="devices" data-test="push-devices">
          <li v-for="device in state.devices" :key="device.id">
            <div>
              <strong>
                {{ device.label }}
                <span v-if="device.id === browser.deviceId" class="muted">
                  {{ messages.pushAlerts.thisDevice }}
                </span>
              </strong>
              <span class="muted">{{ details(device) }}</span>
            </div>
            <button type="button" data-test="push-remove" :disabled="busy" @click="remove(device)">
              {{ messages.pushAlerts.remove }}
            </button>
          </li>
        </ul>
        <button
          type="button"
          data-test="push-test"
          :disabled="busy || state.devices.length === 0"
          @click="test"
        >
          {{ messages.pushAlerts.test }}
        </button>
        <p v-if="notice" class="notice success" role="status" data-test="push-notice">
          {{ notice }}
        </p>
      </template>
    </template>
    <p v-if="reason" class="notice error" role="alert" data-test="push-reason">{{ reason }}</p>
    <ErrorNotice :error="error" />
  </div>
</template>

<style scoped>
.alert {
  display: grid;
  gap: 2px;
  margin: 16px 0 0;
}

.check {
  display: flex;
  align-items: center;
  gap: 8px;
}

.devices {
  list-style: none;
  padding: 0;
  margin: 0 0 12px;
  display: grid;
  gap: 8px;
}

.devices li {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
}

.devices li div {
  display: flex;
  flex-direction: column;
  font-size: 0.9rem;
}

.devices .muted {
  font-size: 0.8rem;
}

h3 {
  margin: 16px 0 8px;
  font-size: 1rem;
}
</style>
