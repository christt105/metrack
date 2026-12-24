<script setup lang="ts">
import { computed, watch } from 'vue';
import CommunityActivityList from '../components/CommunityActivityList.vue';
import CommunityAvatar from '../components/CommunityAvatar.vue';
import CommunityFollowActions from '../components/CommunityFollowActions.vue';
import CommunityWatchingList from '../components/CommunityWatchingList.vue';
import ErrorNotice from '../components/ErrorNotice.vue';
import { useApi } from '../composables/useApi';
import { useLoader } from '../composables/useLoader';
import { useMessages } from '../composables/useMessages';
import { useSession } from '../composables/useSession';

const props = defineProps<{ handle: string }>();
const api = useApi();
const messages = useMessages();
const session = useSession();
const { data, loading, error, reload } = useLoader(() => api.community.profile(props.handle));
const profile = computed(() =>
  data.value?.person.handle === props.handle.toLowerCase() ? data.value : null,
);
watch(() => props.handle, reload);
</script>

<template>
  <section class="profile">
    <RouterLink to="/people">{{ messages.community.people }}</RouterLink>
    <ErrorNotice :error="error" />
    <p v-if="loading && !profile" class="muted">{{ messages.common.loading }}</p>
    <template v-if="profile">
      <header>
        <CommunityAvatar :src="profile.person.avatar" large />
        <div class="identity">
          <h1>{{ profile.person.name }}</h1>
          <p class="muted">@{{ profile.person.handle }}</p>
          <a :href="`/u/${profile.person.handle}/`">{{ messages.community.publicPage }}</a>
        </div>
        <CommunityFollowActions
          v-if="session.user.value?.id !== profile.person.id"
          :key="profile.person.id"
          :person="profile.person"
          @changed="Object.assign(profile.person, $event)"
        />
      </header>
      <CommunityWatchingList
        v-if="profile.watching.length > 0"
        :handle="profile.person.handle"
        :watching="profile.watching"
      />
      <CommunityActivityList
        :key="profile.person.id"
        :feed="profile.feed"
        :empty="messages.community.profileEmpty"
        :load-older="async (from) => (await api.community.profile(handle, from)).feed"
      />
    </template>
  </section>
</template>

<style scoped>
.profile {
  max-width: 720px;
  margin: 0 auto;
}

header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-4);
  margin: var(--s-4) 0 var(--s-6);
}

.identity {
  min-width: 0;
  flex: 1 1 200px;
  overflow-wrap: anywhere;
}

.identity h1,
.identity p {
  margin: 0;
}
</style>
