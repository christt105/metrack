<script setup lang="ts">
import { computed } from 'vue';
import type { WrappedMoviesCard } from '@metrack/domain';
import { useMessages } from '../../composables/useMessages';
import { wrappedItemTitle } from '../../logic/wrappedItemTitle';
import WrappedRow from './WrappedRow.vue';

const messages = useMessages();
const props = defineProps<{ card: WrappedMoviesCard }>();
const t = computed(() => messages.wrapped.card.movies);
const m = computed(() => props.card.movies);
const title = (item: Parameters<typeof wrappedItemTitle>[0]) => wrappedItemTitle(item, messages);
</script>

<template>
  <section class="wc">
    <p class="wc-kicker">{{ t.kicker }}</p>
    <div class="wc-spacer"></div>
    <p class="wc-big">{{ messages.wrapped.num(card.count) }}</p>
    <p class="wc-mid">{{ t.unit(card.count) }}</p>
    <ul class="wc-rows">
      <WrappedRow
        v-if="m.first"
        :label="`${t.first}: ${title(m.first.item)}`"
        :value="t.date(m.first.date)"
      />
      <WrappedRow
        v-if="m.last"
        :label="`${t.last}: ${title(m.last.item)}`"
        :value="t.date(m.last.date)"
      />
      <WrappedRow
        v-if="m.longest"
        :label="`${t.longest}: ${title(m.longest.item)}`"
        :value="t.duration(m.longest.minutes)"
      />
      <WrappedRow
        v-if="m.director"
        :label="t.director"
        :value="t.directorCount(m.director.name, m.director.count)"
      />
    </ul>
    <p v-if="m.rewatched.length > 0" class="wc-line">
      {{ t.rewatched }}: <b>{{ m.rewatched.map((entry) => title(entry.item)).join(', ') }}</b>
    </p>
  </section>
</template>
