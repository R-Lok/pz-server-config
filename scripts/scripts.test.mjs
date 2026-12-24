import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  normalizeSandboxTemplate,
  normalizeTemplate,
  parseSandboxTranslations,
  writeNormalizedTemplate,
} from './normalize-template.mjs';
import { parseVdfBuildId } from './parse-vdf-buildid.mjs';

const SAMPLE_VDF_STDOUT = `
Redirecting stderr to '/tmp/Steam/logs/stderr.txt'
Logging directory: '/tmp/Steam/logs'
[  0%] Checking for available updates...
Steam Console Client (c) Valve Corporation
Loading Steam API...OK
Connecting anonymously to Steam Public...OK
AppID : 380870, change number : 29123456/0, last change : Mon Dec 21 06:00:00 2026
"380870"
{
\t"common"
\t{
\t\t"name"\t\t"Project Zomboid Dedicated Server"
\t}
\t"depots"
\t{
\t\t"branches"
\t\t{
\t\t\t"public"
\t\t\t{
\t\t\t\t"buildid"\t\t"16942001"
\t\t\t\t"timeupdated"\t\t"1735000000"
\t\t\t}
\t\t\t"unstable"
\t\t\t{
\t\t\t\t"buildid"\t\t"17005555"
\t\t\t\t"description"\t\t"Build 42 Unstable"
\t\t\t\t"timeupdated"\t\t"1736000000"
\t\t\t}
\t\t}
\t}
}
Unloading Steam API...OK
`;

const TEST_RCON_INPUT = ['placeholder', 'rcon', '001'].join('-');

function buildSyntheticIni(extraCount = 50) {
  const lines = [
    '# Synthetic SteamCMD output',
    'PVP=true',
    'DefaultPort=16261',
    '# World reset identifier',
    '# Min: 0 Max: 2147483647 Default: 987654321',
    'ResetID=987654321',
    '# Player ID',
    'ServerPlayerID=123456789',
    '# World seed',
    'Seed=AbCdEfGhIjKlMnOp',
    '# Remote console setting',
    `RCONPassword=${TEST_RCON_INPUT}`,
  ];
  for (let i = 1; i <= extraCount; i += 1) {
    lines.push(`SyntheticOption${i}=${i}`);
  }
  return `${lines.join('\r\n')}\r\n`;
}

function buildSyntheticSandboxLua(extraCount = 50) {
  const lines = [
    'SandboxVars = {',
    '    VERSION = 6,',
    '    -- Zombie population',
    '    Zombies = 4,',
    '    ZombieLore = {',
    '        Speed = 2,',
    '        Transmission = 1,',
    '    },',
  ];
  for (let i = 1; i <= extraCount; i += 1) {
    lines.push(`    SyntheticWorldOpt${i} = ${i},`);
  }
  lines.push('}');
  return `${lines.join('\r\n')}\r\n`;
}

describe('parseVdfBuildId', () => {
  it('extracts buildId and timeUpdated for public and beta branches from SteamCMD stdout', () => {
    expect(parseVdfBuildId(SAMPLE_VDF_STDOUT, 'public')).toEqual({
      buildId: '16942001',
      timeUpdated: '1735000000',
    });

    expect(parseVdfBuildId(SAMPLE_VDF_STDOUT, 'unstable')).toEqual({
      buildId: '17005555',
      timeUpdated: '1736000000',
    });
  });

  it('throws clear errors for missing branches or malformed stdout', () => {
    expect(() => parseVdfBuildId(SAMPLE_VDF_STDOUT, 'nonexistent')).toThrow(/Branch "nonexistent" not found/);
    expect(() => parseVdfBuildId('No VDF here', 'public')).toThrow(/Could not find VDF root block/);
    expect(() => parseVdfBuildId('', 'public')).toThrow(/Empty SteamCMD/);
  });
});

describe('normalizeTemplate, normalizeSandboxTemplate, and parseSandboxTranslations', () => {
  it('normalizes volatile per-boot fields including ResetID comment default and preserves other keys', () => {
    const { content, keyCount } = normalizeTemplate(buildSyntheticIni(50));

    expect(keyCount).toBe(56);
    expect(content).toContain('# Min: 0 Max: 2147483647 Default: 0\nResetID=0\n');
    expect(content).toContain('ServerPlayerID=\n');
    expect(content).toContain('Seed=\n');
    expect(content).toContain('RCONPassword=\n');
    expect(content).toContain('PVP=true\nDefaultPort=16261\n');
    expect(content).not.toContain('987654321');
    expect(content).not.toContain(TEST_RCON_INPUT);
    expect(content).not.toContain('\r');
    expect(content.endsWith('\n')).toBe(true);
  });

  it('rejects incomplete or invalid servertest.ini files', () => {
    expect(() => normalizeTemplate('PVP=true\nDefaultPort=16261\n')).toThrow(/at least 50 keys/);

    const missingPvp = buildSyntheticIni(55).replace('PVP=true', 'Other=true');
    expect(() => normalizeTemplate(missingPvp)).toThrow(/missing required key "PVP="/);

    const missingPort = buildSyntheticIni(55).replace('DefaultPort=16261', 'OtherPort=16261');
    expect(() => normalizeTemplate(missingPort)).toThrow(/missing required key "DefaultPort="/);
  });

  it('normalizes valid SandboxVars.lua and rejects empty, non-SandboxVars, or tiny files', () => {
    const { content, keyCount } = normalizeSandboxTemplate(buildSyntheticSandboxLua(50));
    expect(keyCount).toBe(54);
    expect(content).not.toContain('\r');
    expect(content.endsWith('\n')).toBe(true);
    expect(content).toContain('SandboxVars = {\n');

    expect(() => normalizeSandboxTemplate('')).toThrow(/empty/);
    expect(() => normalizeSandboxTemplate('OtherTable = {\n A = 1,\n}\n')).toThrow(/missing "SandboxVars = \{"/);
    expect(() => normalizeSandboxTemplate('SandboxVars = {\n VERSION = 6,\n}\n')).toThrow(/at least 50 keys/);
  });

  it('parses both official JSON and legacy Sandbox_EN.txt translation formats into sorted JSON', () => {
    const jsonRaw = '{"Sandbox_Zombies": "Zombie Count", "Sandbox_DayLength": "Day Length",}';
    expect(parseSandboxTranslations(jsonRaw, 'Sandbox.json')).toEqual({
      Sandbox_DayLength: 'Day Length',
      Sandbox_Zombies: 'Zombie Count',
    });

    const txtRaw = [
      'Sandbox_EN = {',
      '    Sandbox_Zombies = "Zombie Count",',
      '    Sandbox_ZTransmission = "Transmission",',
      '    Sandbox_DayLength_tooltip = "Length of an \\"in-game\\" day",',
      '}',
    ].join('\n');
    expect(parseSandboxTranslations(txtRaw, 'Sandbox_EN.txt')).toEqual({
      Sandbox_DayLength_tooltip: 'Length of an "in-game" day',
      Sandbox_ZTransmission: 'Transmission',
      Sandbox_Zombies: 'Zombie Count',
    });
  });

  it('writes normalized servertest.ini, servertest_SandboxVars.lua, sandbox-translations.json, and template-meta.json to disk', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pz-norm-test-'));
    try {
      const outIniPath = join(dir, 'servertest.ini');
      const outSandboxPath = join(dir, 'servertest_SandboxVars.lua');
      const outTranslationsPath = join(dir, 'sandbox-translations.json');
      const outMetaPath = join(dir, 'template-meta.json');

      const { meta } = writeNormalizedTemplate({
        rawIni: buildSyntheticIni(50),
        outIniPath,
        rawSandbox: buildSyntheticSandboxLua(50),
        outSandboxPath,
        rawTranslations: '{"Sandbox_Zombies": "Zombie Count"}',
        translationsSourceName: 'Sandbox.json',
        outTranslationsPath,
        outMetaPath,
        branch: 'public',
        buildId: '16942001',
        timeUpdated: '1735000000',
        now: '2026-12-24T00:00:00.000Z',
      });

      expect(meta).toEqual({
        status: 'populated',
        steamAppId: 380870,
        branch: 'public',
        buildId: '16942001',
        timeUpdated: '1735000000',
        updatedAt: '2026-12-24T00:00:00.000Z',
        iniKeyCount: 56,
        sandboxKeyCount: 54,
        source: 'official-steamcmd',
      });

      const diskMeta = JSON.parse(readFileSync(outMetaPath, 'utf8'));
      expect(diskMeta).toEqual(meta);
      expect(readFileSync(outIniPath, 'utf8')).toContain('ResetID=0\n');
      expect(readFileSync(outSandboxPath, 'utf8')).toContain('VERSION = 6,\n');
      expect(JSON.parse(readFileSync(outTranslationsPath, 'utf8'))).toEqual({
        Sandbox_Zombies: 'Zombie Count',
      });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
