import type { RouteRecordRaw } from 'vue-router';
import CommunityEntryView from '../views/CommunityEntryView.vue';
import CommunityProfileView from '../views/CommunityProfileView.vue';
import CommunityView from '../views/CommunityView.vue';
import PeopleView from '../views/PeopleView.vue';
import HelpView from '../views/HelpView.vue';
import InviteView from '../views/InviteView.vue';
import LoginView from '../views/LoginView.vue';
import ListyImportView from '../views/ListyImportView.vue';
import MalImportView from '../views/MalImportView.vue';
import MediaDetailView from '../views/MediaDetailView.vue';
import MediaEditView from '../views/MediaEditView.vue';
import MediaListView from '../views/MediaListView.vue';
import NextView from '../views/NextView.vue';
import NewMediaView from '../views/NewMediaView.vue';
import SearchView from '../views/SearchView.vue';
import ShareView from '../views/ShareView.vue';
import SettingsView from '../views/SettingsView.vue';
import WrappedView from '../views/WrappedView.vue';
import WelcomeView from '../views/WelcomeView.vue';
import WatchlistView from '../views/WatchlistView.vue';
import CornPopImportView from '../views/CornPopImportView.vue';
import SteamImportView from '../views/SteamImportView.vue';
import UnlinkedView from '../views/UnlinkedView.vue';
import './routeMeta';

export const routes: RouteRecordRaw[] = [
  { path: '/login', name: 'login', component: LoginView, meta: { public: true } },
  {
    path: '/invite/:code',
    name: 'invite',
    component: InviteView,
    meta: { public: true },
    props: true,
  },
  { path: '/welcome', name: 'welcome', component: WelcomeView },
  { path: '/', name: 'library', component: MediaListView },
  { path: '/next', name: 'next', component: NextView },
  { path: '/community', name: 'community', component: CommunityView },
  { path: '/people', name: 'people', component: PeopleView },
  {
    path: '/people/:handle',
    name: 'community-profile',
    component: CommunityProfileView,
    props: true,
  },
  {
    path: '/people/:handle/:collection(movies|series|seasons|games|books)/:id(\\d+)',
    name: 'community-entry',
    component: CommunityEntryView,
    props: (route) => ({
      handle: route.params.handle,
      collection: route.params.collection,
      id: Number(route.params.id),
    }),
  },
  { path: '/search', name: 'search', component: SearchView },
  { path: '/share', name: 'share', component: ShareView },
  { path: '/watchlist', name: 'watchlist', component: WatchlistView },
  { path: '/unlinked', name: 'unlinked', component: UnlinkedView },
  { path: '/steam', name: 'steam', component: SteamImportView },
  { path: '/import/cornpop', name: 'cornpop-import', component: CornPopImportView },
  { path: '/import/myanimelist', name: 'mal-import', component: MalImportView },
  { path: '/import/listy', name: 'listy-import', component: ListyImportView },
  { path: '/settings', name: 'settings', component: SettingsView },
  { path: '/help', name: 'help', component: HelpView },
  {
    path: '/wrapped/:year(\\d+)?',
    name: 'wrapped',
    component: WrappedView,
    meta: { focused: true },
    props: true,
  },
  { path: '/new/:collection(games|books)', name: 'new', component: NewMediaView, props: true },
  {
    path: '/:collection(movies|series|seasons|games|books)/:id(\\d+)',
    name: 'detail',
    component: MediaDetailView,
    props: (route) => ({ collection: route.params.collection, id: Number(route.params.id) }),
  },
  {
    path: '/:collection(movies|series|seasons|games|books)/:id(\\d+)/edit',
    name: 'edit',
    component: MediaEditView,
    meta: { focused: true },
    props: (route) => ({ collection: route.params.collection, id: Number(route.params.id) }),
  },
  { path: '/:rest(.*)*', redirect: '/' },
];
