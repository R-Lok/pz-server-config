import { describe, expect, it } from 'vitest';
import bundledSandboxRaw from '../data/servertest_SandboxVars.lua?raw';
import bundledTranslations from '../data/sandbox-translations.json';
import {
  classifyPreviewLines,
  createInitialValues,
  detectConfigFormat,
  formatKeyLabel,
  mergeImportedConfig,
  parseSandboxLua,
  serializeConfig,
  serializeSandboxLua,
  validateOption,
} from './configModel';

const SAMPLE_SANDBOX_LUA = [
  'SandboxVars = {',
  '    VERSION = 6,',
  '    -- Changing this also sets the "Population Multiplier" in Advanced Zombie Options. Default=Normal',
  '    -- 1 = Insane',
  '    -- 2 = Very High',
  '    -- 3 = High',
  '    -- 4 = Normal',
  '    -- 5 = Low',
  '    -- 6 = None',
  '    Zombies = 4,',
  '    -- Controls water shutoff window. Default=0-30 Days',
  '    -- 1 = Instant',
  '    -- 2 = 0-30 Days',
  '    -- 3 = 0-2 Months',
  '    WaterShut = 2,',
  '    -- Number of days before water shuts off.',
  '    -- Minimum=-1 Maximum=2147483647 Default=14',
  '    WaterShutModifier = 14,',
  '    -- Allow fire to spread.',
  '    FireSpread = true,',
  '    -- Comma-separated list of item types removed from the ground.',
  '    WorldItemRemovalList = "Base.Hat,Base.Glasses,Base.Maggots", -- default cleanup',
  '    -- Quoted string with escaped quotes and dashes',
  '    CustomMessage = "Stay \\"safe\\" -- watch out",',
  '    -- Single-line choices: 1=Alpha 2=Beta',
  '    SingleLineChoice = 1,',
  '    -- Single-line dash choices: 1 - Quiet, 2 - Loud',
  '    DashChoice = 2,',
  '    -- Newly added root key',
  '    FutureWorldRule = 99,',
  '    EmptyTable = {},',
  '    Map = {',
  '        AllowMiniMap = false,',
  '        AllowWorldMap = true,',
  '    },',
  '    ZombieLore = {',
  '        -- Controls the zombie movement rate. Default = Fast Shamblers',
  '        -- 1 = Sprinters',
  '        -- 2 = Fast Shamblers',
  '        -- 3 = Shamblers',
  '        -- 4 = Random',
  '        Speed = 2,',
  '        -- Controls zombie physical power.',
  '        -- 1 = Superhuman',
  '        -- 2 = Normal',
  '        -- 3 = Weak',
  '        Strength = 2,',
  '        -- Controls how the zombie virus is transmitted.',
  '        -- 1 = Blood + Saliva',
  '        -- 2 = Saliva Only',
  '        -- 3 = Everyone\'s Infected',
  '        -- 4 = None',
  '        Transmission = 1,',
  '    },',
  '    ZombieConfig = {',
  '        -- Set by the "Zombie Count" population option. 4.0 = Insane, Very High = 3.0, 2.0 = High, 1.0 = Normal, 0.35 = Low, 0.0 = None. Minimum=0.00 Maximum=4.00 Default=1.00',
  '        PopulationMultiplier = 1.0,',
  '        -- Locale comma bounds',
  '        -- Min: 0,00 Max: 4,00 Default: 1,50',
  '        PopulationPeakMultiplier = 1.5,',
  '        -- Min: 1 Max: 365 Default: 28',
  '        PopulationPeakDay = 28,',
  '    },',
  '    MultiplierConfig = {',
  '        Global = 1.0,',
  '        Strength = 1.0,',
  '    },',
  '    AnimalConfig = {',
  '        -- Min: 0.1 Max: 5.0 Default: 1.0',
  '        HungerRate = 1.0,',
  '    },',
  '}',
  '',
].join('\n');

const SAMPLE_TRANSLATIONS: Record<string, string> = {
  Sandbox_Zombies: 'Zombie Count',
  Sandbox_Zombies_tooltip: 'Controls total zombie count.<br>Overrides population multiplier.',
  Sandbox_ZTransmission: 'Transmission',
  Sandbox_ZTransmission_tooltip: 'How infection spreads from zombies to players.',
  Sandbox_ZombieConfig_PopulationPeakDay: 'Population Peak Day',
  Sandbox_Map_AllowMiniMap: 'Allow Mini-Map',
  Sandbox_MultiplierConfig_Strength: 'Strength XP Multiplier',
};

describe('parseSandboxLua', () => {
  it('returns an empty document for empty or whitespace input', () => {
    expect(parseSandboxLua('')).toEqual({
      format: 'sandbox-lua',
      entries: [],
      options: [],
      specsById: {},
      categories: [],
    });
    expect(parseSandboxLua('   \r\n  ')).toEqual({
      format: 'sandbox-lua',
      entries: [],
      options: [],
      specsById: {},
      categories: [],
    });
  });

  it('parses root keys, nested tables, enum choices, bounds, booleans, floats, strings, and read-only VERSION', () => {
    const doc = parseSandboxLua(SAMPLE_SANDBOX_LUA);

    expect(doc.format).toBe('sandbox-lua');

    expect(doc.specsById.VERSION).toMatchObject({
      id: 'VERSION',
      key: 'VERSION',
      section: '',
      kind: 'integer',
      defaultValue: '6',
      readOnly: true,
    });

    expect(doc.specsById.Zombies).toMatchObject({
      id: 'Zombies',
      label: 'Zombies',
      kind: 'enum',
      defaultValue: '4',
      category: 'population',
      description: 'Changing this also sets the "Population Multiplier" in Advanced Zombie Options.',
      choices: [
        { value: '1', label: 'Insane' },
        { value: '2', label: 'Very High' },
        { value: '3', label: 'High' },
        { value: '4', label: 'Normal' },
        { value: '5', label: 'Low' },
        { value: '6', label: 'None' },
      ],
    });

    expect(doc.specsById.WaterShut).toMatchObject({
      kind: 'enum',
      category: 'world',
      description: 'Controls water shutoff window.',
      choices: [
        { value: '1', label: 'Instant' },
        { value: '2', label: '0-30 Days' },
        { value: '3', label: '0-2 Months' },
      ],
    });

    expect(doc.specsById.WaterShutModifier).toMatchObject({
      kind: 'integer',
      min: -1,
      max: 2147483647,
      defaultValue: '14',
      description: 'Number of days before water shuts off.',
    });

    expect(doc.specsById.FireSpread).toMatchObject({
      kind: 'boolean',
      defaultValue: 'true',
      rawValueKind: 'boolean',
    });

    expect(doc.specsById.WorldItemRemovalList).toMatchObject({
      kind: 'list',
      separator: ',',
      rawValueKind: 'string',
      defaultValue: 'Base.Hat,Base.Glasses,Base.Maggots',
    });

    expect(doc.specsById.CustomMessage).toMatchObject({
      kind: 'string',
      rawValueKind: 'string',
      defaultValue: 'Stay "safe" -- watch out',
    });

    expect(doc.specsById.SingleLineChoice).toMatchObject({
      kind: 'enum',
      description: 'Single-line choices',
      choices: [
        { value: '1', label: 'Alpha' },
        { value: '2', label: 'Beta' },
      ],
    });

    expect(doc.specsById.DashChoice).toMatchObject({
      kind: 'enum',
      description: 'Single-line dash choices',
      choices: [
        { value: '1', label: 'Quiet' },
        { value: '2', label: 'Loud' },
      ],
    });

    expect(doc.specsById['ZombieLore.Transmission']).toMatchObject({
      id: 'ZombieLore.Transmission',
      key: 'Transmission',
      section: 'ZombieLore',
      category: 'table:ZombieLore',
      kind: 'enum',
      defaultValue: '1',
      description: 'Controls how the zombie virus is transmitted.',
      choices: [
        { value: '1', label: 'Blood + Saliva' },
        { value: '2', label: 'Saliva Only' },
        { value: '3', label: "Everyone's Infected" },
        { value: '4', label: 'None' },
      ],
    });

    expect(doc.specsById['ZombieConfig.PopulationMultiplier']).toMatchObject({
      kind: 'float',
      min: 0,
      max: 4,
      defaultValue: '1.0',
      category: 'table:ZombieConfig',
    });
    expect(doc.specsById['ZombieConfig.PopulationMultiplier'].choices).toBeUndefined();

    expect(doc.specsById['ZombieConfig.PopulationPeakMultiplier']).toMatchObject({
      kind: 'float',
      min: 0,
      max: 4,
      defaultValue: '1.5',
    });

    expect(doc.specsById['ZombieConfig.PopulationPeakDay']).toMatchObject({
      kind: 'integer',
      min: 1,
      max: 365,
      defaultValue: '28',
      label: 'Population Peak Day',
    });

    expect(doc.specsById['ZombieLore.Strength'].id).toBe('ZombieLore.Strength');
    expect(doc.specsById['MultiplierConfig.Strength'].id).toBe('MultiplierConfig.Strength');
    expect(doc.specsById['ZombieLore.Strength'].kind).toBe('enum');
    expect(doc.specsById['MultiplierConfig.Strength'].kind).toBe('float');

    expect(doc.specsById['AnimalConfig.HungerRate']).toMatchObject({
      category: 'table:AnimalConfig',
      kind: 'float',
      min: 0.1,
      max: 5,
    });
    expect(doc.categories.find((c) => c.id === 'table:AnimalConfig')).toEqual({
      id: 'table:AnimalConfig',
      label: 'Animal Config',
      description: 'Settings inside the AnimalConfig table',
    });

    expect(doc.specsById.FutureWorldRule.category).toBe('other');
  });

  it('enriches labels and descriptions from official Sandbox translations and falls back cleanly', () => {
    const doc = parseSandboxLua(SAMPLE_SANDBOX_LUA, SAMPLE_TRANSLATIONS);

    expect(doc.specsById.Zombies.label).toBe('Zombie Count');
    expect(doc.specsById.Zombies.description).toBe(
      'Controls total zombie count. Overrides population multiplier.'
    );
    expect(doc.specsById['ZombieLore.Transmission'].label).toBe('Transmission');
    expect(doc.specsById['ZombieLore.Transmission'].description).toBe(
      'How infection spreads from zombies to players.'
    );
    expect(doc.specsById['ZombieConfig.PopulationPeakDay'].label).toBe('Population Peak Day');
    expect(doc.specsById['Map.AllowMiniMap'].label).toBe('Allow Mini-Map');
    expect(doc.specsById['MultiplierConfig.Strength'].label).toBe('Strength XP Multiplier');
    expect(doc.specsById['ZombieLore.Strength'].label).toBe('Strength');
  });
});

describe('serializeSandboxLua', () => {
  it('byte-for-byte round-trips unmodified SandboxVars.lua when includeComments is true', () => {
    const doc = parseSandboxLua(SAMPLE_SANDBOX_LUA);
    const values = createInitialValues(doc);

    const output = serializeSandboxLua(doc, values, { includeComments: true });
    expect(output).toBe(SAMPLE_SANDBOX_LUA);
  });

  it('serializes modified values, escapes quoted strings, preserves VERSION read-only, and emits valid compact Lua', () => {
    const doc = parseSandboxLua(SAMPLE_SANDBOX_LUA);
    const values = createInitialValues(doc);
    values.VERSION = '999';
    values.Zombies = '2';
    values.FireSpread = 'false';
    values.CustomMessage = 'Hello "PZ" \\ survivors';
    values['ZombieLore.Transmission'] = '2';
    values['ZombieConfig.PopulationMultiplier'] = '2.5';

    const full = serializeConfig(doc, values, { includeComments: true });
    expect(full).toContain('    VERSION = 6,\n');
    expect(full).toContain('    Zombies = 2,\n');
    expect(full).toContain('    FireSpread = false,\n');
    expect(full).toContain('    CustomMessage = "Hello \\"PZ\\" \\\\ survivors",\n');
    expect(full).toContain('        Transmission = 2,\n');
    expect(full).toContain('        PopulationMultiplier = 2.5,\n');

    const compact = serializeConfig(doc, values, { includeComments: false });
    expect(compact).not.toContain('--');
    expect(compact).not.toContain('\n\n');
    expect(compact.startsWith('SandboxVars = {\n    VERSION = 6,\n')).toBe(true);
    expect(compact).toContain('    ZombieLore = {\n        Speed = 2,\n        Strength = 2,\n        Transmission = 2,\n    },\n');
    expect(compact.endsWith('}\n')).toBe(true);
  });
});

describe('mergeImportedConfig for sandbox-lua', () => {
  it('merges full or partial Lua files by dot-path ID, preserves VERSION, and reports unknown entries', () => {
    const base = parseSandboxLua(SAMPLE_SANDBOX_LUA);
    const imported = [
      'SandboxVars = {',
      '    VERSION = 4,',
      '    Zombies = 1,',
      '    ZombieLore = {',
      '        Transmission = 3,',
      '        Strength = 1,',
      '    },',
      '    MultiplierConfig = {',
      '        Strength = 2.5,',
      '    },',
      '    UnknownNewSetting = 123,',
      '}',
    ].join('\n');

    const merged = mergeImportedConfig(base, imported);
    expect(merged.updatedCount).toBe(4);
    expect(merged.values.VERSION).toBe('6');
    expect(merged.values.Zombies).toBe('1');
    expect(merged.values['ZombieLore.Transmission']).toBe('3');
    expect(merged.values['ZombieLore.Strength']).toBe('1');
    expect(merged.values['MultiplierConfig.Strength']).toBe('2.5');
    expect(merged.unknownEntries).toEqual([{ id: 'UnknownNewSetting', value: '123' }]);
  });

  it('merges a partial snippet without SandboxVars wrapper', () => {
    const base = parseSandboxLua(SAMPLE_SANDBOX_LUA);
    const snippet = 'ZombieLore = {\n    Speed = 1,\n}\n';
    const merged = mergeImportedConfig(base, snippet);
    expect(merged.updatedCount).toBe(1);
    expect(merged.values['ZombieLore.Speed']).toBe('1');
  });
});

describe('shared helpers', () => {
  it('detects sandbox-lua vs server-ini by filename and content', () => {
    expect(detectConfigFormat('anything', 'myserver_SandboxVars.lua')).toBe('sandbox-lua');
    expect(detectConfigFormat('anything', 'servertest.ini')).toBe('server-ini');
    expect(detectConfigFormat('SandboxVars = {\n  Zombies = 4,\n}')).toBe('sandbox-lua');
    expect(detectConfigFormat('PVP=true\nMaxPlayers=32\n')).toBe('server-ini');
    expect(detectConfigFormat('ZombieLore = {\n  Speed = 1,\n}')).toBe('sandbox-lua');
    expect(detectConfigFormat('# Comment\nOpen=true\n')).toBe('server-ini');
  });

  it('formats camelCase and acronym keys into readable labels', () => {
    expect(formatKeyLabel('PopulationStartMultiplier')).toBe('Population Start Multiplier');
    expect(formatKeyLabel('PVPMeleeDamageModifier')).toBe('PVP Melee Damage Modifier');
    expect(formatKeyLabel('Voice3D')).toBe('Voice 3D');
    expect(formatKeyLabel('XP_Multiplier')).toBe('XP Multiplier');
    expect(formatKeyLabel('Type2Threshold')).toBe('Type 2 Threshold');
  });

  it('highlights only the matching nested table key in Lua previews', () => {
    const doc = parseSandboxLua(SAMPLE_SANDBOX_LUA);
    const values = createInitialValues(doc);
    values['ZombieLore.Strength'] = '1';
    const serialized = serializeConfig(doc, values, { includeComments: false });

    const classified = classifyPreviewLines(
      'sandbox-lua',
      serialized,
      new Set(['ZombieLore.Strength'])
    );
    const modifiedLines = classified.filter((entry) => entry.isModified).map((entry) => entry.line.trim());
    expect(modifiedLines).toEqual(['Strength = 1,']);

    const multiplierStrength = classified.find((entry) => entry.line.trim() === 'Strength = 1.0,');
    expect(multiplierStrength?.isModified).toBe(false);
  });

  it('validates readOnly options as always valid and checks float/integer/enum/boolean bounds', () => {
    const doc = parseSandboxLua(SAMPLE_SANDBOX_LUA);
    expect(validateOption(doc.specsById.VERSION, 'anything')).toBeNull();
    expect(validateOption(doc.specsById['ZombieConfig.PopulationMultiplier'], '4.5')).toMatch(/at most 4/);
    expect(validateOption(doc.specsById['ZombieConfig.PopulationMultiplier'], '1,5')).toMatch(/decimal point/);
    expect(validateOption(doc.specsById['ZombieLore.Transmission'], '5')).toMatch(/Must be one of/);
  });
});

describe('bundled official servertest_SandboxVars.lua', () => {
  it('round-trips byte-for-byte with zero invalid defaults when populated', () => {
    if (bundledSandboxRaw.trim().length === 0) {
      return;
    }

    const doc = parseSandboxLua(bundledSandboxRaw, bundledTranslations as Record<string, string>);
    const values = createInitialValues(doc);

    expect(doc.options.length).toBeGreaterThanOrEqual(50);
    expect(serializeSandboxLua(doc, values, { includeComments: true })).toBe(bundledSandboxRaw);
    expect(doc.specsById['ZombieLore.FenceThumpersRequired']).toMatchObject({
      kind: 'integer',
      min: -1,
      max: 100,
      defaultValue: '25',
    });
    expect(doc.specsById['ZombieLore.Transmission'].kind).toBe('enum');
    expect(doc.specsById['ZombieConfig.PopulationMultiplier'].kind).toBe('float');

    const invalid = doc.options
      .filter((opt) => !opt.readOnly)
      .map((opt) => ({ id: opt.id, err: validateOption(opt, values[opt.id]) }))
      .filter((item) => item.err !== null);
    expect(invalid).toEqual([]);
  });
});
