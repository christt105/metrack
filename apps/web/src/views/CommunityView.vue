<script setup lang="ts">
import CommunityActivityList from '../components/CommunityActivityList.vue';
import ErrorNotice from '../components/ErrorNotice.vue';
import { useApi } from '../composables/useApi';
import { useLoader } from '../composables/useLoader';
import { useMessages } from '../composables/useMessages';
import { useSession } from '../composables/useSession';
import { publicHandle } from '../logic/publicHandle';

const api = useApi();
const messages = useMessages();
const session = useSession();
const { data, loading, error } = useLoader(() => api.community.feed());
</script>

<template>
  <section class="community">
    <header>
      <h1>{{ messages.nav.community }}</h1>
      <RouterLink class="chip" to="/people">{{ messages.community.people }}</RouterLink>
    </header>
    <p v-if="!publicHandle(session.publicPage.value)" class="muted">
      {{ messages.community.privateActivity }}
      <RouterLink to="/settings#profile">{{ messages.nav.settings }}</RouterLink>
    </p>
    <ErrorNotice :error="error" />
    <p v-if="loading && !data" class="muted">{{ messages.common.loading }}</p>
    <CommunityActivityList
      v-if="data"
      :feed="data"
      :empty="messages.community.feedEmpty"
      :load-older="(from) => api.community.feed(from)"
    />
  </section>
</template>

<style scoped>
.community {
  max-width: 720px;
  margin: 0 auto;
}

header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--s-3);
  margin-bottom: var(--s-5);
}

h1 {
  margin: 0;
}
</style>
