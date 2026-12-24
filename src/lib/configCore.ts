export type ConfigFormat = 'sandbox-lua' | 'server-ini';
export type OptionKind = 'boolean' | 'integer' | 'float' | 'enum' | 'password' | 'list' | 'string';

export interface EnumChoice {
  value: string;
  label: string;
}

export interface CategoryMeta {
  id: string;
  label: string;
  description: string;
}

export interface OptionSpec {
  id: string;
  key: string;
  section: string;
  label: string;
  kind: OptionKind;
  defaultValue: string;
  rawValueKind?: 'boolean' | 'number' | 'string';
  description: string;
  rawComments: string[];
  min?: number;
  max?: number;
  choices?: EnumChoice[];
  category: string;
  separator?: ',' | ';';
  generatable?: 'int32' | 'seed';
  readOnly?: boolean;
}

export type ConfigEntry =
  | { type: 'blank' }
  | { type: 'comment'; raw: string }
  | { type: 'raw'; raw: string }
  | { type: 'table-open'; section: string; key: string; raw: string }
  | { type: 'table-close'; section: string; raw: string }
  | {
      type: 'option';
      id: string;
      key: string;
      section: string;
      rawComments: string[];
      spec: OptionSpec;
      indent?: string;
      assign?: string;
      hasComma?: boolean;
      inlineComment?: string;
    };

export interface ConfigDocument {
  format: ConfigFormat;
  entries: ConfigEntry[];
  options: OptionSpec[];
  specsById: Record<string, OptionSpec>;
  categories: CategoryMeta[];
}

export interface PreviewLineInfo {
  line: string;
  isComment: boolean;
  isModified: boolean;
}

const BOUNDS_RE =
  /\s*\bMin(?:imum)?\s*[:=]\s*([-+]?\d+(?:[.,]\d+)?)\s*,?\s*\bMax(?:imum)?\s*[:=]\s*([-+]?\d+(?:[.,]\d+)?)(?:\s*,?\s*\bDefault\s*[:=]\s*\S+)?\.?/i;

const STANDALONE_DEFAULT_RE = /^\s*Default\s*[:=]\s*.+$/i;
const TRAILING_DEFAULT_RE = /\s*\bDefault\s*[:=]\s*[^.\n]+(?:\.|$)/i;
const INT_RE = /^-?\d+$/;
const FLOAT_DOT_RE = /^-?\d+(?:\.\d+)?$/;
const FLOAT_COMMA_RE = /^-?\d+,\d+$/;
export const NUMERIC_RE = /^-?\d+(?:[.,]\d+)?$/;

function parseLocaleNumber(raw: string): number {
  return Number(raw.replace(',', '.'));
}

export function formatKeyLabel(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z0-9])([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseBoundsFromLines(
  strippedLines: string[],
  options: { stripTrailingDefault?: boolean } = {}
): {
  min?: number;
  max?: number;
  boundsHasDecimal: boolean;
  cleanedLines: string[];
} {
  let min: number | undefined;
  let max: number | undefined;
  let boundsHasDecimal = false;
  const cleanedLines: string[] = [];

  for (const raw of strippedLines) {
    let text = raw.trim();
    const match = BOUNDS_RE.exec(text);
    if (match) {
      const minRaw = match[1];
      const maxRaw = match[2];
      const parsedMin = parseLocaleNumber(minRaw);
      const parsedMax = parseLocaleNumber(maxRaw);
      if (Number.isFinite(parsedMin) && Number.isFinite(parsedMax)) {
        min = parsedMin;
        max = parsedMax;
        if (
          minRaw.includes('.') ||
          minRaw.includes(',') ||
          maxRaw.includes('.') ||
          maxRaw.includes(',')
        ) {
          boundsHasDecimal = true;
        }
      }
      text = text.replace(BOUNDS_RE, '').trim();
    }
    if (STANDALONE_DEFAULT_RE.test(text)) {
      text = '';
    } else if (options.stripTrailingDefault && TRAILING_DEFAULT_RE.test(text)) {
      text = text.replace(TRAILING_DEFAULT_RE, '').trim();
    }
    if (text.length > 0) {
      cleanedLines.push(text);
    }
  }

  return { min, max, boundsHasDecimal, cleanedLines };
}

function cleanChoiceLabel(raw: string): string {
  return raw.trim().replace(/[.,;]+$/, '').trim();
}

const MULTI_CHOICE_GUARD_RE = /(?:[,;]\s*|\s{2,})\d+\s*(?:=|-)\s*|\s\d+\s*=\s*|\s\d+\s+-\s+/;

function parseMultiLineChoices(cleanedLines: string[]): {
  choices: EnumChoice[];
  matchedIndices: Set<number>;
} {
  const choices: EnumChoice[] = [];
  const matchedIndices = new Set<number>();

  for (let i = 0; i < cleanedLines.length; i += 1) {
    const line = cleanedLines[i];
    const m = /^(\d+)\s*(?:=|-|:)\s*(.+)$/.exec(line);
    if (m && !MULTI_CHOICE_GUARD_RE.test(m[2])) {
      const label = cleanChoiceLabel(m[2]);
      if (label.length > 0) {
        choices.push({ value: m[1], label });
        matchedIndices.add(i);
      }
    }
  }

  return { choices, matchedIndices };
}

function parseSingleLineEqualsChoices(line: string): EnumChoice[] {
  const choices: EnumChoice[] = [];
  const eqRe = /(?:^|[\s,;])(\d+)\s*=\s*([^,;\n]+?)(?=(?:\s+\d+\s*=|[,;]|$))/g;
  let m: RegExpExecArray | null;
  while ((m = eqRe.exec(line)) !== null) {
    const label = cleanChoiceLabel(m[2]);
    if (label.length > 0) {
      choices.push({ value: m[1], label });
    }
  }
  return choices;
}

function parseSingleLineDashChoices(line: string): EnumChoice[] {
  const choices: EnumChoice[] = [];
  const dashRe = /(?:^|[\s,;])(\d+)\s+-\s+([^,;\n]+?)(?=(?:[,;]|\s+\d+\s+-\s+|$))/g;
  let m: RegExpExecArray | null;
  while ((m = dashRe.exec(line)) !== null) {
    const label = cleanChoiceLabel(m[2]);
    if (label.length > 0) {
      choices.push({ value: m[1], label });
    }
  }
  return choices;
}

export function parseInlineChoicesFromLines(
  cleanedLines: string[],
  options: { stripMatchedLines?: boolean } = {}
): {
  choices?: EnumChoice[];
  remainingLines: string[];
} {
  const multi = parseMultiLineChoices(cleanedLines);
  if (multi.choices.length >= 2) {
    const remainingLines = options.stripMatchedLines
      ? cleanedLines.filter((_, idx) => !multi.matchedIndices.has(idx))
      : cleanedLines;
    return { choices: multi.choices, remainingLines };
  }

  for (let i = 0; i < cleanedLines.length; i += 1) {
    const line = cleanedLines[i];
    const eqMatches = parseSingleLineEqualsChoices(line);
    if (eqMatches.length >= 2) {
      const remainingLines = options.stripMatchedLines
        ? cleanedLines
            .map((entry, idx) => {
              if (idx !== i) return entry;
              const firstPos = entry.search(/(?:^|[\s,;])\d+\s*=/);
              if (firstPos <= 0) return '';
              return entry.slice(0, firstPos).replace(/[:\s]+$/, '').trim();
            })
            .filter((entry) => entry.length > 0)
        : cleanedLines;
      return { choices: eqMatches, remainingLines };
    }

    const dashMatches = parseSingleLineDashChoices(line);
    if (dashMatches.length >= 2) {
      const remainingLines = options.stripMatchedLines
        ? cleanedLines
            .map((entry, idx) => {
              if (idx !== i) return entry;
              const firstPos = entry.search(/(?:^|[\s,;])\d+\s+-\s+/);
              if (firstPos <= 0) return '';
              return entry.slice(0, firstPos).replace(/[:\s]+$/, '').trim();
            })
            .filter((entry) => entry.length > 0)
        : cleanedLines;
      return { choices: dashMatches, remainingLines };
    }
  }

  return { choices: undefined, remainingLines: cleanedLines };
}

export function createInitialValues(doc: ConfigDocument): Record<string, string> {
  const values: Record<string, string> = {};
  for (const opt of doc.options) {
    values[opt.id] = opt.defaultValue;
  }
  return values;
}

export function validateOption(spec: OptionSpec, value: string): string | null {
  if (spec.readOnly) {
    return null;
  }

  if (spec.kind === 'boolean') {
    if (value !== 'true' && value !== 'false') {
      return 'Must be true or false';
    }
    return null;
  }

  if (spec.kind === 'enum' && spec.choices && spec.choices.length > 0) {
    if (!spec.choices.some((c) => c.value === value)) {
      return `Must be one of: ${spec.choices.map((c) => c.value).join(', ')}`;
    }
    return null;
  }

  if (spec.kind === 'integer') {
    const trimmed = value.trim();
    if (!INT_RE.test(trimmed)) {
      return 'Must be a whole number';
    }
    const num = Number(trimmed);
    if (!Number.isSafeInteger(num)) {
      return 'Number is out of safe integer range';
    }
    if (spec.min !== undefined && num < spec.min) {
      return `Must be at least ${spec.min}`;
    }
    if (spec.max !== undefined && num > spec.max) {
      return `Must be at most ${spec.max}`;
    }
    return null;
  }

  if (spec.kind === 'float') {
    const trimmed = value.trim();
    if (FLOAT_COMMA_RE.test(trimmed)) {
      return 'Use a decimal point instead of a comma (e.g. 0.5)';
    }
    if (!FLOAT_DOT_RE.test(trimmed)) {
      return 'Must be a number';
    }
    const num = Number(trimmed);
    if (!Number.isFinite(num)) {
      return 'Must be a finite number';
    }
    if (spec.min !== undefined && num < spec.min) {
      return `Must be at least ${spec.min}`;
    }
    if (spec.max !== undefined && num > spec.max) {
      return `Must be at most ${spec.max}`;
    }
    return null;
  }

  return null;
}

export function detectConfigFormat(raw: string, filename?: string): ConfigFormat {
  if (filename) {
    const lower = filename.trim().toLowerCase();
    if (lower.endsWith('.lua')) {
      return 'sandbox-lua';
    }
    if (lower.endsWith('.ini')) {
      return 'server-ini';
    }
  }

  const text = raw.replace(/^\uFEFF/, '');
  if (/\bSandboxVars\s*=\s*\{/.test(text)) {
    return 'sandbox-lua';
  }

  const lines = text.split(/\r?\n/);
  let luaSignals = 0;
  let iniSignals = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    if (trimmed.startsWith('--')) {
      luaSignals += 1;
    } else if (trimmed.startsWith('#')) {
      iniSignals += 1;
    } else if (/^[A-Za-z_][A-Za-z0-9_]*\s*=\s*\{/.test(trimmed)) {
      luaSignals += 3;
    } else if (/^[A-Za-z_][A-Za-z0-9_]*\s*=\s*.+,\s*(?:--.*)?$/.test(trimmed)) {
      luaSignals += 1;
    } else if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(trimmed)) {
      iniSignals += 1;
    }
  }

  return luaSignals > iniSignals ? 'sandbox-lua' : 'server-ini';
}

export function generateOptionValue(kind: 'int32' | 'seed'): string {
  const randBytes = new Uint32Array(kind === 'int32' ? 1 : 16);
  if (
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.getRandomValues === 'function'
  ) {
    globalThis.crypto.getRandomValues(randBytes);
  } else {
    for (let i = 0; i < randBytes.length; i += 1) {
      randBytes[i] = Math.floor(Math.random() * 0xffffffff);
    }
  }

  if (kind === 'int32') {
    const val = 100_000_000 + (randBytes[0] % 900_000_000);
    return String(val);
  }

  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let seed = '';
  for (let i = 0; i < 16; i += 1) {
    seed += alphabet[randBytes[i] % alphabet.length];
  }
  return seed;
}

const LUA_ROOT_OPEN_RE = /^SandboxVars\s*=\s*\{/;
const LUA_EMPTY_TABLE_RE = /^[A-Za-z_][A-Za-z0-9_]*\s*=\s*\{\s*\},?\s*(?:--.*)?$/;
const LUA_TABLE_OPEN_RE = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\{\s*(?:--.*)?$/;
const LUA_TABLE_CLOSE_RE = /^\},?\s*(?:--.*)?$/;
const LUA_ASSIGN_RE = /^([A-Za-z_][A-Za-z0-9_]*)\s*=/;

export function classifyPreviewLines(
  format: ConfigFormat,
  serialized: string,
  modifiedIds: ReadonlySet<string>
): PreviewLineInfo[] {
  const lines = serialized.length > 0 ? serialized.split('\n') : [];
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  if (format === 'server-ini') {
    return lines.map((line) => {
      const trimmed = line.trim();
      const isComment = trimmed.startsWith('#');
      let isModified = false;
      if (!isComment && trimmed.length > 0) {
        const eq = line.indexOf('=');
        if (eq > 0) {
          const key = line.slice(0, eq).trim();
          isModified = modifiedIds.has(key);
        }
      }
      return { line, isComment, isModified };
    });
  }

  const sectionStack: string[] = [];
  let inRoot = false;

  return lines.map((line) => {
    const trimmed = line.trim();
    const isComment = trimmed.startsWith('--');
    if (isComment || trimmed.length === 0) {
      return { line, isComment, isModified: false };
    }

    if (!inRoot && LUA_ROOT_OPEN_RE.test(trimmed)) {
      inRoot = true;
      return { line, isComment: false, isModified: false };
    }

    if (inRoot) {
      if (LUA_EMPTY_TABLE_RE.test(trimmed)) {
        return { line, isComment: false, isModified: false };
      }

      const openMatch = LUA_TABLE_OPEN_RE.exec(trimmed);
      if (openMatch) {
        sectionStack.push(openMatch[1]);
        return { line, isComment: false, isModified: false };
      }

      if (LUA_TABLE_CLOSE_RE.test(trimmed)) {
        if (sectionStack.length > 0) {
          sectionStack.pop();
        } else {
          inRoot = false;
        }
        return { line, isComment: false, isModified: false };
      }

      const assignMatch = LUA_ASSIGN_RE.exec(trimmed);
      if (assignMatch) {
        const key = assignMatch[1];
        const id = sectionStack.length > 0 ? `${sectionStack.join('.')}.${key}` : key;
        return { line, isComment: false, isModified: modifiedIds.has(id) };
      }
    }

    return { line, isComment: false, isModified: false };
  });
}
