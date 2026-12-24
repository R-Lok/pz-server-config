import {
  NUMERIC_RE,
  parseBoundsFromLines,
  parseInlineChoicesFromLines,
  type ConfigDocument,
  type ConfigEntry,
  type OptionKind,
  type OptionSpec,
} from './configCore';
import {
  CATEGORIES,
  GENERATABLE_KEYS,
  LIST_SEPARATORS,
  PASSWORD_KEYS,
  resolveCategory,
  resolveKnownChoices,
} from './optionMeta';

function stripIniCommentPrefix(line: string): string {
  return line.replace(/^\s*#\s?/, '').trim();
}

function inferIniOptionSpec(key: string, defaultValue: string, rawComments: string[]): OptionSpec {
  const stripped = rawComments.map(stripIniCommentPrefix);
  const { min, max, boundsHasDecimal, cleanedLines } = parseBoundsFromLines(stripped);
  const { choices: inlineChoices } = parseInlineChoicesFromLines(cleanedLines, {
    stripMatchedLines: false,
  });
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
    id: key,
    key,
    section: '',
    label: key,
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

export function parseServerIni(raw: string): ConfigDocument {
  if (!raw || raw.trim().length === 0) {
    return {
      format: 'server-ini',
      entries: [],
      options: [],
      specsById: {},
      categories: [],
    };
  }

  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop();
  }

  const entries: ConfigEntry[] = [];
  const options: OptionSpec[] = [];
  const specsById: Record<string, OptionSpec> = {};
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

      const spec = inferIniOptionSpec(key, value, rawComments);
      entries.push({
        type: 'option',
        id: key,
        key,
        section: '',
        rawComments,
        spec,
      });

      const existingIdx = options.findIndex((o) => o.id === key);
      if (existingIdx >= 0) {
        options[existingIdx] = spec;
      } else {
        options.push(spec);
      }
      specsById[key] = spec;
    } else {
      flushComments();
      entries.push({ type: 'comment', raw: line });
    }
  }

  flushComments();

  return {
    format: 'server-ini',
    entries,
    options,
    specsById,
    categories: CATEGORIES.map((c) => ({ ...c })),
  };
}

export function serializeServerIni(
  doc: ConfigDocument,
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
      const value = Object.prototype.hasOwnProperty.call(values, entry.id)
        ? values[entry.id]
        : entry.spec.defaultValue;
      lines.push(`${entry.key}=${value}`);
    } else if (options.includeComments) {
      lines.push(entry.type === 'blank' ? '' : entry.raw);
    }
  }

  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}
