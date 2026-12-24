import {
  formatKeyLabel,
  NUMERIC_RE,
  parseBoundsFromLines,
  parseInlineChoicesFromLines,
  type ConfigDocument,
  type ConfigEntry,
  type EnumChoice,
  type OptionKind,
  type OptionSpec,
} from './configCore';
import {
  buildSandboxCategories,
  resolveSandboxCategory,
  SANDBOX_LIST_SEPARATORS,
} from './sandboxMeta';

const ROOT_OPEN_RE = /^(\s*)SandboxVars\s*=\s*\{\s*(?:--.*)?$/;
const EMPTY_TABLE_RE = /^(\s*)([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\{\s*\},?\s*(?:--.*)?$/;
const TABLE_OPEN_RE = /^(\s*)([A-Za-z_][A-Za-z0-9_]*)\s*=\s*\{\s*(?:--.*)?$/;
const TABLE_CLOSE_RE = /^\s*\},?\s*(?:--.*)?$/;
const OPTION_ASSIGN_RE = /^(\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*=\s*)(.+)$/;

function stripLuaCommentPrefix(line: string): string {
  return line.replace(/^\s*--\s?/, '').trim();
}

function cleanTranslationText(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<LINE>/gi, ' ')
    .replace(/<(?:BHC|GHC|RGB:[^>]+|SIZE:[^>]+|H\d|SPACE|CENTRE|LEFT|RIGHT|IMAGE(?:CENTRE)?:[^>]+|SETX:[^>]+)>/gi, ' ')
    .replace(/\\n/g, ' ')
    .replace(/\r?\n/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function unescapeLuaString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') {
        out += '\n';
      } else if (next === 'r') {
        out += '\r';
      } else if (next === 't') {
        out += '\t';
      } else {
        out += next;
      }
      i += 1;
    } else {
      out += ch;
    }
  }
  return out;
}

function escapeLuaString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t');
}

function parseLuaValueSegment(rhs: string): {
  value: string;
  rawValueKind: 'boolean' | 'number' | 'string';
  hasComma: boolean;
  inlineComment: string;
} {
  if (rhs.startsWith('"') || rhs.startsWith("'")) {
    const quote = rhs[0];
    let i = 1;
    let escaped = false;
    for (; i < rhs.length; i += 1) {
      const ch = rhs[i];
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        break;
      }
    }
    const inner = rhs.slice(1, i);
    const rest = i < rhs.length ? rhs.slice(i + 1) : '';
    const commaMatch = /^(\s*)(,)([\s\S]*)$/.exec(rest);
    const hasComma = Boolean(commaMatch);
    const afterComma = commaMatch ? commaMatch[3] : rest;
    const commentIdx = afterComma.indexOf('--');
    const inlineComment = commentIdx >= 0 ? afterComma : '';

    return {
      value: unescapeLuaString(inner),
      rawValueKind: 'string',
      hasComma,
      inlineComment,
    };
  }

  const commentMatch = /(\s*--[\s\S]*)$/.exec(rhs);
  const inlineComment = commentMatch ? commentMatch[1] : '';
  const valuePart = commentMatch ? rhs.slice(0, commentMatch.index) : rhs;
  const trimmedEnd = valuePart.trimEnd();
  const hasComma = trimmedEnd.endsWith(',');
  const token = (hasComma ? trimmedEnd.slice(0, -1) : trimmedEnd).trim();

  let rawValueKind: 'boolean' | 'number' | 'string';
  if (token === 'true' || token === 'false') {
    rawValueKind = 'boolean';
  } else if (/^-?\d+(?:\.\d+)?$/.test(token)) {
    rawValueKind = 'number';
  } else {
    rawValueKind = 'string';
  }

  return { value: token, rawValueKind, hasComma, inlineComment };
}

function resolveTranslationLookup(
  section: string,
  key: string,
  translations?: Readonly<Record<string, string>>
): { label?: string; description?: string; choices?: EnumChoice[] } {
  if (!translations) {
    return {};
  }

  const sectionUnderscore = section.replace(/\./g, '_');
  const leafSection = section.includes('.') ? section.slice(section.lastIndexOf('.') + 1) : section;

  const baseCandidates: string[] = [];
  if (section.length > 0) {
    baseCandidates.push(`Sandbox_${sectionUnderscore}_${key}`);
    if (leafSection !== sectionUnderscore) {
      baseCandidates.push(`Sandbox_${leafSection}_${key}`);
    }
    if (leafSection === 'ZombieLore') {
      baseCandidates.push(`Sandbox_Z${key}`);
    }
    if (leafSection === 'ZombieConfig' || leafSection === 'Map' || leafSection === 'ZombieLore') {
      baseCandidates.push(`Sandbox_${key}`);
    }
  } else {
    baseCandidates.push(`Sandbox_${key}`);
  }

  let label: string | undefined;
  let description: string | undefined;
  let matchedBase: string | undefined;

  for (const candidate of baseCandidates) {
    if (!label && typeof translations[candidate] === 'string' && translations[candidate].trim().length > 0) {
      label = cleanTranslationText(translations[candidate]);
      matchedBase = candidate;
    }
    const tooltipKey = `${candidate}_tooltip`;
    if (
      !description &&
      typeof translations[tooltipKey] === 'string' &&
      translations[tooltipKey].trim().length > 0
    ) {
      description = cleanTranslationText(translations[tooltipKey]);
    }
  }

  let choices: EnumChoice[] | undefined;
  const choiceBases = matchedBase ? [matchedBase, ...baseCandidates] : baseCandidates;
  for (const base of choiceBases) {
    const found: EnumChoice[] = [];
    for (let idx = 1; idx <= 20; idx += 1) {
      const optKey = `${base}_option${idx}`;
      const text = translations[optKey];
      if (typeof text === 'string' && text.trim().length > 0) {
        found.push({ value: String(idx), label: cleanTranslationText(text) });
      } else {
        break;
      }
    }
    if (found.length >= 2) {
      choices = found;
      break;
    }
  }

  return { label, description, choices };
}

function inferSandboxOptionSpec(
  section: string,
  key: string,
  defaultValue: string,
  rawValueKind: 'boolean' | 'number' | 'string',
  rawComments: string[],
  translations?: Readonly<Record<string, string>>
): OptionSpec {
  const id = section.length > 0 ? `${section}.${key}` : key;
  const stripped = rawComments.map(stripLuaCommentPrefix);
  const { min, max, boundsHasDecimal, cleanedLines } = parseBoundsFromLines(stripped, {
    stripTrailingDefault: true,
  });
  const { choices: inlineChoices, remainingLines } = parseInlineChoicesFromLines(cleanedLines, {
    stripMatchedLines: true,
  });

  const translated = resolveTranslationLookup(section, key, translations);
  const allowTranslatedChoices =
    min === undefined &&
    max === undefined &&
    translated.choices !== undefined &&
    translated.choices.some((choice) => choice.value === defaultValue);
  const choices = inlineChoices ?? (allowTranslatedChoices ? translated.choices : undefined);
  const separator = section === '' ? SANDBOX_LIST_SEPARATORS[key] : undefined;
  const readOnly = section === '' && key === 'VERSION';
  const category = resolveSandboxCategory(section, key);

  let kind: OptionKind;
  if (separator) {
    kind = 'list';
  } else if (rawValueKind === 'boolean' || defaultValue === 'true' || defaultValue === 'false') {
    kind = 'boolean';
  } else if (rawValueKind === 'string') {
    kind = 'string';
  } else if (choices && choices.length >= 2 && !boundsHasDecimal && !defaultValue.includes('.')) {
    kind = 'enum';
  } else if (
    rawValueKind === 'number' ||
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

  const commentDescription = remainingLines.join(' ').trim();
  const description = translated.description || commentDescription;
  const label = translated.label || formatKeyLabel(key);

  return {
    id,
    key,
    section,
    label,
    kind,
    defaultValue,
    rawValueKind,
    description,
    rawComments,
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    ...(choices && kind === 'enum' ? { choices } : {}),
    category,
    ...(separator ? { separator } : {}),
    ...(readOnly ? { readOnly: true } : {}),
  };
}

export function parseSandboxLua(
  raw: string,
  translations?: Readonly<Record<string, string>>
): ConfigDocument {
  if (!raw || raw.trim().length === 0) {
    return {
      format: 'sandbox-lua',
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
  const sectionStack: string[] = [];
  const hasRootWrapper = lines.some((l) => ROOT_OPEN_RE.test(l));
  let inRoot = !hasRootWrapper;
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

    if (trimmed.startsWith('--')) {
      pendingComments.push(line);
      continue;
    }

    if (!inRoot && ROOT_OPEN_RE.test(line)) {
      flushComments();
      inRoot = true;
      entries.push({ type: 'table-open', section: '', key: 'SandboxVars', raw: line });
      continue;
    }

    if (inRoot) {
      if (EMPTY_TABLE_RE.test(line)) {
        flushComments();
        entries.push({ type: 'raw', raw: line });
        continue;
      }

      const tableOpenMatch = TABLE_OPEN_RE.exec(line);
      if (tableOpenMatch) {
        flushComments();
        const tableKey = tableOpenMatch[2];
        sectionStack.push(tableKey);
        entries.push({
          type: 'table-open',
          section: sectionStack.join('.'),
          key: tableKey,
          raw: line,
        });
        continue;
      }

      if (TABLE_CLOSE_RE.test(line)) {
        flushComments();
        if (sectionStack.length > 0) {
          const closedSection = sectionStack.join('.');
          sectionStack.pop();
          entries.push({ type: 'table-close', section: closedSection, raw: line });
        } else {
          inRoot = false;
          entries.push({ type: 'table-close', section: '', raw: line });
        }
        continue;
      }

      const assignMatch = OPTION_ASSIGN_RE.exec(line);
      if (assignMatch) {
        const indent = assignMatch[1];
        const key = assignMatch[2];
        const assign = assignMatch[3];
        const rhs = assignMatch[4];
        const section = sectionStack.join('.');
        const parsedVal = parseLuaValueSegment(rhs);
        const rawComments = pendingComments;
        pendingComments = [];

        const spec = inferSandboxOptionSpec(
          section,
          key,
          parsedVal.value,
          parsedVal.rawValueKind,
          rawComments,
          translations
        );

        entries.push({
          type: 'option',
          id: spec.id,
          key,
          section,
          rawComments,
          spec,
          indent,
          assign,
          hasComma: parsedVal.hasComma,
          inlineComment: parsedVal.inlineComment,
        });

        const existingIdx = options.findIndex((o) => o.id === spec.id);
        if (existingIdx >= 0) {
          options[existingIdx] = spec;
        } else {
          options.push(spec);
        }
        specsById[spec.id] = spec;
        continue;
      }
    }

    flushComments();
    entries.push({ type: 'raw', raw: line });
  }

  flushComments();

  return {
    format: 'sandbox-lua',
    entries,
    options,
    specsById,
    categories: buildSandboxCategories(options),
  };
}

function stripInlineLuaComment(raw: string): string {
  const idx = raw.indexOf('--');
  return idx >= 0 ? raw.slice(0, idx).trimEnd() : raw;
}

function formatLuaOptionValue(value: string, rawValueKind?: 'boolean' | 'number' | 'string'): string {
  if (rawValueKind === 'string') {
    return `"${escapeLuaString(value)}"`;
  }
  return value;
}

export function serializeSandboxLua(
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
      const value =
        !entry.spec.readOnly && Object.prototype.hasOwnProperty.call(values, entry.id)
          ? values[entry.id]
          : entry.spec.defaultValue;
      const formatted = formatLuaOptionValue(value, entry.spec.rawValueKind);
      const comma = entry.hasComma ? ',' : '';
      const trailing =
        options.includeComments && entry.inlineComment ? entry.inlineComment : '';
      lines.push(`${entry.indent ?? '    '}${entry.key}${entry.assign ?? ' = '}${formatted}${comma}${trailing}`);
    } else if (entry.type === 'table-open' || entry.type === 'table-close') {
      lines.push(options.includeComments ? entry.raw : stripInlineLuaComment(entry.raw));
    } else if (entry.type === 'raw') {
      lines.push(options.includeComments ? entry.raw : stripInlineLuaComment(entry.raw));
    } else if (options.includeComments) {
      lines.push(entry.type === 'blank' ? '' : entry.raw);
    }
  }

  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}
