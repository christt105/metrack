<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { wrappedCards } from '@metrack/domain';
import type { WrappedSummary } from '@metrack/domain';
import AppIcon from '../components/AppIcon.vue';
import ErrorNotice from '../components/ErrorNotice.vue';
import WrappedCardView from '../components/wrapped/WrappedCardView.vue';
import WrappedProgress from '../components/wrapped/WrappedProgress.vue';
import { useApi } from '../composables/useApi';
import { useMessages } from '../composables/useMessages';
import { storyStep } from '../logic/storyStep';
import { swipeStep } from '../logic/swipeStep';

const props = defineProps<{ year?: string }>();

const messages = useMessages();
const api = useApi();
const router = useRouter();

const years = ref<number[] | null>(null);
const summary = ref<WrappedSummary | null>(null);
const error = ref<unknown>(null);
const index = ref(0);
const frame = ref<HTMLElement | null>(null);
let ticket = 0;
let pointer: { x: number; y: number } | null = null;
let swiped = false;

const year = computed(() => {
  const parsed = Number(props.year);
  return Number.isInteger(parsed) ? parsed : null;
});
const cards = computed(() => (summary.value ? wrappedCards(summary.value) : []));
const card = computed(() => cards.value[index.value] ?? null);
const t = computed(() => messages.wrapped);
const loading = computed(
  () => error.value === null && summary.value === null && years.value?.length !== 0,
);

async function load(): Promise<void> {
  const mine = ++ticket;
  error.value = null;
  try {
    if (years.value === null) years.value = (await api.wrapped.years()).years;
    if (mine !== ticket) return;
    if (year.value === null) {
      const newest = years.value[0];
      if (newest !== undefined) await router.replace(`/wrapped/${newest}`);
      return;
    }
    const loaded = await api.wrapped.summary(year.value);
    if (mine !== ticket) return;
    summary.value = loaded;
    index.value = 0;
    await nextTick();
    frame.value?.focus({ preventScroll: true });
  } catch (cause) {
    if (mine === ticket) error.value = cause;
  }
}

function go(step: number): void {
  const target = storyStep(index.value, step, cards.value.length);
  if (target !== null) index.value = target;
}

function leave(): void {
  if (router.options.history.state.back) router.back();
  else void router.push('/');
}

function onTap(step: number): void {
  if (swiped) {
    swiped = false;
    return;
  }
  go(step);
}

function onPointerDown(event: PointerEvent): void {
  pointer = { x: event.clientX, y: event.clientY };
  swiped = false;
}

function onPointerUp(event: PointerEvent): void {
  if (!pointer) return;
  const step = swipeStep(event.clientX - pointer.x, event.clientY - pointer.y);
  pointer = null;
  if (step === 0) return;
  swiped = true;
  go(step);
  setTimeout(() => {
    swiped = false;
  }, 100);
}

function onKeydown(event: KeyboardEvent): void {
  const target = event.target;
  if (target instanceof HTMLSelectElement || target instanceof HTMLInputElement) return;
  if (event.key === 'ArrowRight') go(1);
  else if (event.key === 'ArrowLeft') go(-1);
  else if (event.key === 'Escape') leave();
  else return;
  event.preventDefault();
}

function switchYear(event: Event): void {
  void router.replace(`/wrapped/${(event.target as HTMLSelectElement).value}`);
}

onMounted(() => window.addEventListener('keydown', onKeydown));
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown));
watch(() => props.year, load, { immediate: true });
</script>

<template>
  <div class="wrapped">
    <div
      ref="frame"
      class="frame"
      role="region"
      :aria-label="t.region"
      tabindex="-1"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="pointer = null"
    >
      <template v-if="card">
        <button
          type="button"
          class="zone zone-previous"
          :aria-label="t.previous"
          :aria-disabled="index === 0"
          data-test="previous"
          @click="onTap(-1)"
        ></button>
        <button
          type="button"
          class="zone zone-next"
          :aria-label="t.next"
          :aria-disabled="index === cards.length - 1"
          data-test="next"
          @click="onTap(1)"
        ></button>
        <div class="live" aria-live="polite" aria-atomic="true">
          <p class="visually-hidden">{{ t.progress(index + 1, cards.length) }}</p>
          <Transition name="card" mode="out-in">
            <WrappedCardView :key="index" :card="card" />
          </Transition>
        </div>
      </template>
      <p v-else-if="loading" class="state" role="status">{{ t.loading }}</p>
      <div v-else class="state">
        <p v-if="!error">{{ t.empty }}</p>
        <ErrorNotice :error="error" />
      </div>
      <header class="top">
        <WrappedProgress v-if="card" :count="cards.length" :index="index" />
        <div class="controls">
          <label v-if="years && years.length > 1" class="years">
            <span class="visually-hidden">{{ t.yearSwitch }}</span>
            <select :value="year ?? undefined" data-test="years" @change="switchYear">
              <option v-for="option in years" :key="option" :value="option">{{ option }}</option>
            </select>
          </label>
          <span class="grow"></span>
          <button
            type="button"
            class="ghost icon-button"
            :aria-label="t.close"
            :title="t.close"
            data-test="close"
            @click="leave"
          >
            <AppIcon name="close" :size="20" />
          </button>
        </div>
      </header>
    </div>
  </div>
</template>

<style scoped>
.wrapped {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  background: var(--bg);
}

.frame {
  position: relative;
  width: 100%;
  height: 100dvh;
  background: var(--surface-low);
  overflow: hidden;
  touch-action: pan-y;
  outline: none;
}

@media (min-width: 640px) {
  .frame {
    width: 420px;
    height: min(780px, calc(100dvh - 48px));
    border: 1px solid var(--outline);
    border-radius: var(--r-lg);
  }
}

.zone {
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 1;
  min-height: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  cursor: pointer;
}

.zone:hover:not(:disabled) {
  border-color: transparent;
  background: transparent;
}

.zone:focus-visible {
  outline-offset: -4px;
}

.zone-previous {
  left: 0;
  width: 33.333%;
}

.zone-next {
  right: 0;
  width: 66.667%;
}

.zone[aria-disabled='true'] {
  cursor: default;
}

.live {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}

.top {
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  gap: var(--s-2);
  padding: calc(var(--s-3) + var(--safe-top)) var(--s-4) 0;
  pointer-events: none;
}

.controls {
  display: flex;
  align-items: center;
  gap: var(--s-2);
}

.controls > * {
  pointer-events: auto;
}

.grow {
  flex: 1;
  pointer-events: none;
}

.years select {
  min-height: 36px;
  padding: 0 36px 0 var(--s-3);
  background-color: var(--surface-high);
  font-size: var(--t-small);
}

.state {
  display: grid;
  place-content: center;
  height: 100%;
  padding: var(--s-5);
  color: var(--muted);
  text-align: center;
}

.card-enter-active,
.card-leave-active {
  transition:
    opacity var(--m-in) var(--ease),
    transform var(--m-in) var(--ease);
}

.card-enter-from,
.card-leave-to {
  opacity: 0;
  transform: translateY(8px);
}

@media (prefers-reduced-motion: reduce) {
  .card-enter-active,
  .card-leave-active {
    transition: none;
  }

  .card-enter-from,
  .card-leave-to {
    transform: none;
  }
}
</style>
