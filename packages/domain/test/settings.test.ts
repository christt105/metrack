import { describe, expect, it } from 'vitest';
import { applySettingsPatch, settingProblem, type UserSettings } from '../src/index.js';

const empty: UserSettings = {
  jellyfinUser: null,
  mirrorDir: null,
  mirrorLinkPrefix: null,
  language: null,
  steamId: null,
  reviewAlerts: true,
  communityAlerts: true,
  commentAlerts: true,
  nextStaleAfterDays: 90,
};

describe('settingProblem', () => {
  it('accepts sensible values', () => {
    expect(settingProblem('jellyfinUser', 'Haku Otaku')).toBeNull();
    expect(settingProblem('mirrorDir', '/vault/Media Tracker')).toBeNull();
    expect(settingProblem('mirrorLinkPrefix', 'Atlas/Media Tracker')).toBeNull();
  });

  it('rejects values the jobs could not use', () => {
    expect(settingProblem('mirrorDir', 'vault/Media Tracker')).not.toBeNull();
    expect(settingProblem('mirrorLinkPrefix', '/Media Tracker')).not.toBeNull();
    expect(settingProblem('mirrorLinkPrefix', 'Media/../Diario')).not.toBeNull();
    expect(settingProblem('jellyfinUser', 'admin\n')).not.toBeNull();
    expect(settingProblem('jellyfinUser', 'x'.repeat(513))).not.toBeNull();
  });
});

describe('applySettingsPatch', () => {
  it('trims, clears empty values and leaves the rest alone', () => {
    const current = { ...empty, jellyfinUser: 'admin' };
    const result = applySettingsPatch(current, {
      jellyfinUser: '  haku ',
      mirrorLinkPrefix: '',
    });
    expect(result).toEqual({ ok: true, settings: { ...empty, jellyfinUser: 'haku' } });
  });

  it('reports every problem and changes nothing', () => {
    const result = applySettingsPatch(empty, {
      jellyfinUser: 'admin',
      mirrorLinkPrefix: '/bad',
    });
    expect(result.ok).toBe(false);
    expect(result.ok ? {} : Object.keys(result.problems)).toEqual(['mirrorLinkPrefix']);
  });
});
