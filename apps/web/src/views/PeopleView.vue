<script setup lang="ts">
import CommunityAvatar from '../components/CommunityAvatar.vue';
import CommunityFollowActions from '../components/CommunityFollowActions.vue';
import ErrorNotice from '../components/ErrorNotice.vue';
import { useApi } from '../composables/useApi';
import { useLoader } from '../composables/useLoader';
import { useMessages } from '../composables/useMessages';

const api = useApi();
const messages = useMessages();
const { data, loading, error } = useLoader(() => api.community.people());
</script>

<template>
  <section class="people">
    <RouterLink to="/community">{{ messages.nav.community }}</RouterLink>
    <h1>{{ messages.community.people }}</h1>
    <ErrorNotice :error="error" />
    <p v-if="loading && !data" class="muted">{{ messages.common.loading }}</p>
    <p v-if="data?.length === 0" class="muted">{{ messages.community.peopleEmpty }}</p>
    <ul v-else>
      <li v-for="person in data ?? []" :key="person.id">
        <RouterLink :to="`/people/${person.handle}`" class="person">
          <CommunityAvatar :src="person.avatar" />
          <span class="identity">
            <strong>{{ person.name }}</strong>
            <span class="muted">@{{ person.handle }}</span>
            <span v-if="person.followsYou" class="muted">{{ messages.community.followsYou }}</span>
          </span>
        </RouterLink>
        <CommunityFollowActions :person="person" @changed="Object.assign(person, $event)" />
      </li>
    </ul>
  </section>
</template>

<style scoped>
.people {
  max-width: 720px;
  margin: 0 auto;
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
  border-top: 1px solid var(--outline);
}

li,
.person {
  display: flex;
  align-items: center;
  gap: var(--s-3);
}

li {
  justify-content: space-between;
  padding: var(--s-3) 0;
  border-bottom: 1px solid var(--outline);
}

.person {
  min-width: 0;
  color: var(--on-surface);
}

.identity {
  display: grid;
  overflow-wrap: anywhere;
}

.identity .muted {
  font-size: var(--t-label);
}
</style>
