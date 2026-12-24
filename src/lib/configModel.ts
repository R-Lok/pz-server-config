import {
  classifyPreviewLines,
  createInitialValues,
  detectConfigFormat,
  formatKeyLabel,
  generateOptionValue,
  validateOption,
  type CategoryMeta,
  type ConfigDocument,
  type ConfigEntry,
  type ConfigFormat,
  type EnumChoice,
  type OptionKind,
  type OptionSpec,
  type PreviewLineInfo,
} from './configCore';
import { parseSandboxLua, serializeSandboxLua } from './sandboxLuaCodec';
import { parseServerIni, serializeServerIni } from './serverIniCodec';

export {
  classifyPreviewLines,
  createInitialValues,
  detectConfigFormat,
  formatKeyLabel,
  generateOptionValue,
  parseSandboxLua,
  parseServerIni,
  serializeSandboxLua,
  serializeServerIni,
  validateOption,
};

export type {
  CategoryMeta,
  ConfigDocument,
  ConfigEntry,
  ConfigFormat,
  EnumChoice,
  OptionKind,
  OptionSpec,
  PreviewLineInfo,
};

export function parseConfig(
  format: ConfigFormat,
  raw: string,
  translations?: Readonly<Record<string, string>>
): ConfigDocument {
  if (format === 'sandbox-lua') {
    return parseSandboxLua(raw, translations);
  }
  return parseServerIni(raw);
}

export function serializeConfig(
  doc: ConfigDocument,
  values: Record<string, string>,
  options: { includeComments: boolean }
): string {
  if (doc.format === 'sandbox-lua') {
    return serializeSandboxLua(doc, values, options);
  }
  return serializeServerIni(doc, values, options);
}

export function mergeImportedConfig(
  doc: ConfigDocument,
  importedRaw: string,
  translations?: Readonly<Record<string, string>>
): {
  values: Record<string, string>;
  updatedCount: number;
  unknownEntries: Array<{ id: string; value: string }>;
} {
  const imported = parseConfig(doc.format, importedRaw, translations);
  const values = createInitialValues(doc);
  let updatedCount = 0;
  const unknownEntries: Array<{ id: string; value: string }> = [];

  for (const opt of imported.options) {
    if (Object.prototype.hasOwnProperty.call(doc.specsById, opt.id)) {
      const targetSpec = doc.specsById[opt.id];
      if (!targetSpec.readOnly) {
        values[opt.id] = opt.defaultValue;
        updatedCount += 1;
      }
    } else {
      unknownEntries.push({ id: opt.id, value: opt.defaultValue });
    }
  }

  return { values, updatedCount, unknownEntries };
}
