import { describe, expect, it } from 'vitest';
import type { SeriesRelease } from '../src/alerts/SeriesRelease.js';
import { CloudClient } from '../src/connector/CloudClient.js';
import {
  ConnectorReleaseAlerts,
  STATE_REFRESH_MS,
} from '../src/connector/ConnectorReleaseAlerts.js';
import type { ReleaseAlertsConfig } from '../src/connector/ReleaseAlertsConfig.js';
import { emptyMovie, emptySeason, emptySeries } from '../src/media/emptyEntities.js';
import { NO_SETTINGS } from '../src/users/NO_SETTINGS.js';
import { connectorHarness } from './support/connectorHarness.js';
import { FakeReleaseSource } from './support/FakeReleaseSource.js';

const CONFIG: ReleaseAlertsConfig = {
  notifyFromHour: 9,
  tickMs: 300_000,
};

function lupin(): SeriesRelease {
  return {
    posterUrl: 'https://image.tmdb.org/t/p/w500/lupin.jpg',
    numberOfSeasons: 2,
    seasons: [
      { number: 1, name: 'Part 1', overview: null, airDate: '2021-01-08', episodeCount: 5 },
      { number: 2, name: 'Part 2', overview: null, airDate: '2026-10-23', episodeCount: 8 },
    ],
    nextEpisode: { seasonNumber: 2, episodeNumber: 1, airDate: '2026-10-23', name: null },
    flatrateEs: false,
  };
}

async function setup() {
  const harness = await connectorHarness();
  const { repositories, scope } = harness;
  await repositories.settings.save(2, {
    ...NO_SETTINGS,
    jellyfinUser: 'friend-jf',
  });
  await harness.push.addDevice(2);
  await scope.run(2, async () => {
    const show = await repositories.series.create({
      ...emptySeries(),
      tmdbId: 10,
      title: 'Lupin',
      follow: true,
    });
    await repositories.seasons.create({
      ...emptySeason(),
      seriesId: show.id,
      number: 1,
      tmdbSeasonNumber: 1,
      firstAirDate: '2021-01-08',
    });
  });
  const { secret } = await harness.createToken(1, 'connector');
  const cloudRequests: string[] = [];
  const cloudFails = { recording: false };
  const cloudFetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    cloudRequests.push(`${init?.method ?? 'GET'} ${new URL(url).pathname}`);
    if (cloudFails.recording && url.endsWith('/release-alerts')) {
      return new Response('down', { status: 503 });
    }
    return harness.app.request(url, init);
  }) as typeof fetch;
  const source = new FakeReleaseSource();
  source.seriesById.set(10, lupin());
  const errors: string[] = [];
  const logger = { info: () => {}, error: (message: string) => errors.push(message) };
  const clock = { now: new Date('2026-10-22T09:00:00Z') };
  const start = () =>
    new ConnectorReleaseAlerts(
      new CloudClient('http://cloud.test', secret, cloudFetch),
      source,
      CONFIG,
      logger,
      () => clock.now,
    );
  return {
    ...harness,
    cloudRequests,
    cloudFails,
    published: harness.push.delivered,
    source,
    errors,
    clock,
    start,
  };
}

describe('ConnectorReleaseAlerts', () => {
  it('creates the announced season in the cloud, delivers the alert to the device of the user and records it', async () => {
    const { start, published, repositories, scope } = await setup();
    await start().tick();
    expect(published).toEqual([
      {
        endpoint: 'https://push.test/2/device-1',
        message: expect.objectContaining({
          title: 'Lupin, season 2',
          body: expect.stringContaining('tomorrow'),
          image: 'https://image.tmdb.org/t/p/w500/lupin.jpg',
          url: expect.stringMatching(/^\/seasons\/\d+$/),
          tag: expect.stringMatching(/^season-\d+-releases_tomorrow$/),
        }),
      },
    ]);
    expect(await scope.run(2, () => repositories.releaseAlerts.allKeys())).toEqual([
      expect.objectContaining({ subjectType: 'season', kind: 'releases_tomorrow' }),
    ]);
  });

  it('does not repeat an alert after a restart', async () => {
    const { start, published, source, cloudRequests } = await setup();
    await start().tick();
    source.calls = [];
    cloudRequests.length = 0;
    await start().tick();
    expect(source.calls).toEqual(['series:10']);
    expect(published).toHaveLength(1);
  });

  it('checks and sends nothing before 09:00 in Madrid, without calling the cloud', async () => {
    const { start, published, clock, cloudRequests, source } = await setup();
    clock.now = new Date('2026-10-22T06:59:00Z');
    await start().tick();
    expect(cloudRequests).toEqual([]);
    expect(source.calls).toEqual([]);
    expect(published).toEqual([]);
    clock.now = new Date('2026-10-22T07:00:00Z');
    await start().tick();
    expect(published).toHaveLength(1);
  });

  it('asks the cloud for nothing while no title is due, and again when one is', async () => {
    const { start, cloudRequests, clock, source } = await setup();
    const alerts = start();
    await alerts.tick();
    const requests = cloudRequests.length;
    const lookups = source.calls.length;
    clock.now = new Date(clock.now.getTime() + 5 * 60_000);
    await alerts.tick();
    expect(cloudRequests).toHaveLength(requests);
    expect(source.calls).toHaveLength(lookups);

    clock.now = new Date(clock.now.getTime() + 2 * 3_600_000);
    await alerts.tick();
    expect(cloudRequests.length).toBeGreaterThan(requests);
    expect(source.calls.length).toBeGreaterThan(lookups);
  });

  it('reads the users again after the refresh interval and picks up a new follow', async () => {
    const { start, clock, scope, repositories, source, published } = await setup();
    const alerts = start();
    await alerts.tick();
    source.moviesById.set(20, {
      posterUrl: null,
      releaseDate: '2026-10-23',
      officialDate: '2026-10-23',
      spainDate: '2026-10-23',
      flatrateEs: false,
    });
    await scope.run(2, () =>
      repositories.movies.create({ ...emptyMovie(), tmdbId: 20, title: 'Dune', follow: true }),
    );
    clock.now = new Date(clock.now.getTime() + 60_000);
    await alerts.tick();
    expect(published.map((p) => p.message.title)).toEqual(['Lupin, season 2']);
    clock.now = new Date(clock.now.getTime() + STATE_REFRESH_MS);
    await alerts.tick();
    expect(published.map((p) => p.message.title)).toContain('Dune');
  });

  it('records nothing when the push service refuses, and sends it on a later check', async () => {
    const { start, push, published, clock, repositories, scope } = await setup();
    push.status = 500;
    const alerts = start();
    await alerts.tick();
    expect(published).toEqual([]);
    expect(await scope.run(2, () => repositories.releaseAlerts.allKeys())).toEqual([]);
    push.status = 201;
    clock.now = new Date(clock.now.getTime() + 31 * 60_000);
    await alerts.tick();
    expect(published).toHaveLength(1);
    expect(await scope.run(2, () => repositories.releaseAlerts.allKeys())).toHaveLength(1);
  });

  it('sends one alert to every device of the user', async () => {
    const { start, push, published } = await setup();
    await push.addDevice(2, 'laptop');
    await start().tick();
    expect(published.map((p) => p.endpoint).sort()).toEqual([
      'https://push.test/2/device-1',
      'https://push.test/2/laptop',
    ]);
  });

  it('skips users without a device and does not look at their titles', async () => {
    const { start, source, scope, repositories } = await setup();
    await scope.run(2, async () => {
      for (const device of await repositories.pushSubscriptions.list()) {
        await repositories.pushSubscriptions.delete(device.id);
      }
    });
    await start().tick();
    expect(source.calls).toEqual([]);
  });

  it('does not resend a delivered alert whose recording failed, and records it later', async () => {
    const { start, cloudFails, published, clock, repositories, scope, errors } = await setup();
    cloudFails.recording = true;
    const alerts = start();
    await alerts.tick();
    expect(published).toHaveLength(1);
    expect(errors.join('\n')).toContain('release check failed');
    expect(await scope.run(2, () => repositories.releaseAlerts.allKeys())).toEqual([]);

    cloudFails.recording = false;
    clock.now = new Date(clock.now.getTime() + 31 * 60_000);
    await alerts.tick();
    expect(published).toHaveLength(1);
    expect(await scope.run(2, () => repositories.releaseAlerts.allKeys())).toHaveLength(1);
  });
});
