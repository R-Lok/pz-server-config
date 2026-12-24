import { describe, expect, it } from 'vitest';
import bundledIniRaw from '../data/servertest.ini?raw';
import {
  classifyPreviewLines,
  createInitialValues,
  generateOptionValue,
  mergeImportedConfig,
  parseServerIni,
  serializeConfig,
  serializeServerIni,
  validateOption,
} from './configModel';

const SAMPLE_INI = [
  '# Synthetic test fixture',
  '',
  '# Allow players to hurt each other',
  'PVP=true',
  '',
  '# Maximum concurrent players',
  '# Min: 1 Max: 100 Default: 32',
  'MaxPlayers=32',
  '',
  '# Loot respawn delay in hours',
  '# Minimum=0 Maximum=2147483647 Default=0',
  'HoursForLootRespawn=0',
  '',
  '# Multiplier for melee damage in PvP',
  '# Min: 0.00 Max: 500.00 Default: 30.00',
  'PVPMeleeDamageModifier=30.0',
  '',
  '# Locale comma decimal bounds',
  '# Min: 0,00 Max: 10,50 Default: 1,50',
  'AntiCheatProtectionType2ThresholdMultiplier=3.0',
  '',
  '# Visibility of other players on the map: 1=Hidden 2=Friends 3=Friends and nearby players 4=Everyone',
  'MapRemotePlayerVisibility=1',
  '',
  '# Action for violation: 1 - ban, 2 - kick, 3 - record the violation in the database, 4 - mute',
  'BadWordPolicy=3',
  '',
  '# Anti-cheat level without inline labels',
  'AntiCheatProtectionType1=1',
  '',
  '# Legacy B41 boolean anti-cheat',
  'AntiCheatProtectionType2=true',
  '',
  '# Server access password',
  'Password=',
  '',
  '# Mods separated by semicolons',
  'Mods=ModA;ModB',
  '',
  '# Starting items separated by commas',
  'SpawnItems=Base.Axe,Base.WaterBottleFull',
  '',
  '# World reset identifier',
  '# Default: 0',
  'ResetID=0',
  '',
  '# Player ID seed',
  'ServerPlayerID=',
  '',
  '# Random world seed',
  'Seed=',
  '',
  '# Value containing equals signs',
  'ServerWelcomeMessage=Welcome! Rules=No griefing & Discord=https://example.invalid/?a=1',
  '',
  '# Unrecognized future Steam key',
  'FutureSteamKey2027=42',
  '',
].join('\r\n');

describe('parseServerIni', () => {
  it('returns an empty document for empty or whitespace input', () => {
    expect(parseServerIni('')).toEqual({
      format: 'server-ini',
      entries: [],
      options: [],
      specsById: {},
      categories: [],
    });
    expect(parseServerIni('   \r\n  \n')).toEqual({
      format: 'server-ini',
      entries: [],
      options: [],
      specsById: {},
      categories: [],
    });
  });

  it('infers option kinds, bounds, categories, separators, and generatable flags across B41 and B42 formats', () => {
    const doc = parseServerIni(SAMPLE_INI);

    expect(doc.format).toBe('server-ini');
    expect(doc.categories.length).toBeGreaterThan(5);

    expect(doc.specsById.PVP).toMatchObject({
      id: 'PVP',
      key: 'PVP',
      section: '',
      label: 'PVP',
      kind: 'boolean',
      defaultValue: 'true',
      category: 'pvp',
      description: 'Allow players to hurt each other',
    });

    expect(doc.specsById.MaxPlayers).toMatchObject({
      kind: 'integer',
      defaultValue: '32',
      min: 1,
      max: 100,
      category: 'general',
      description: 'Maximum concurrent players',
    });

    expect(doc.specsById.HoursForLootRespawn).toMatchObject({
      kind: 'integer',
      defaultValue: '0',
      min: 0,
      max: 2147483647,
      category: 'general',
      description: 'Loot respawn delay in hours',
    });

    expect(doc.specsById.PVPMeleeDamageModifier).toMatchObject({
      kind: 'float',
      defaultValue: '30.0',
      min: 0,
      max: 500,
      category: 'pvp',
    });

    expect(doc.specsById.AntiCheatProtectionType2ThresholdMultiplier).toMatchObject({
      kind: 'float',
      min: 0,
      max: 10.5,
      category: 'anticheat',
    });

    expect(doc.specsById.Password).toMatchObject({
      kind: 'password',
      defaultValue: '',
      category: 'general',
    });

    expect(doc.specsById.Mods).toMatchObject({
      kind: 'list',
      separator: ';',
      defaultValue: 'ModA;ModB',
      category: 'mods',
    });

    expect(doc.specsById.SpawnItems).toMatchObject({
      kind: 'list',
      separator: ',',
      defaultValue: 'Base.Axe,Base.WaterBottleFull',
      category: 'general',
    });

    expect(doc.specsById.ResetID).toMatchObject({
      kind: 'integer',
      generatable: 'int32',
      description: 'World reset identifier',
    });

    expect(doc.specsById.ServerPlayerID).toMatchObject({
      kind: 'string',
      generatable: 'int32',
    });

    expect(doc.specsById.Seed).toMatchObject({
      kind: 'string',
      generatable: 'seed',
    });

    expect(doc.specsById.ServerWelcomeMessage.defaultValue).toBe(
      'Welcome! Rules=No griefing & Discord=https://example.invalid/?a=1'
    );

    expect(doc.specsById.FutureSteamKey2027).toMatchObject({
      kind: 'integer',
      category: 'other',
      defaultValue: '42',
    });
  });

  it('extracts inline enum choices from both equals and dash formats, and applies AntiCheat fallback enum only for 1..4', () => {
    const doc = parseServerIni(SAMPLE_INI);

    expect(doc.specsById.MapRemotePlayerVisibility).toMatchObject({
      kind: 'enum',
      choices: [
        { value: '1', label: 'Hidden' },
        { value: '2', label: 'Friends' },
        { value: '3', label: 'Friends and nearby players' },
        { value: '4', label: 'Everyone' },
      ],
    });

    expect(doc.specsById.BadWordPolicy).toMatchObject({
      kind: 'enum',
      choices: [
        { value: '1', label: 'ban' },
        { value: '2', label: 'kick' },
        { value: '3', label: 'record the violation in the database' },
        { value: '4', label: 'mute' },
      ],
    });

    expect(doc.specsById.AntiCheatProtectionType1).toMatchObject({
      kind: 'enum',
      choices: [
        { value: '1', label: 'Ban' },
        { value: '2', label: 'Kick' },
        { value: '3', label: 'Log only' },
        { value: '4', label: 'Disabled' },
      ],
    });

    expect(doc.specsById.AntiCheatProtectionType2).toMatchObject({
      kind: 'boolean',
      defaultValue: 'true',
    });
  });

  it('round-trips the bundled official servertest.ini cleanly', () => {
    const doc = parseServerIni(bundledIniRaw);
    expect(doc.options.length).toBeGreaterThanOrEqual(100);
    const values = createInitialValues(doc);
    expect(serializeConfig(doc, values, { includeComments: true })).toBe(bundledIniRaw);
  });
});

describe('validateOption for server-ini', () => {
  it('validates integer and float bounds, decimal separators, booleans, and enums', () => {
    const doc = parseServerIni(SAMPLE_INI);

    expect(validateOption(doc.specsById.MaxPlayers, '32')).toBeNull();
    expect(validateOption(doc.specsById.MaxPlayers, '0')).toMatch(/at least 1/);
    expect(validateOption(doc.specsById.MaxPlayers, '101')).toMatch(/at most 100/);
    expect(validateOption(doc.specsById.MaxPlayers, '3.5')).toMatch(/whole number/);

    expect(validateOption(doc.specsById.PVPMeleeDamageModifier, '45.5')).toBeNull();
    expect(validateOption(doc.specsById.PVPMeleeDamageModifier, '45,5')).toMatch(/decimal point/);
    expect(validateOption(doc.specsById.PVPMeleeDamageModifier, '600')).toMatch(/at most 500/);
    expect(validateOption(doc.specsById.PVPMeleeDamageModifier, 'abc')).toMatch(/number/);

    expect(validateOption(doc.specsById.PVP, 'false')).toBeNull();
    expect(validateOption(doc.specsById.PVP, 'yes')).toMatch(/true or false/);

    expect(validateOption(doc.specsById.MapRemotePlayerVisibility, '3')).toBeNull();
    expect(validateOption(doc.specsById.MapRemotePlayerVisibility, '9')).toMatch(/Must be one of/);
  });
});

describe('serializeServerIni and mergeImportedConfig', () => {
  it('round-trips comments and blank lines when includeComments is true and emits compact output when false', () => {
    const doc = parseServerIni(SAMPLE_INI);
    const values = createInitialValues(doc);
    values.PVP = 'false';
    values.MaxPlayers = '16';

    const full = serializeServerIni(doc, values, { includeComments: true });
    expect(full.endsWith('\n')).toBe(true);
    expect(full).toContain('# Synthetic test fixture\n\n# Allow players to hurt each other\nPVP=false\n');
    expect(full).toContain('# Min: 1 Max: 100 Default: 32\nMaxPlayers=16\n');

    const compact = serializeServerIni(doc, values, { includeComments: false });
    expect(compact).not.toContain('#');
    expect(compact.split('\n')[0]).toBe('PVP=false');
    expect(compact).toContain('MaxPlayers=16\n');
    expect(compact.endsWith('\n')).toBe(true);

    const preview = classifyPreviewLines('server-ini', compact, new Set(['MaxPlayers']));
    expect(preview.filter((l) => l.isModified).map((l) => l.line)).toEqual(['MaxPlayers=16']);
  });

  it('overlays matching keys onto a base template and reports unknown entries', () => {
    const base = parseServerIni(SAMPLE_INI);
    const imported = 'PVP=false\nMaxPlayers=64\nCustomUnknownKey=hello\n';

    const merged = mergeImportedConfig(base, imported);
    expect(merged.updatedCount).toBe(2);
    expect(merged.values.PVP).toBe('false');
    expect(merged.values.MaxPlayers).toBe('64');
    expect(merged.values.HoursForLootRespawn).toBe('0');
    expect(merged.unknownEntries).toEqual([{ id: 'CustomUnknownKey', value: 'hello' }]);
  });

  it('generates valid 9-digit int32 IDs and 16-char alphanumeric seeds', () => {
    const id = generateOptionValue('int32');
    expect(id).toMatch(/^\d{9}$/);

    const seed = generateOptionValue('seed');
    expect(seed).toMatch(/^[A-Za-z0-9]{16}$/);
  });
});
