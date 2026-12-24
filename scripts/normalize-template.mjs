import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { pathToFileURL } from 'node:url';

const VOLATILE_OVERRIDES = new Map([
  ['ResetID', '0'],
  ['ServerPlayerID', ''],
  ['Seed', ''],
  ['RCONPassword', ''],
]);

const COMMENT_DEFAULT_RE = /(\bDefault\s*[:=]\s*)\S+/i;
const SANDBOX_ROOT_RE = /\bSandboxVars\s*=\s*\{/;
const LUA_TABLE_OPEN_RE = /^[A-Za-z_][A-Za-z0-9_]*\s*=\s*\{/;
const LUA_OPTION_RE = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/;
const TRANSLATION_TXT_LINE_RE = /^\s*([A-Za-z0-9_]+)\s*=\s*"((?:[^"\\]|\\.)*)"\s*,?/;

export function normalizeTemplate(rawIni) {
  if (typeof rawIni !== 'string' || rawIni.trim().length === 0) {
    throw new Error('Generated servertest.ini is empty');
  }

  const normalizedNewlines = rawIni.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalizedNewlines.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  const outLines = [];
  const seenKeys = new Set();

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === '' || trimmed.startsWith('#')) {
      outLines.push(line);
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex > 0) {
      const key = line.slice(0, eqIndex).trim();
      seenKeys.add(key);

      if (VOLATILE_OVERRIDES.has(key)) {
        const replacement = VOLATILE_OVERRIDES.get(key);
        if (key === 'ResetID') {
          for (let j = outLines.length - 1; j >= 0; j -= 1) {
            if (!outLines[j].trim().startsWith('#')) {
              break;
            }
            if (COMMENT_DEFAULT_RE.test(outLines[j])) {
              outLines[j] = outLines[j].replace(COMMENT_DEFAULT_RE, `$1${replacement}`);
            }
          }
        }
        outLines.push(`${key}=${replacement}`);
        continue;
      }
    }

    outLines.push(line);
  }

  if (!seenKeys.has('PVP')) {
    throw new Error('Invalid servertest.ini: missing required key "PVP="');
  }
  if (!seenKeys.has('DefaultPort')) {
    throw new Error('Invalid servertest.ini: missing required key "DefaultPort="');
  }
  if (seenKeys.size < 50) {
    throw new Error(`Invalid servertest.ini: expected at least 50 keys, found ${seenKeys.size}`);
  }

  return {
    content: `${outLines.join('\n')}\n`,
    keyCount: seenKeys.size,
  };
}

export function normalizeSandboxTemplate(rawLua) {
  if (typeof rawLua !== 'string' || rawLua.trim().length === 0) {
    throw new Error('Generated servertest_SandboxVars.lua is empty');
  }

  const normalizedNewlines = rawLua.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (!SANDBOX_ROOT_RE.test(normalizedNewlines)) {
    throw new Error('Invalid servertest_SandboxVars.lua: missing "SandboxVars = {"');
  }

  const lines = normalizedNewlines.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  const seenPaths = new Set();
  const sectionStack = [];
  let inRoot = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('--')) {
      continue;
    }

    if (!inRoot && /^SandboxVars\s*=\s*\{/.test(trimmed)) {
      inRoot = true;
      continue;
    }

    if (!inRoot) {
      continue;
    }

    if (/^[A-Za-z_][A-Za-z0-9_]*\s*=\s*\{\s*\},?\s*(?:--.*)?$/.test(trimmed)) {
      continue;
    }

    if (LUA_TABLE_OPEN_RE.test(trimmed)) {
      const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\{/.exec(trimmed);
      if (m) {
        sectionStack.push(m[1]);
      }
      continue;
    }

    if (/^\},?\s*(?:--.*)?$/.test(trimmed)) {
      if (sectionStack.length > 0) {
        sectionStack.pop();
      } else {
        inRoot = false;
      }
      continue;
    }

    const optMatch = LUA_OPTION_RE.exec(trimmed);
    if (optMatch) {
      const key = optMatch[1];
      const path = sectionStack.length > 0 ? `${sectionStack.join('.')}.${key}` : key;
      seenPaths.add(path);
    }
  }

  if (seenPaths.size < 50) {
    throw new Error(
      `Invalid servertest_SandboxVars.lua: expected at least 50 keys, found ${seenPaths.size}`
    );
  }

  return {
    content: `${lines.join('\n')}\n`,
    keyCount: seenPaths.size,
  };
}

function unescapeTranslationValue(raw) {
  return raw
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\"/g, '"')
    .replace(/\\\\/g, '\\');
}

export function parseSandboxTranslations(raw, filenameHint = '') {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return {};
  }

  const cleaned = raw.replace(/^\uFEFF/, '').trim();
  const entries = {};

  if (filenameHint.toLowerCase().endsWith('.json') || cleaned.startsWith('{')) {
    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      const withoutTrailingCommas = cleaned.replace(/,\s*([}\]])/g, '$1');
      parsed = JSON.parse(withoutTrailingCommas);
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [key, val] of Object.entries(parsed)) {
        if (typeof val === 'string') {
          entries[key] = val;
        }
      }
    }
  } else {
    const lines = cleaned.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    for (const line of lines) {
      const m = TRANSLATION_TXT_LINE_RE.exec(line);
      if (m) {
        entries[m[1]] = unescapeTranslationValue(m[2]);
      }
    }
  }

  const sorted = {};
  for (const key of Object.keys(entries).sort()) {
    sorted[key] = entries[key];
  }
  return sorted;
}

export function writeNormalizedTemplate({
  rawIni,
  outIniPath,
  rawSandbox = null,
  outSandboxPath = null,
  rawTranslations = null,
  translationsSourceName = '',
  outTranslationsPath = null,
  outMetaPath,
  branch = 'public',
  buildId,
  timeUpdated = null,
  now = new Date().toISOString(),
}) {
  if (!buildId || !/^\d+$/.test(String(buildId))) {
    throw new Error(`Invalid numeric buildId: ${String(buildId)}`);
  }

  const { content: iniContent, keyCount: iniKeyCount } = normalizeTemplate(rawIni);

  let sandboxContent = null;
  let sandboxKeyCount = 0;
  if (rawSandbox !== null) {
    const normalizedSandbox = normalizeSandboxTemplate(rawSandbox);
    sandboxContent = normalizedSandbox.content;
    sandboxKeyCount = normalizedSandbox.keyCount;
  }

  let translations = null;
  if (rawTranslations !== null && outTranslationsPath) {
    translations = parseSandboxTranslations(rawTranslations, translationsSourceName);
  }

  const meta = {
    status: 'populated',
    steamAppId: 380870,
    branch,
    buildId: String(buildId),
    timeUpdated: timeUpdated && /^\d+$/.test(String(timeUpdated)) ? String(timeUpdated) : null,
    updatedAt: now,
    iniKeyCount,
    sandboxKeyCount,
    source: 'official-steamcmd',
  };

  mkdirSync(dirname(outIniPath), { recursive: true });
  mkdirSync(dirname(outMetaPath), { recursive: true });
  writeFileSync(outIniPath, iniContent, 'utf8');

  if (sandboxContent !== null && outSandboxPath) {
    mkdirSync(dirname(outSandboxPath), { recursive: true });
    writeFileSync(outSandboxPath, sandboxContent, 'utf8');
  }

  if (translations !== null && outTranslationsPath) {
    mkdirSync(dirname(outTranslationsPath), { recursive: true });
    writeFileSync(outTranslationsPath, `${JSON.stringify(translations, null, 2)}\n`, 'utf8');
  }

  writeFileSync(outMetaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  return { content: iniContent, sandboxContent, translations, meta };
}

function runCli() {
  const args = process.argv.slice(2);
  const opts = {};

  for (let i = 0; i < args.length; i += 1) {
    const flag = args[i];
    const value = args[i + 1];
    if (flag === '--input') {
      opts.input = value;
      i += 1;
    } else if (flag === '--out-ini') {
      opts.outIniPath = value;
      i += 1;
    } else if (flag === '--sandbox-input') {
      opts.sandboxInput = value;
      i += 1;
    } else if (flag === '--out-sandbox') {
      opts.outSandboxPath = value;
      i += 1;
    } else if (flag === '--sandbox-translations') {
      opts.sandboxTranslations = value;
      i += 1;
    } else if (flag === '--out-translations') {
      opts.outTranslationsPath = value;
      i += 1;
    } else if (flag === '--out-meta') {
      opts.outMetaPath = value;
      i += 1;
    } else if (flag === '--branch') {
      opts.branch = value;
      i += 1;
    } else if (flag === '--build-id') {
      opts.buildId = value;
      i += 1;
    } else if (flag === '--time-updated') {
      opts.timeUpdated = value;
      i += 1;
    }
  }

  if (!opts.input || !opts.outIniPath || !opts.outMetaPath || !opts.buildId) {
    throw new Error(
      'Usage: node scripts/normalize-template.mjs --input <ini> --out-ini <path> --out-meta <path> --build-id <id> [--sandbox-input <lua> --out-sandbox <path>] [--sandbox-translations <path> --out-translations <path>] [--branch public] [--time-updated <unix>]'
    );
  }

  const rawIni = readFileSync(opts.input, 'utf8');
  const rawSandbox = opts.sandboxInput ? readFileSync(opts.sandboxInput, 'utf8') : null;
  const rawTranslations = opts.sandboxTranslations
    ? readFileSync(opts.sandboxTranslations, 'utf8')
    : null;

  const { meta } = writeNormalizedTemplate({
    rawIni,
    outIniPath: opts.outIniPath,
    rawSandbox,
    outSandboxPath: opts.outSandboxPath || null,
    rawTranslations,
    translationsSourceName: opts.sandboxTranslations || '',
    outTranslationsPath: opts.outTranslationsPath || null,
    outMetaPath: opts.outMetaPath,
    branch: opts.branch || 'public',
    buildId: opts.buildId,
    timeUpdated: opts.timeUpdated || null,
  });

  process.stdout.write(
    `Normalized official templates: ${meta.iniKeyCount} INI keys, ${meta.sandboxKeyCount} SandboxVars keys (build ${meta.buildId}, branch ${meta.branch})\n`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli();
}
