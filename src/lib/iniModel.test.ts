import { describe, expect, it } from 'vitest';
import {
  createInitialValues,
  generateOptionValue,
  mergeImportedIni,
  parseIni,
  serializeIni,
  validateOption,
} from './iniModel';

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

describe('parseIni', () => {
  it('returns an empty document for empty or whitespace input', () => {
    expect(parseIni('')).toEqual({ entries: [], options: [], specsByKey: {} });
    expect(parseIni('   \r\n  \n')).toEqual({ entries: [], options: [], specsByKey: {} });
  });

  it('infers option kinds, bounds, categories, separators, and generatable flags across B41 and B42 formats', () => {
    const doc = parseIni(SAMPLE_INI);

    expect(doc.specsByKey.PVP).toMatchObject({
      kind: 'boolean',
      defaultValue: 'true',
      category: 'pvp',
      description: 'Allow players to hurt each other',
    });

    expect(doc.specsByKey.MaxPlayers).toMatchObject({
      kind: 'integer',
      defaultValue: '32',
      min: 1,
      max: 100,
      category: 'general',
      description: 'Maximum concurrent players',
    });

    expect(doc.specsByKey.HoursForLootRespawn).toMatchObject({
      kind: 'integer',
      defaultValue: '0',
      min: 0,
      max: 2147483647,
      category: 'general',
      description: 'Loot respawn delay in hours',
    });

    expect(doc.specsByKey.PVPMeleeDamageModifier).toMatchObject({
      kind: 'float',
      defaultValue: '30.0',
      min: 0,
      max: 500,
      category: 'pvp',
    });

    expect(doc.specsByKey.AntiCheatProtectionType2ThresholdMultiplier).toMatchObject({
      kind: 'float',
      min: 0,
      max: 10.5,
      category: 'anticheat',
    });

    expect(doc.specsByKey.Password).toMatchObject({
      kind: 'password',
      defaultValue: '',
      category: 'general',
    });

    expect(doc.specsByKey.Mods).toMatchObject({
      kind: 'list',
      separator: ';',
      defaultValue: 'ModA;ModB',
      category: 'mods',
    });

    expect(doc.specsByKey.SpawnItems).toMatchObject({
      kind: 'list',
      separator: ',',
      defaultValue: 'Base.Axe,Base.WaterBottleFull',
      category: 'general',
    });

    expect(doc.specsByKey.ResetID).toMatchObject({
      kind: 'integer',
      generatable: 'int32',
      description: 'World reset identifier',
    });

    expect(doc.specsByKey.ServerPlayerID).toMatchObject({
      kind: 'string',
      generatable: 'int32',
    });

    expect(doc.specsByKey.Seed).toMatchObject({
      kind: 'string',
      generatable: 'seed',
    });

    expect(doc.specsByKey.ServerWelcomeMessage.defaultValue).toBe(
      'Welcome! Rules=No griefing & Discord=https://example.invalid/?a=1'
    );

    expect(doc.specsByKey.FutureSteamKey2027).toMatchObject({
      kind: 'integer',
      category: 'other',
      defaultValue: '42',
    });
  });

  it('extracts inline enum choices from both equals and dash formats, and applies AntiCheat fallback enum only for 1..4', () => {
    const doc = parseIni(SAMPLE_INI);

    expect(doc.specsByKey.MapRemotePlayerVisibility).toMatchObject({
      kind: 'enum',
      choices: [
        { value: '1', label: 'Hidden' },
        { value: '2', label: 'Friends' },
        { value: '3', label: 'Friends and nearby players' },
        { value: '4', label: 'Everyone' },
      ],
    });

    expect(doc.specsByKey.BadWordPolicy).toMatchObject({
      kind: 'enum',
      choices: [
        { value: '1', label: 'ban' },
        { value: '2', label: 'kick' },
        { value: '3', label: 'record the violation in the database' },
        { value: '4', label: 'mute' },
      ],
    });

    expect(doc.specsByKey.AntiCheatProtectionType1).toMatchObject({
      kind: 'enum',
      choices: [
        { value: '1', label: 'Ban' },
        { value: '2', label: 'Kick' },
        { value: '3', label: 'Log only' },
        { value: '4', label: 'Disabled' },
      ],
    });

    expect(doc.specsByKey.AntiCheatProtectionType2).toMatchObject({
      kind: 'boolean',
      defaultValue: 'true',
    });
  });
});

describe('validateOption', () => {
  it('validates integer and float bounds, decimal separators, booleans, and enums', () => {
    const doc = parseIni(SAMPLE_INI);

    expect(validateOption(doc.specsByKey.MaxPlayers, '32')).toBeNull();
    expect(validateOption(doc.specsByKey.MaxPlayers, '0')).toMatch(/at least 1/);
    expect(validateOption(doc.specsByKey.MaxPlayers, '101')).toMatch(/at most 100/);
    expect(validateOption(doc.specsByKey.MaxPlayers, '3.5')).toMatch(/whole number/);

    expect(validateOption(doc.specsByKey.PVPMeleeDamageModifier, '45.5')).toBeNull();
    expect(validateOption(doc.specsByKey.PVPMeleeDamageModifier, '45,5')).toMatch(/decimal point/);
    expect(validateOption(doc.specsByKey.PVPMeleeDamageModifier, '600')).toMatch(/at most 500/);
    expect(validateOption(doc.specsByKey.PVPMeleeDamageModifier, 'abc')).toMatch(/number/);

    expect(validateOption(doc.specsByKey.PVP, 'false')).toBeNull();
    expect(validateOption(doc.specsByKey.PVP, 'yes')).toMatch(/true or false/);

    expect(validateOption(doc.specsByKey.MapRemotePlayerVisibility, '3')).toBeNull();
    expect(validateOption(doc.specsByKey.MapRemotePlayerVisibility, '9')).toMatch(/Must be one of/);
  });
});

describe('serializeIni', () => {
  it('round-trips comments and blank lines when includeComments is true and emits compact output when false', () => {
    const doc = parseIni(SAMPLE_INI);
    const values = createInitialValues(doc);
    values.PVP = 'false';
    values.MaxPlayers = '16';

    const full = serializeIni(doc, values, { includeComments: true });
    expect(full.endsWith('\n')).toBe(true);
    expect(full).toContain('# Synthetic test fixture\n\n# Allow players to hurt each other\nPVP=false\n');
    expect(full).toContain('# Min: 1 Max: 100 Default: 32\nMaxPlayers=16\n');

    const compact = serializeIni(doc, values, { includeComments: false });
    expect(compact).not.toContain('#');
    expect(compact.split('\n')[0]).toBe('PVP=false');
    expect(compact).toContain('MaxPlayers=16\n');
    expect(compact.endsWith('\n')).toBe(true);
  });
});

describe('mergeImportedIni', () => {
  it('overlays matching keys onto a base template and reports unknown entries', () => {
    const base = parseIni(SAMPLE_INI);
    const imported = 'PVP=false\nMaxPlayers=64\nCustomUnknownKey=hello\n';

    const merged = mergeImportedIni(base, imported);
    expect(merged.updatedCount).toBe(2);
    expect(merged.values.PVP).toBe('false');
    expect(merged.values.MaxPlayers).toBe('64');
    expect(merged.values.HoursForLootRespawn).toBe('0');
    expect(merged.unknownEntries).toEqual([{ key: 'CustomUnknownKey', value: 'hello' }]);
  });
});

describe('generateOptionValue', () => {
  it('generates valid 9-digit int32 IDs and 16-char alphanumeric seeds', () => {
    const id = generateOptionValue('int32');
    expect(id).toMatch(/^\d{9}$/);

    const seed = generateOptionValue('seed');
    expect(seed).toMatch(/^[A-Za-z0-9]{16}$/);
  });
});
