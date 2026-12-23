<script setup lang="ts">
import { computed } from 'vue';
import { sizedImageUrl } from '@metrack/domain';
import { bannerSources } from '../logic/bannerSources';

const props = defineProps<{
  title: string;
  meta: string;
  cover: string | null;
  banner: string | null;
}>();
const bannerImage = computed(() => (props.banner ? bannerSources(props.banner) : null));
</script>

<template>
  <header class="hero" :class="{ 'no-banner': !banner }">
    <div v-if="banner" class="banner">
      <img
        :src="bannerImage?.src"
        :srcset="bannerImage?.srcset"
        sizes="(max-width: 599px) 100vw, min(1120px, 100vw)"
        alt=""
        width="1280"
        height="549"
        fetchpriority="high"
      />
    </div>
    <div class="head">
      <div class="poster">
        <img
          v-if="cover"
          :src="sizedImageUrl(cover, 'thumb')"
          :alt="title"
          width="342"
          height="513"
          fetchpriority="high"
        />
        <span v-else class="placeholder" aria-hidden="true">{{ title.slice(0, 1) }}</span>
      </div>
      <div class="words">
        <slot name="before-title" />
        <p class="meta">{{ meta }}</p>
        <h1>{{ title }}</h1>
        <slot name="state" />
        <div class="actions">
          <slot name="actions" />
        </div>
      </div>
    </div>
    <slot />
  </header>
</template>

<style scoped>
.hero {
  margin-bottom: var(--s-7);
}

.banner {
  aspect-ratio: 21 / 9;
  max-height: 440px;
  width: 100%;
  overflow: hidden;
  border: 1px solid var(--outline);
  border-radius: var(--r-lg);
  background: var(--surface-low);
}

.banner img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 30%;
  animation: settle 900ms var(--ease-enter) both;
}

.head {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr);
  gap: var(--s-6);
  align-items: end;
  padding: 0 var(--s-6);
}

.no-banner .head {
  padding: 0;
}

.poster {
  position: relative;
  align-self: start;
  margin-top: -110px;
  aspect-ratio: 2 / 3;
  overflow: hidden;
  border: 1px solid var(--outline-strong);
  border-radius: var(--r-md);
  background: var(--surface-high);
  box-shadow: 0 0 0 6px var(--bg);
}

.no-banner .poster {
  margin-top: 0;
  box-shadow: none;
}

.poster img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.placeholder {
  display: grid;
  place-items: center;
  height: 100%;
  color: var(--muted);
  font-size: 64px;
}

.words {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--s-2);
  min-width: 0;
  padding: var(--s-4) 0 var(--s-2);
  animation: rise 700ms var(--ease-enter) 80ms both;
}

.meta {
  margin: 0;
  color: var(--muted);
  font-size: var(--t-small);
  font-weight: 500;
}

h1 {
  margin: 0;
  font-size: clamp(30px, 2.4vw + 18px, 52px);
  letter-spacing: -0.04em;
  line-height: 1.04;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--s-2) var(--s-3);
  margin-top: var(--s-3);
}

.actions:empty {
  display: none;
}

@keyframes settle {
  from {
    opacity: 0;
    transform: scale(1.03);
  }
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(16px);
  }
}

@media (max-width: 899px) {
  .head {
    grid-template-columns: 132px minmax(0, 1fr);
    gap: var(--s-4);
    padding: 0 var(--s-3);
  }

  .poster {
    margin-top: -64px;
  }
}

@media (max-width: 599px) {
  .banner {
    aspect-ratio: 16 / 9;
    margin: 0 calc(var(--gut) * -1);
    width: auto;
    border-radius: 0;
    border-width: 0 0 1px;
  }

  .head {
    grid-template-columns: 1fr;
    align-items: start;
    padding: 0;
  }

  .poster {
    width: 120px;
    margin-top: -56px;
  }

  .actions {
    width: 100%;
  }
}
</style>
