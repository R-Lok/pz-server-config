import { createInitialValues, type ConfigDocument } from './configCore';

export const SAVED_CONFIGS_STORAGE_KEY = 'pz-server-config:saved-profiles:v1';

const STORAGE_SCHEMA_VERSION = 1;
const DEFAULT_SERVER_NAME = 'servertest';
const FORBIDDEN_MAP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface SavedConfigProfile {
  id: string;
  name: string;
  serverName: string;
  updatedAt: string;
  sandboxOverrides: Record<string, string>;
  iniOverrides: Record<string, string>;
  customSandboxRaw?: string;
  customIniRaw?: string;
}

export interface ConfigSnapshot {
  serverName: string;
  sandboxOverrides: Record<string, string>;
  iniOverrides: Record<string, string>;
  customSandboxRaw?: string;
  customIniRaw?: string;
}

export interface UpsertProfileInput extends ConfigSnapshot {
  id?: string;
  name: string;
  nowIso?: string;
}

export type StorageWriteResult = { ok: true } | { ok: false; error: string };

export type RenameProfileResult =
  | { ok: true; profiles: SavedConfigProfile[]; renamed: SavedConfigProfile }
  | { ok: false; error: string };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeServerName(serverName: string): string {
  const trimmed = serverName.trim();
  return trimmed.length > 0 ? trimmed : DEFAULT_SERVER_NAME;
}

function sanitizeOverrides(raw: unknown): Record<string, string> | null {
  if (!isPlainObject(raw)) {
    return null;
  }
  const clean: Record<string, string> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (key.length === 0 || FORBIDDEN_MAP_KEYS.has(key)) {
      continue;
    }
    if (typeof val === 'string') {
      clean[key] = val;
    }
  }
  return clean;
}

function cloneOverrides(overrides: Readonly<Record<string, string>>): Record<string, string> {
  const copy: Record<string, string> = {};
  for (const [key, val] of Object.entries(overrides)) {
    if (key.length === 0 || FORBIDDEN_MAP_KEYS.has(key)) {
      continue;
    }
    copy[key] = val;
  }
  return copy;
}

function mapsEqual(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) {
    return false;
  }
  for (const key of keysA) {
    if (!Object.prototype.hasOwnProperty.call(b, key) || a[key] !== b[key]) {
      return false;
    }
  }
  return true;
}

function sortProfilesNewestFirst(
  profiles: readonly SavedConfigProfile[],
  prioritizeId?: string
): SavedConfigProfile[] {
  return [...profiles].sort((a, b) => {
    const diff = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    if (diff !== 0) {
      return diff;
    }
    if (prioritizeId) {
      if (a.id === prioritizeId && b.id !== prioritizeId) return -1;
      if (b.id === prioritizeId && a.id !== prioritizeId) return 1;
    }
    return 0;
  });
}

function generateProfileId(existingIds: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate =
      typeof globalThis.crypto !== 'undefined' &&
      typeof globalThis.crypto.randomUUID === 'function'
        ? globalThis.crypto.randomUUID()
        : `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    if (!existingIds.has(candidate)) {
      return candidate;
    }
  }
  return `profile-${Date.now().toString(36)}-${existingIds.size + 1}`;
}

export function normalizeProfileName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

export function findProfileByName(
  profiles: readonly SavedConfigProfile[],
  name: string
): SavedConfigProfile | undefined {
  const target = normalizeProfileName(name).toLowerCase();
  if (target.length === 0) {
    return undefined;
  }
  return profiles.find((profile) => normalizeProfileName(profile.name).toLowerCase() === target);
}

export function extractOverrides(
  doc: ConfigDocument,
  values: Record<string, string>
): Record<string, string> {
  const overrides: Record<string, string> = {};
  for (const opt of doc.options) {
    if (opt.readOnly) {
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(values, opt.id)) {
      continue;
    }
    const current = values[opt.id];
    if (current !== opt.defaultValue) {
      overrides[opt.id] = current;
    }
  }
  return overrides;
}

export function applyOverrides(
  doc: ConfigDocument,
  overrides: Record<string, string>
): { values: Record<string, string>; appliedCount: number; skippedKeys: string[] } {
  const values = createInitialValues(doc);
  let appliedCount = 0;
  const skippedKeys: string[] = [];

  for (const [key, value] of Object.entries(overrides)) {
    if (Object.prototype.hasOwnProperty.call(doc.specsById, key)) {
      const spec = doc.specsById[key];
      if (!spec.readOnly) {
        values[key] = value;
        appliedCount += 1;
      }
    } else {
      skippedKeys.push(key);
    }
  }

  return { values, appliedCount, skippedKeys };
}

export function parseSavedProfilesJson(raw: string | null): SavedConfigProfile[] {
  if (raw === null || raw.trim().length === 0) {
    return [];
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (
    !isPlainObject(parsed) ||
    parsed.version !== STORAGE_SCHEMA_VERSION ||
    !Array.isArray(parsed.profiles)
  ) {
    return [];
  }

  const byId = new Map<string, SavedConfigProfile>();

  for (const entry of parsed.profiles) {
    if (!isPlainObject(entry)) {
      continue;
    }
    const id = typeof entry.id === 'string' ? entry.id.trim() : '';
    const name = typeof entry.name === 'string' ? normalizeProfileName(entry.name) : '';
    if (id.length === 0 || name.length === 0) {
      continue;
    }
    if (typeof entry.serverName !== 'string') {
      continue;
    }
    const updatedAt = typeof entry.updatedAt === 'string' ? entry.updatedAt.trim() : '';
    if (updatedAt.length === 0 || !Number.isFinite(Date.parse(updatedAt))) {
      continue;
    }

    const sandboxOverrides = sanitizeOverrides(entry.sandboxOverrides);
    const iniOverrides = sanitizeOverrides(entry.iniOverrides);
    if (sandboxOverrides === null || iniOverrides === null) {
      continue;
    }

    const profile: SavedConfigProfile = {
      id,
      name,
      serverName: normalizeServerName(entry.serverName),
      updatedAt,
      sandboxOverrides,
      iniOverrides,
      ...(typeof entry.customSandboxRaw === 'string' && entry.customSandboxRaw.length > 0
        ? { customSandboxRaw: entry.customSandboxRaw }
        : {}),
      ...(typeof entry.customIniRaw === 'string' && entry.customIniRaw.length > 0
        ? { customIniRaw: entry.customIniRaw }
        : {}),
    };

    const existing = byId.get(id);
    if (!existing || Date.parse(profile.updatedAt) > Date.parse(existing.updatedAt)) {
      byId.set(id, profile);
    }
  }

  return sortProfilesNewestFirst(Array.from(byId.values()));
}

export function serializeSavedProfilesJson(profiles: readonly SavedConfigProfile[]): string {
  return JSON.stringify({
    version: STORAGE_SCHEMA_VERSION,
    profiles,
  });
}

export function upsertProfile(
  profiles: readonly SavedConfigProfile[],
  input: UpsertProfileInput
): { profiles: SavedConfigProfile[]; saved: SavedConfigProfile; action: 'created' | 'updated' } {
  const name = normalizeProfileName(input.name);
  if (name.length === 0) {
    throw new Error('Config name cannot be empty.');
  }

  const existingById = input.id
    ? profiles.find((profile) => profile.id === input.id)
    : undefined;
  const existingByName = findProfileByName(profiles, name);

  if (existingById && existingByName && existingById.id !== existingByName.id) {
    throw new Error(`A saved config named "${existingByName.name}" already exists.`);
  }

  const existing = existingById ?? existingByName;
  const existingIds = new Set(profiles.map((profile) => profile.id));
  const id = existing ? existing.id : generateProfileId(existingIds);
  const updatedAt = input.nowIso ?? new Date().toISOString();

  const saved: SavedConfigProfile = {
    id,
    name,
    serverName: normalizeServerName(input.serverName),
    updatedAt,
    sandboxOverrides: cloneOverrides(input.sandboxOverrides),
    iniOverrides: cloneOverrides(input.iniOverrides),
    ...(typeof input.customSandboxRaw === 'string' && input.customSandboxRaw.length > 0
      ? { customSandboxRaw: input.customSandboxRaw }
      : {}),
    ...(typeof input.customIniRaw === 'string' && input.customIniRaw.length > 0
      ? { customIniRaw: input.customIniRaw }
      : {}),
  };

  const next = existing
    ? profiles.map((profile) => (profile.id === existing.id ? saved : profile))
    : [saved, ...profiles];

  return {
    profiles: sortProfilesNewestFirst(next, saved.id),
    saved,
    action: existing ? 'updated' : 'created',
  };
}

export function renameProfile(
  profiles: readonly SavedConfigProfile[],
  id: string,
  nextName: string,
  nowIso?: string
): RenameProfileResult {
  const normalized = normalizeProfileName(nextName);
  if (normalized.length === 0) {
    return { ok: false, error: 'Config name cannot be empty.' };
  }

  const target = profiles.find((profile) => profile.id === id);
  if (!target) {
    return { ok: false, error: 'Saved config not found.' };
  }

  const conflict = findProfileByName(profiles, normalized);
  if (conflict && conflict.id !== id) {
    return { ok: false, error: `A saved config named "${conflict.name}" already exists.` };
  }

  const renamed: SavedConfigProfile = {
    ...target,
    name: normalized,
    updatedAt: nowIso ?? new Date().toISOString(),
  };

  const next = profiles.map((profile) => (profile.id === id ? renamed : profile));
  return {
    ok: true,
    profiles: sortProfilesNewestFirst(next, renamed.id),
    renamed,
  };
}

export function deleteProfile(
  profiles: readonly SavedConfigProfile[],
  id: string
): SavedConfigProfile[] {
  return profiles.filter((profile) => profile.id !== id);
}

export function hasUnsavedChanges(
  profile: SavedConfigProfile,
  current: ConfigSnapshot
): boolean {
  if (profile.serverName !== normalizeServerName(current.serverName)) {
    return true;
  }
  if ((profile.customSandboxRaw ?? '') !== (current.customSandboxRaw ?? '')) {
    return true;
  }
  if ((profile.customIniRaw ?? '') !== (current.customIniRaw ?? '')) {
    return true;
  }
  if (!mapsEqual(profile.sandboxOverrides, current.sandboxOverrides)) {
    return true;
  }
  if (!mapsEqual(profile.iniOverrides, current.iniOverrides)) {
    return true;
  }
  return false;
}

function resolveBrowserStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadSavedProfiles(storage?: Pick<Storage, 'getItem'>): SavedConfigProfile[] {
  const target = storage ?? resolveBrowserStorage();
  if (!target) {
    return [];
  }
  try {
    return parseSavedProfilesJson(target.getItem(SAVED_CONFIGS_STORAGE_KEY));
  } catch {
    return [];
  }
}

export function saveSavedProfiles(
  profiles: readonly SavedConfigProfile[],
  storage?: Pick<Storage, 'setItem'>
): StorageWriteResult {
  const target = storage ?? resolveBrowserStorage();
  if (!target) {
    return { ok: false, error: 'Browser storage is unavailable in this context.' };
  }
  try {
    target.setItem(SAVED_CONFIGS_STORAGE_KEY, serializeSavedProfilesJson(profiles));
    return { ok: true };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED')
    ) {
      return {
        ok: false,
        error: 'Browser storage is full. Delete an older saved config and try again.',
      };
    }
    return {
      ok: false,
      error: 'Could not save to browser storage. Check your browser privacy settings.',
    };
  }
}
