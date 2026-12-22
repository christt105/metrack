import type { ActivityGroup } from '@metrack/domain';
import { expect, it } from 'vitest';
import { communityEn } from '../src/i18n/messages/communityEn';
import { communityEs } from '../src/i18n/messages/communityEs';
import { activityText } from '../src/logic/community/activityText';

const group: ActivityGroup = {
  person: { id: 1, name: 'Ana', handle: 'ana', avatar: null },
  collection: 'series',
  itemId: 1,
  title: 'Severance',
  cover: null,
  day: '2026-12-21',
  actions: [
    { kind: 'episodes', season: 2, episodeCount: 4, range: [3, 6] },
    { kind: 'finished', season: 2, episodeCount: 0, range: null },
  ],
};

it('shows one sentence for a consecutive episode range and the season finish in both languages', () => {
  expect(activityText(group, communityEs, 'es')).toBe(
    'Ana vio 2x03 a 2x06 de Severance y terminó la temporada 2',
  );
  expect(activityText(group, communityEn, 'en')).toBe(
    'Ana watched 2x03 to 2x06 of Severance and finished season 2',
  );
});

it('shows the count when episode numbers do not make a range', () => {
  expect(
    activityText(
      { ...group, actions: [{ kind: 'episodes', season: 2, episodeCount: 4, range: null }] },
      communityEs,
      'es',
    ),
  ).toBe('Ana vio 4 episodios de la T2 de Severance');
});
