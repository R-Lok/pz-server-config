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

export function normalizeTemplate(rawIni) {
  if (typeof rawIni !== 'string' || rawIni.trim().length === 0) {
    throw new Error('Generated servertest.ini is empty');
  }

  const normalizedNewlines = rawIni.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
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

export function writeNormalizedTemplate({
  rawIni,
  outIniPath,
  outMetaPath,
  branch = 'public',
  buildId,
  timeUpdated = null,
  now = new Date().toISOString(),
}) {
  if (!buildId || !/^\d+$/.test(String(buildId))) {
    throw new Error(`Invalid numeric buildId: ${String(buildId)}`);
  }

  const { content, keyCount } = normalizeTemplate(rawIni);
  const meta = {
    status: 'populated',
    steamAppId: 380870,
    branch,
    buildId: String(buildId),
    timeUpdated: timeUpdated && /^\d+$/.test(String(timeUpdated)) ? String(timeUpdated) : null,
    updatedAt: now,
    keyCount,
    source: 'official-steamcmd',
  };

  mkdirSync(dirname(outIniPath), { recursive: true });
  mkdirSync(dirname(outMetaPath), { recursive: true });
  writeFileSync(outIniPath, content, 'utf8');
  writeFileSync(outMetaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

  return { content, meta };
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
      'Usage: node scripts/normalize-template.mjs --input <path> --out-ini <path> --out-meta <path> --build-id <id> [--branch public] [--time-updated <unix>]'
    );
  }

  const rawIni = readFileSync(opts.input, 'utf8');
  const { meta } = writeNormalizedTemplate({
    rawIni,
    outIniPath: opts.outIniPath,
    outMetaPath: opts.outMetaPath,
    branch: opts.branch || 'public',
    buildId: opts.buildId,
    timeUpdated: opts.timeUpdated || null,
  });

  process.stdout.write(`Normalized official template: ${meta.keyCount} keys (build ${meta.buildId}, branch ${meta.branch})\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli();
}
