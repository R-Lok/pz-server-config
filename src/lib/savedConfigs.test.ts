import { describe, expect, it } from 'vitest';
import { createInitialValues, parseSandboxLua, parseServerIni } from './configModel';
import {
  SAVED_CONFIGS_STORAGE_KEY,
  applyOverrides,
  deleteProfile,
  extractOverrides,
  findProfileByName,
  hasUnsavedChanges,
  loadSavedProfiles,
  normalizeProfileName,
  parseSavedProfilesJson,
  renameProfile,
  saveSavedProfiles,
  serializeSavedProfilesJson,
  upsertProfile,
  type SavedConfigProfile,
} from './savedConfigs';

const SAMPLE_SANDBOX_LUA = [
  'SandboxVars = {',
  '    VERSION = 5,',
  '    -- Controls zombie population',
  '    Zombies = 4,',
  '    DayLength = 3,',
  '    ZombieLore = {',
  '        Speed = 2,',
  '    },',
  '}',
  '',
].join('\n');

const SAMPLE_INI = [
  'PVP=true',
  'MaxPlayers=32',
  'ServerWelcomeMessage=Welcome survivors',
  '',
].join('\n');

describe('extractOverrides and applyOverrides', () => {
  it('extracts only modified editable keys and ignores readOnly fields', () => {
    const doc = parseSandboxLua(SAMPLE_SANDBOX_LUA);
    const values = {
      ...createInitialValues(doc),
      VERSION: '999',
      Zombies: '2',
      'ZombieLore.Speed': '1',
    };

    expect(extractOverrides(doc, values)).toEqual({
      Zombies: '2',
      'ZombieLore.Speed': '1',
    });
  });

  it('applies known editable overrides, ignores readOnly keys, and reports unknown keys', () => {
    const doc = parseSandboxLua(SAMPLE_SANDBOX_LUA);
    const result = applyOverrides(doc, {
      VERSION: '999',
      Zombies: '1',
      'ZombieLore.Speed': '3',
      RemovedUpstreamKey: '42',
    });

    expect(result.appliedCount).toBe(2);
    expect(result.skippedKeys).toEqual(['RemovedUpstreamKey']);
    expect(result.values.VERSION).toBe('5');
    expect(result.values.Zombies).toBe('1');
    expect(result.values.DayLength).toBe('3');
    expect(result.values['ZombieLore.Speed']).toBe('3');
  });

  it('round-trips INI overrides cleanly', () => {
    const doc = parseServerIni(SAMPLE_INI);
    const edited = {
      ...createInitialValues(doc),
      PVP: 'false',
      MaxPlayers: '16',
    };
    const overrides = extractOverrides(doc, edited);
    expect(overrides).toEqual({ PVP: 'false', MaxPlayers: '16' });

    const applied = applyOverrides(doc, overrides);
    expect(applied.values).toEqual(edited);
    expect(applied.appliedCount).toBe(2);
    expect(applied.skippedKeys).toEqual([]);
  });
});

describe('parseSavedProfilesJson and serializeSavedProfilesJson', () => {
  it('returns an empty array for null, invalid JSON, wrong schema version, or invalid root shapes', () => {
    expect(parseSavedProfilesJson(null)).toEqual([]);
    expect(parseSavedProfilesJson('')).toEqual([]);
    expect(parseSavedProfilesJson('not-json{')).toEqual([]);
    expect(parseSavedProfilesJson('[]')).toEqual([]);
    expect(parseSavedProfilesJson(JSON.stringify({ version: 2, profiles: [] }))).toEqual([]);
    expect(parseSavedProfilesJson(JSON.stringify({ version: 1, profiles: 'bad' }))).toEqual([]);
  });

  it('drops malformed entries, sanitizes override maps, deduplicates by id, and sorts newest first', () => {
    const raw = JSON.stringify({
      version: 1,
      profiles: [
        null,
        { id: '', name: 'Blank Id', serverName: 's', updatedAt: '2026-01-01T00:00:00.000Z', sandboxOverrides: {}, iniOverrides: {} },
        { id: 'bad-name', name: '   ', serverName: 's', updatedAt: '2026-01-01T00:00:00.000Z', sandboxOverrides: {}, iniOverrides: {} },
        { id: 'bad-date', name: 'Bad Date', serverName: 's', updatedAt: 'not-a-date', sandboxOverrides: {}, iniOverrides: {} },
        { id: 'bad-overrides', name: 'Bad Map', serverName: 's', updatedAt: '2026-01-01T00:00:00.000Z', sandboxOverrides: [], iniOverrides: {} },
        { id: 'bad-server', name: 'Bad Server', serverName: 42, updatedAt: '2026-01-01T00:00:00.000Z', sandboxOverrides: {}, iniOverrides: {} },
        {
          id: 'dup',
          name: 'Older Duplicate',
          serverName: 'old_srv',
          updatedAt: '2026-01-01T00:00:00.000Z',
          sandboxOverrides: { Zombies: '3' },
          iniOverrides: {},
        },
        {
          id: 'dup',
          name: '  Newer   Duplicate ',
          serverName: '  coop_srv ',
          updatedAt: '2026-02-01T10:00:00.000Z',
          sandboxOverrides: { Zombies: '1', NumericNoise: 5, NullNoise: null, NestedNoise: {} },
          iniOverrides: { MaxPlayers: '12', BoolNoise: true },
          customSandboxRaw: 'SandboxVars = { Zombies = 1, }',
          customIniRaw: '',
        },
        {
          id: 'newest',
          name: 'Hardcore',
          serverName: '',
          updatedAt: '2026-03-01T12:00:00.000Z',
          sandboxOverrides: {},
          iniOverrides: { PVP: 'true' },
        },
      ],
    });

    const parsed = parseSavedProfilesJson(raw);
    expect(parsed).toEqual([
      {
        id: 'newest',
        name: 'Hardcore',
        serverName: 'servertest',
        updatedAt: '2026-03-01T12:00:00.000Z',
        sandboxOverrides: {},
        iniOverrides: { PVP: 'true' },
      },
      {
        id: 'dup',
        name: 'Newer Duplicate',
        serverName: 'coop_srv',
        updatedAt: '2026-02-01T10:00:00.000Z',
        sandboxOverrides: { Zombies: '1' },
        iniOverrides: { MaxPlayers: '12' },
        customSandboxRaw: 'SandboxVars = { Zombies = 1, }',
      },
    ]);
  });

  it('round-trips serialized profiles without loss', () => {
    const profiles: SavedConfigProfile[] = [
      {
        id: 'p-1',
        name: 'Chill Coop',
        serverName: 'chill_coop',
        updatedAt: '2026-04-01T09:00:00.000Z',
        sandboxOverrides: { Zombies: '5' },
        iniOverrides: { PVP: 'false' },
        customIniRaw: 'PVP=false\n',
      },
    ];

    const json = serializeSavedProfilesJson(profiles);
    expect(parseSavedProfilesJson(json)).toEqual(profiles);
  });
});

describe('name helpers, upsertProfile, renameProfile, deleteProfile, and hasUnsavedChanges', () => {
  it('normalizes names and matches profiles case-insensitively', () => {
    expect(normalizeProfileName('  Chill   Coop  ')).toBe('Chill Coop');

    const profiles: SavedConfigProfile[] = [
      {
        id: 'p-1',
        name: 'Chill Coop',
        serverName: 'chill',
        updatedAt: '2026-04-01T09:00:00.000Z',
        sandboxOverrides: {},
        iniOverrides: {},
      },
    ];

    expect(findProfileByName(profiles, '  chill   coop ')).toEqual(profiles[0]);
    expect(findProfileByName(profiles, '   ')).toBeUndefined();
    expect(findProfileByName(profiles, 'Hardcore')).toBeUndefined();
  });

  it('creates new profiles and updates existing ones by name or id while keeping newest first', () => {
    const firstOverrides = { Zombies: '2' };
    const created = upsertProfile([], {
      name: '  Chill   Coop ',
      serverName: 'chill_srv',
      sandboxOverrides: firstOverrides,
      iniOverrides: { PVP: 'false' },
      nowIso: '2026-04-01T10:00:00.000Z',
    });

    firstOverrides.Zombies = 'mutated-externally';

    expect(created.action).toBe('created');
    expect(created.saved.name).toBe('Chill Coop');
    expect(created.saved.sandboxOverrides).toEqual({ Zombies: '2' });
    expect(created.saved.id.length).toBeGreaterThan(0);

    const second = upsertProfile(created.profiles, {
      name: 'Hardcore Sprinters',
      serverName: 'sprinters',
      sandboxOverrides: { 'ZombieLore.Speed': '1' },
      iniOverrides: {},
      nowIso: '2026-04-01T11:00:00.000Z',
    });

    expect(second.action).toBe('created');
    expect(second.profiles.map((p) => p.name)).toEqual(['Hardcore Sprinters', 'Chill Coop']);

    const updatedByName = upsertProfile(second.profiles, {
      name: 'chill coop',
      serverName: 'chill_v2',
      sandboxOverrides: { Zombies: '5' },
      iniOverrides: { MaxPlayers: '8' },
      nowIso: '2026-04-01T12:00:00.000Z',
    });

    expect(updatedByName.action).toBe('updated');
    expect(updatedByName.saved.id).toBe(created.saved.id);
    expect(updatedByName.saved.serverName).toBe('chill_v2');
    expect(updatedByName.profiles.map((p) => p.id)).toEqual([
      created.saved.id,
      second.saved.id,
    ]);

    const updatedById = upsertProfile(updatedByName.profiles, {
      id: second.saved.id,
      name: 'Hardcore Sprinters',
      serverName: 'sprinters_v2',
      sandboxOverrides: { 'ZombieLore.Speed': '1', DayLength: '2' },
      iniOverrides: {},
      nowIso: '2026-04-01T13:00:00.000Z',
    });

    expect(updatedById.action).toBe('updated');
    expect(updatedById.saved.id).toBe(second.saved.id);
    expect(updatedById.profiles[0].id).toBe(second.saved.id);
  });

  it('rejects blank names and cross-profile collisions in upsertProfile and renameProfile', () => {
    const first = upsertProfile([], {
      name: 'Alpha',
      serverName: 'alpha',
      sandboxOverrides: {},
      iniOverrides: {},
      nowIso: '2026-04-01T10:00:00.000Z',
    });
    const both = upsertProfile(first.profiles, {
      name: 'Beta',
      serverName: 'beta',
      sandboxOverrides: {},
      iniOverrides: {},
      nowIso: '2026-04-01T11:00:00.000Z',
    });

    expect(() =>
      upsertProfile(both.profiles, {
        name: '   ',
        serverName: 'x',
        sandboxOverrides: {},
        iniOverrides: {},
      })
    ).toThrow();

    expect(() =>
      upsertProfile(both.profiles, {
        id: first.saved.id,
        name: 'BETA',
        serverName: 'alpha',
        sandboxOverrides: {},
        iniOverrides: {},
      })
    ).toThrow();

    expect(renameProfile(both.profiles, first.saved.id, '   ').ok).toBe(false);
    expect(renameProfile(both.profiles, 'missing-id', 'Gamma').ok).toBe(false);
    expect(renameProfile(both.profiles, first.saved.id, '  beta ').ok).toBe(false);

    const sameCaseChange = renameProfile(
      both.profiles,
      first.saved.id,
      'ALPHA',
      '2026-04-01T12:00:00.000Z'
    );
    expect(sameCaseChange.ok).toBe(true);
    if (sameCaseChange.ok) {
      expect(sameCaseChange.renamed.name).toBe('ALPHA');
      expect(sameCaseChange.profiles[0].id).toBe(first.saved.id);
    }

    const afterDelete = deleteProfile(both.profiles, first.saved.id);
    expect(afterDelete.map((p) => p.id)).toEqual([both.saved.id]);
    expect(both.profiles).toHaveLength(2);
  });

  it('detects unsaved changes across overrides, serverName, and custom templates', () => {
    const profile: SavedConfigProfile = {
      id: 'p-1',
      name: 'Coop',
      serverName: 'coop_srv',
      updatedAt: '2026-04-01T10:00:00.000Z',
      sandboxOverrides: { Zombies: '2' },
      iniOverrides: { PVP: 'false' },
      customSandboxRaw: 'SandboxVars = { Zombies = 4, }',
    };

    const matching = {
      serverName: ' coop_srv ',
      sandboxOverrides: { Zombies: '2' },
      iniOverrides: { PVP: 'false' },
      customSandboxRaw: 'SandboxVars = { Zombies = 4, }',
    };

    expect(hasUnsavedChanges(profile, matching)).toBe(false);
    expect(hasUnsavedChanges(profile, { ...matching, serverName: 'other_srv' })).toBe(true);
    expect(
      hasUnsavedChanges(profile, { ...matching, sandboxOverrides: { Zombies: '3' } })
    ).toBe(true);
    expect(
      hasUnsavedChanges(profile, { ...matching, iniOverrides: {} })
    ).toBe(true);
    expect(
      hasUnsavedChanges(profile, { ...matching, customSandboxRaw: undefined })
    ).toBe(true);
    expect(
      hasUnsavedChanges(profile, { ...matching, customIniRaw: 'PVP=true\n' })
    ).toBe(true);
  });
});

describe('loadSavedProfiles and saveSavedProfiles storage adapters', () => {
  it('reads and writes through the provided storage adapter under the versioned key', () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
    };

    expect(loadSavedProfiles(fakeStorage)).toEqual([]);

    const profiles: SavedConfigProfile[] = [
      {
        id: 'p-1',
        name: 'Weekend Coop',
        serverName: 'weekend',
        updatedAt: '2026-04-01T10:00:00.000Z',
        sandboxOverrides: { Zombies: '4' },
        iniOverrides: { MaxPlayers: '16' },
      },
    ];

    expect(saveSavedProfiles(profiles, fakeStorage)).toEqual({ ok: true });
    expect(store.has(SAVED_CONFIGS_STORAGE_KEY)).toBe(true);
    expect(loadSavedProfiles(fakeStorage)).toEqual(profiles);
  });

  it('handles storage read errors and quota write errors gracefully', () => {
    const throwingReader = {
      getItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(loadSavedProfiles(throwingReader)).toEqual([]);

    const quotaWriter = {
      setItem: () => {
        const err = new Error('Quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      },
    };
    const quotaResult = saveSavedProfiles([], quotaWriter);
    expect(quotaResult.ok).toBe(false);
    if (!quotaResult.ok) {
      expect(quotaResult.error.toLowerCase()).toContain('full');
    }

    const genericWriter = {
      setItem: () => {
        throw new Error('Blocked');
      },
    };
    const genericResult = saveSavedProfiles([], genericWriter);
    expect(genericResult.ok).toBe(false);
  });
});
