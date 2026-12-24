import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

function tokenizeVdf(input) {
  const tokens = [];
  let i = 0;
  const len = input.length;

  while (i < len) {
    const ch = input[i];

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      i += 1;
      continue;
    }

    if (ch === '/' && input[i + 1] === '/') {
      while (i < len && input[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    if (ch === '{' || ch === '}') {
      tokens.push({ type: ch, value: ch });
      i += 1;
      continue;
    }

    if (ch === '"') {
      i += 1;
      let str = '';
      while (i < len && input[i] !== '"') {
        if (input[i] === '\\' && i + 1 < len) {
          i += 1;
          str += input[i];
        } else {
          str += input[i];
        }
        i += 1;
      }
      if (i < len && input[i] === '"') {
        i += 1;
      }
      tokens.push({ type: 'string', value: str });
      continue;
    }

    let word = '';
    while (i < len && !/[\s{}"]/.test(input[i])) {
      word += input[i];
      i += 1;
    }
    tokens.push({ type: 'string', value: word });
  }

  return tokens;
}

function parseVdfObject(tokens, state) {
  const obj = {};
  while (state.index < tokens.length) {
    const tok = tokens[state.index];
    if (tok.type === '}') {
      state.index += 1;
      return obj;
    }
    if (tok.type !== 'string') {
      state.index += 1;
      continue;
    }
    const key = tok.value;
    state.index += 1;
    const next = tokens[state.index];
    if (!next) {
      break;
    }
    if (next.type === '{') {
      state.index += 1;
      obj[key] = parseVdfObject(tokens, state);
    } else if (next.type === 'string') {
      state.index += 1;
      obj[key] = next.value;
    }
  }
  return obj;
}

function extractRootVdfSlice(rawStdout, appId = '380870') {
  const marker = `"${appId}"`;
  let searchFrom = 0;
  while (searchFrom < rawStdout.length) {
    const idx = rawStdout.indexOf(marker, searchFrom);
    if (idx === -1) {
      return null;
    }
    const after = rawStdout.slice(idx + marker.length);
    const braceMatch = /^\s*\{/.exec(after);
    if (braceMatch) {
      return rawStdout.slice(idx);
    }
    searchFrom = idx + marker.length;
  }
  return null;
}

export function parseVdfBuildId(vdfStdout, branch = 'public', appId = '380870') {
  if (typeof vdfStdout !== 'string' || vdfStdout.trim().length === 0) {
    throw new Error('Empty SteamCMD app_info_print output');
  }

  const slice = extractRootVdfSlice(vdfStdout, appId);
  if (!slice) {
    throw new Error(`Could not find VDF root block for App ID ${appId}`);
  }

  const tokens = tokenizeVdf(slice);
  if (tokens.length < 2 || tokens[0].value !== appId || tokens[1].type !== '{') {
    throw new Error(`Malformed VDF root block for App ID ${appId}`);
  }

  const state = { index: 2 };
  const appInfo = parseVdfObject(tokens, state);
  const branches = appInfo?.depots?.branches;
  if (!branches || typeof branches !== 'object') {
    throw new Error(`No depots.branches section found in VDF for App ID ${appId}`);
  }

  const branchData = branches[branch];
  if (!branchData || typeof branchData !== 'object') {
    const available = Object.keys(branches).join(', ') || '(none)';
    throw new Error(`Branch "${branch}" not found in App ID ${appId}. Available branches: ${available}`);
  }

  const buildId = branchData.buildid;
  if (typeof buildId !== 'string' || !/^\d+$/.test(buildId)) {
    throw new Error(`Branch "${branch}" is missing a valid numeric buildid`);
  }

  const timeUpdated =
    typeof branchData.timeupdated === 'string' && /^\d+$/.test(branchData.timeupdated)
      ? branchData.timeupdated
      : null;

  return { buildId, timeUpdated };
}

function runCli() {
  const args = process.argv.slice(2);
  let branch = 'public';
  let filePath = null;

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--branch' && args[i + 1]) {
      branch = args[i + 1];
      i += 1;
    } else if (!args[i].startsWith('--')) {
      filePath = args[i];
    }
  }

  const input = filePath ? readFileSync(filePath, 'utf8') : readFileSync(0, 'utf8');
  const result = parseVdfBuildId(input, branch);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runCli();
}
