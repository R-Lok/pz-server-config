import {
  GENERATABLE_KEYS,
  LIST_SEPARATORS,
  PASSWORD_KEYS,
  resolveCategory,
  resolveKnownChoices,
  type CategoryId,
  type EnumChoice,
} from './optionMeta';

export type { CategoryId, EnumChoice };

export type OptionKind = 'boolean' | 'integer' | 'float' | 'enum' | 'password' | 'list' | 'string';

export interface OptionSpec {
  key: string;
  kind: OptionKind;
  defaultValue: string;
  description: string;
  rawComments: string[];
  min?: number;
  max?: number;
  choices?: EnumChoice[];
  category: CategoryId;
  separator?: ',' | ';';
  generatable?: 'int32' | 'seed';
}

export type IniEntry =
  | { type: 'blank' }
  | { type: 'comment'; raw: string }
  | { type: 'option'; key: string; rawComments: string[]; spec: OptionSpec };

export interface IniDocument {
  entries: IniEntry[];
  options: OptionSpec[];
  specsByKey: Record<string, OptionSpec>;
}

const BOUNDS_RE =
  /\s*\bMin(?:imum)?\s*[:=]\s*([-+]?\d+(?:[.,]\d+)?)\s*,?\s*\bMax(?:imum)?\s*[:=]\s*([-+]?\d+(?:[.,]\d+)?)(?:\s*,?\s*\bDefault\s*[:=]\s*\S+)?\.?/i;

const STANDALONE_DEFAULT_RE = /^\s*Default\s*[:=]\s*\S+\.?\s*$/i;
const NUMERIC_RE = /^-?\d+(?:[.,]\d+)?$/;
const INT_RE = /^-?\d+$/;
const FLOAT_DOT_RE = /^-?\d+(?:\.\d+)?$/;
const FLOAT_COMMA_RE = /^-?\d+,\d+$/;

function parseLocaleNumber(raw: string): number {
  return Number(raw.replace(',', '.'));
}

function stripCommentPrefix(line: string): string {
  return line.replace(/^\s*#\s?/, '').trim();
}

function parseBounds(commentLines: string[]): {
  min?: number;
  max?: number;
  boundsHasDecimal: boolean;
  cleanedLines: string[];
} {
  let min: number | undefined;
  let max: number | undefined;
  let boundsHasDecimal = false;
  const cleanedLines: string[] = [];

  for (const raw of commentLines) {
    let text = stripCommentPrefix(raw);
    const match = BOUNDS_RE.exec(text);
    if (match) {
      const minRaw = match[1];
      const maxRaw = match[2];
      const parsedMin = parseLocaleNumber(minRaw);
      const parsedMax = parseLocaleNumber(maxRaw);
      if (Number.isFinite(parsedMin) && Number.isFinite(parsedMax)) {
        min = parsedMin;
        max = parsedMax;
        if (minRaw.includes('.') || minRaw.includes(',') || maxRaw.includes('.') || maxRaw.includes(',')) {
          boundsHasDecimal = true;
        }
      }
      text = text.replace(BOUNDS_RE, '').trim();
    }
    if (STANDALONE_DEFAULT_RE.test(text)) {
      text = '';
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

function parseMultiLineChoices(cleanedLines: string[]): EnumChoice[] {
  const choices: EnumChoice[] = [];
  for (const line of cleanedLines) {
    const m = /^(\d+)\s*(?:=|-|:)\s*(.+)$/.exec(line);
    if (m && !/\b\d+\s*(?:=|-)\s*/.test(m[2])) {
      const label = cleanChoiceLabel(m[2]);
      if (label.length > 0) {
        choices.push({ value: m[1], label });
      }
    }
  }
  return choices;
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
  const dashRe = /(?:^|[\s,;])(\d+)\s*-\s*([^,;\n]+?)(?=(?:[,;]|\s+\d+\s*-|$))/g;
  let m: RegExpExecArray | null;
  while ((m = dashRe.exec(line)) !== null) {
    const label = cleanChoiceLabel(m[2]);
    if (label.length > 0) {
      choices.push({ value: m[1], label });
    }
  }
  return choices;
}

function parseInlineChoices(cleanedLines: string[]): EnumChoice[] | undefined {
  const multiLineChoices = parseMultiLineChoices(cleanedLines);
  if (multiLineChoices.length >= 2) {
    return multiLineChoices;
  }

  for (const line of cleanedLines) {
    const eqMatches = parseSingleLineEqualsChoices(line);
    if (eqMatches.length >= 2) {
      return eqMatches;
    }

    const dashMatches = parseSingleLineDashChoices(line);
    if (dashMatches.length >= 2) {
      return dashMatches;
    }
  }

  return undefined;
}

function inferOptionSpec(key: string, defaultValue: string, rawComments: string[]): OptionSpec {
  const { min, max, boundsHasDecimal, cleanedLines } = parseBounds(rawComments);
  const inlineChoices = parseInlineChoices(cleanedLines);
  const knownChoices = inlineChoices ? undefined : resolveKnownChoices(key, defaultValue);
  const choices = inlineChoices ?? knownChoices;
  const separator = LIST_SEPARATORS[key];
  const generatable = GENERATABLE_KEYS[key];
  const category = resolveCategory(key);

  let kind: OptionKind;
  if (PASSWORD_KEYS.has(key)) {
    kind = 'password';
  } else if (separator) {
    kind = 'list';
  } else if (choices && choices.length >= 2) {
    kind = 'enum';
  } else if (defaultValue === 'true' || defaultValue === 'false') {
    kind = 'boolean';
  } else if (
    (defaultValue !== '' && NUMERIC_RE.test(defaultValue)) ||
    min !== undefined ||
    max !== undefined
  ) {
    const defaultHasDecimal = defaultValue.includes('.') || defaultValue.includes(',');
    const minNonInt = min !== undefined && !Number.isInteger(min);
    const maxNonInt = max !== undefined && !Number.isInteger(max);
    kind = boundsHasDecimal || defaultHasDecimal || minNonInt || maxNonInt ? 'float' : 'integer';
  } else {
    kind = 'string';
  }

  return {
    key,
    kind,
    defaultValue,
    description: cleanedLines.join(' '),
    rawComments,
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    ...(choices ? { choices } : {}),
    category,
    ...(separator ? { separator } : {}),
    ...(generatable ? { generatable } : {}),
  };
}

export function parseIni(raw: string): IniDocument {
  if (!raw || raw.trim().length === 0) {
    return { entries: [], options: [], specsByKey: {} };
  }

  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  const entries: IniEntry[] = [];
  const options: OptionSpec[] = [];
  const specsByKey: Record<string, OptionSpec> = {};
  let pendingComments: string[] = [];

  const flushComments = () => {
    for (const c of pendingComments) {
      entries.push({ type: 'comment', raw: c });
    }
    pendingComments = [];
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed === '') {
      flushComments();
      entries.push({ type: 'blank' });
      continue;
    }

    if (trimmed.startsWith('#')) {
      pendingComments.push(line);
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex > 0) {
      const key = line.slice(0, eqIndex).trim();
      const value = line.slice(eqIndex + 1);
      const rawComments = pendingComments;
      pendingComments = [];

      const spec = inferOptionSpec(key, value, rawComments);
      entries.push({ type: 'option', key, rawComments, spec });

      const existingIdx = options.findIndex((o) => o.key === key);
      if (existingIdx >= 0) {
        options[existingIdx] = spec;
      } else {
        options.push(spec);
      }
      specsByKey[key] = spec;
    } else {
      flushComments();
      entries.push({ type: 'comment', raw: line });
    }
  }

  flushComments();

  return { entries, options, specsByKey };
}

export function createInitialValues(doc: IniDocument): Record<string, string> {
  const values: Record<string, string> = {};
  for (const opt of doc.options) {
    values[opt.key] = opt.defaultValue;
  }
  return values;
}

export function validateOption(spec: OptionSpec, value: string): string | null {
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

export function serializeIni(
  doc: IniDocument,
  values: Record<string, string>,
  options: { includeComments: boolean }
): string {
  if (doc.entries.length === 0) {
    return '';
  }

  const lines: string[] = [];
  for (const entry of doc.entries) {
    if (entry.type === 'option') {
      if (options.includeComments) {
        for (const comment of entry.rawComments) {
          lines.push(comment);
        }
      }
      const value = Object.prototype.hasOwnProperty.call(values, entry.key)
        ? values[entry.key]
        : entry.spec.defaultValue;
      lines.push(`${entry.key}=${value}`);
    } else if (options.includeComments) {
      lines.push(entry.type === 'blank' ? '' : entry.raw);
    }
  }

  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

export function mergeImportedIni(
  doc: IniDocument,
  importedRaw: string
): {
  values: Record<string, string>;
  updatedCount: number;
  unknownEntries: Array<{ key: string; value: string }>;
} {
  const imported = parseIni(importedRaw);
  const values = createInitialValues(doc);
  let updatedCount = 0;
  const unknownEntries: Array<{ key: string; value: string }> = [];

  for (const opt of imported.options) {
    if (Object.prototype.hasOwnProperty.call(doc.specsByKey, opt.key)) {
      values[opt.key] = opt.defaultValue;
      updatedCount += 1;
    } else {
      unknownEntries.push({ key: opt.key, value: opt.defaultValue });
    }
  }

  return { values, updatedCount, unknownEntries };
}

export function generateOptionValue(kind: 'int32' | 'seed'): string {
  const randBytes = new Uint32Array(kind === 'int32' ? 1 : 16);
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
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
