import { createHash, randomBytes } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import {
  FREEWISH_SKILL_MD,
  FREEWISH_SKILL_NAME,
  FREEWISH_SKILL_RAW_FALLBACK_URL,
  FREEWISH_SKILL_VERSION,
  isValidFreeWishSkillMarkdown,
  type SkillPayloadDTO,
} from './shared.js';
import { getConfigDir, resolveHomeDir } from './config.js';

const PROJECT_SKILL_CANDIDATES = [
  join('.agents', 'skills', FREEWISH_SKILL_NAME, 'SKILL.md'),
  join('.claude', 'skills', FREEWISH_SKILL_NAME, 'SKILL.md'),
  join('.codex', 'skills', FREEWISH_SKILL_NAME, 'SKILL.md'),
  join('.cursor', 'skills', FREEWISH_SKILL_NAME, 'SKILL.md'),
  join('.gemini', 'skills', FREEWISH_SKILL_NAME, 'SKILL.md'),
  join('.github', 'skills', FREEWISH_SKILL_NAME, 'SKILL.md'),
] as const;

const GLOBAL_AGENT_SKILL_PARENTS = [
  join('.agents', 'skills'),
  join('.claude', 'skills'),
  join('.codex', 'skills'),
  join('.cursor', 'skills'),
  join('.gemini', 'antigravity', 'skills'),
  join('.gemini', 'skills'),
  join('.codeium', 'windsurf', 'skills'),
  join('.config', 'opencode', 'skills'),
  join('.cline', 'skills'),
  join('.roo', 'skills'),
] as const;

export interface SkillSyncState {
  etag?: string;
  sha256?: string;
  version?: string;
  source?: string;
  checkedAt: number;
  updatedAt?: number;
}

export interface SkillSyncResult {
  status: 'updated' | 'up_to_date' | 'offline' | 'skipped';
  source?: string;
  version?: string;
  sha256?: string;
  installedPaths: string[];
  updatedPaths: string[];
  unchangedPaths: string[];
  error?: string;
}

export interface SkillTargetStatus {
  path: string;
  exists: boolean;
  sha256: string | null;
  matchesCachedLatest: boolean | null;
}

export interface SkillStatusReport {
  autoUpdateEnabled: boolean;
  state: SkillSyncState | null;
  targets: SkillTargetStatus[];
}

export interface SkillSyncOptions {
  apiUrl: string;
  cwd?: string;
  homeDir?: string;
  timeoutMs?: number;
  explicitDir?: string;
  allowOfflineFallback?: boolean;
  forceFetch?: boolean;
}

function sha256Text(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function getSkillStatePath(configDir: string): string {
  return join(configDir, 'skill-state.json');
}

function getSkillCachePath(configDir: string): string {
  return join(configDir, 'skill-cache.md');
}

function loadSkillState(configDir: string): SkillSyncState | null {
  const statePath = getSkillStatePath(configDir);
  if (!existsSync(statePath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(statePath, 'utf8')) as Partial<SkillSyncState>;
    if (typeof parsed.checkedAt !== 'number') return null;
    return {
      etag: typeof parsed.etag === 'string' ? parsed.etag : undefined,
      sha256: typeof parsed.sha256 === 'string' ? parsed.sha256 : undefined,
      version: typeof parsed.version === 'string' ? parsed.version : undefined,
      source: typeof parsed.source === 'string' ? parsed.source : undefined,
      checkedAt: parsed.checkedAt,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : undefined,
    };
  } catch {
    return null;
  }
}

function loadValidatedCache(configDir: string, expectedSha256?: string): string | null {
  const cachePath = getSkillCachePath(configDir);
  if (!existsSync(cachePath)) return null;
  try {
    const content = readFileSync(cachePath, 'utf8');
    if (!isValidFreeWishSkillMarkdown(content)) return null;
    if (expectedSha256 && sha256Text(content) !== expectedSha256) return null;
    return content;
  } catch {
    return null;
  }
}

function writeFileAtomic(filePath: string, content: string): void {
  const dir = dirname(filePath);
  mkdirSync(dir, { recursive: true });
  const tmpName = `.${basename(filePath)}.${randomBytes(6).toString('hex')}.tmp`;
  const tmpPath = join(dir, tmpName);
  writeFileSync(tmpPath, content, 'utf8');
  renameSync(tmpPath, filePath);
}

function isDirectory(p: string): boolean {
  try {
    return existsSync(p) && statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function isFile(p: string): boolean {
  try {
    return existsSync(p) && statSync(p).isFile();
  } catch {
    return false;
  }
}

function normalizeCustomSkillTarget(rawPath: string, cwd: string): string {
  const resolved = resolve(cwd, rawPath.trim());
  if (basename(resolved).toLowerCase() === 'skill.md' || isFile(resolved)) {
    return resolved;
  }
  if (basename(resolved) === FREEWISH_SKILL_NAME) {
    return join(resolved, 'SKILL.md');
  }
  return join(resolved, FREEWISH_SKILL_NAME, 'SKILL.md');
}

function canonicalizeTargetPath(targetPath: string): string {
  const abs = resolve(targetPath);
  if (existsSync(abs)) {
    try {
      return realpathSync(abs);
    } catch {
      return abs;
    }
  }
  const skillDir = dirname(abs);
  if (existsSync(skillDir)) {
    try {
      return join(realpathSync(skillDir), basename(abs));
    } catch {
      return abs;
    }
  }
  const parentDir = dirname(skillDir);
  if (existsSync(parentDir)) {
    try {
      return join(realpathSync(parentDir), basename(skillDir), basename(abs));
    } catch {
      return abs;
    }
  }
  return abs;
}

function dedupeTargets(paths: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const p of paths) {
    const key = canonicalizeTargetPath(p);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(key);
    }
  }
  return unique;
}

function parseExtraPathsFromEnv(cwd: string): string[] {
  const raw = process.env.FREEWISH_SKILL_PATHS?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => normalizeCustomSkillTarget(entry, cwd));
}

export function discoverSkillTargets(options?: {
  homeDir?: string;
  cwd?: string;
  explicitDir?: string;
  createDefaultIfEmpty?: boolean;
}): string[] {
  const homeDir = options?.homeDir ?? resolveHomeDir();
  const cwd = options?.cwd ?? process.cwd();

  if (options?.explicitDir) {
    return dedupeTargets([normalizeCustomSkillTarget(options.explicitDir, cwd)]);
  }

  const extraTargets = parseExtraPathsFromEnv(cwd);
  const existingTargets: string[] = [...extraTargets];

  for (const rel of PROJECT_SKILL_CANDIDATES) {
    const candidate = join(cwd, rel);
    if (isFile(candidate)) {
      existingTargets.push(candidate);
    }
  }

  const existingGlobalParents: string[] = [];
  for (const relParent of GLOBAL_AGENT_SKILL_PARENTS) {
    const parentDir = join(homeDir, relParent);
    if (!isDirectory(parentDir)) continue;
    existingGlobalParents.push(parentDir);

    const skillDir = join(parentDir, FREEWISH_SKILL_NAME);
    const skillFile = join(skillDir, 'SKILL.md');
    if (isFile(skillFile) || isDirectory(skillDir)) {
      existingTargets.push(skillFile);
    }
  }

  if (existingTargets.length > 0) {
    return dedupeTargets(existingTargets);
  }

  if (existingGlobalParents.length > 0) {
    return dedupeTargets(
      existingGlobalParents.map((parent) => join(parent, FREEWISH_SKILL_NAME, 'SKILL.md'))
    );
  }

  if (options?.createDefaultIfEmpty) {
    return [join(homeDir, '.agents', 'skills', FREEWISH_SKILL_NAME, 'SKILL.md')];
  }

  return [];
}

function isLocalApiUrl(apiUrl: string): boolean {
  try {
    const parsed = new URL(apiUrl);
    return parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
  } catch {
    return false;
  }
}

function resolveFallbackUrl(apiUrl: string): string | null {
  if (process.env.FREEWISH_SKILL_FALLBACK_URL !== undefined) {
    const raw = process.env.FREEWISH_SKILL_FALLBACK_URL.trim();
    if (!raw || raw.toLowerCase() === 'none' || raw === '0') return null;
    return raw;
  }
  return isLocalApiUrl(apiUrl) ? null : FREEWISH_SKILL_RAW_FALLBACK_URL;
}

type RemoteFetchOutcome =
  | {
      kind: 'fetched';
      source: string;
      content: string;
      sha256: string;
      etag?: string;
      version?: string;
    }
  | {
      kind: 'not_modified';
      source: string;
      content: string;
      sha256: string;
      etag?: string;
      version?: string;
    }
  | {
      kind: 'failed';
      error: string;
    };

async function fetchJsonSkillEndpoint(
  url: string,
  state: SkillSyncState | null,
  cachedContent: string | null,
  timeoutMs: number,
  forceFetch: boolean
): Promise<RemoteFetchOutcome> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const canUseEtag =
    !forceFetch && Boolean(state?.etag && state.source === url && state.sha256 && cachedContent);
  if (canUseEtag && state?.etag) {
    headers['If-None-Match'] = state.etag;
  }

  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (res.status === 304 && canUseEtag && state?.sha256 && cachedContent) {
    return {
      kind: 'not_modified',
      source: url,
      content: cachedContent,
      sha256: state.sha256,
      etag: res.headers.get('etag') ?? state.etag,
      version: state.version,
    };
  }

  if (!res.ok) {
    return { kind: 'failed', error: `HTTP ${res.status} from ${url}` };
  }

  const payload = (await res.json()) as Partial<SkillPayloadDTO>;
  if (!isValidFreeWishSkillMarkdown(payload.content)) {
    return { kind: 'failed', error: `Invalid skill payload from ${url}` };
  }
  const computedSha = sha256Text(payload.content);
  if (typeof payload.sha256 === 'string' && payload.sha256.toLowerCase() !== computedSha) {
    return { kind: 'failed', error: `SHA-256 mismatch for skill payload from ${url}` };
  }

  return {
    kind: 'fetched',
    source: url,
    content: payload.content,
    sha256: computedSha,
    etag: res.headers.get('etag') ?? `"${computedSha}"`,
    version: typeof payload.version === 'string' ? payload.version : undefined,
  };
}

async function fetchRawSkillEndpoint(
  url: string,
  state: SkillSyncState | null,
  cachedContent: string | null,
  timeoutMs: number,
  forceFetch: boolean
): Promise<RemoteFetchOutcome> {
  const headers: Record<string, string> = { Accept: 'text/markdown, text/plain;q=0.9, */*;q=0.1' };
  const canUseEtag =
    !forceFetch && Boolean(state?.etag && state.source === url && state.sha256 && cachedContent);
  if (canUseEtag && state?.etag) {
    headers['If-None-Match'] = state.etag;
  }

  const res = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (res.status === 304 && canUseEtag && state?.sha256 && cachedContent) {
    return {
      kind: 'not_modified',
      source: url,
      content: cachedContent,
      sha256: state.sha256,
      etag: res.headers.get('etag') ?? state.etag,
      version: state.version,
    };
  }

  if (!res.ok) {
    return { kind: 'failed', error: `HTTP ${res.status} from ${url}` };
  }

  const content = await res.text();
  if (!isValidFreeWishSkillMarkdown(content)) {
    return { kind: 'failed', error: `Invalid raw skill markdown from ${url}` };
  }
  const computedSha = sha256Text(content);

  return {
    kind: 'fetched',
    source: url,
    content,
    sha256: computedSha,
    etag: res.headers.get('etag') ?? `"${computedSha}"`,
  };
}

async function fetchRemoteSkill(
  apiUrl: string,
  state: SkillSyncState | null,
  cachedContent: string | null,
  timeoutMs: number,
  forceFetch: boolean
): Promise<RemoteFetchOutcome> {
  const primaryUrl = `${apiUrl.replace(/\/+$/, '')}/api/v1/skill`;
  let primaryErr = '';
  try {
    const primary = await fetchJsonSkillEndpoint(primaryUrl, state, cachedContent, timeoutMs, forceFetch);
    if (primary.kind !== 'failed') return primary;
    primaryErr = primary.error;
  } catch (err) {
    primaryErr = err instanceof Error ? err.message : String(err);
  }

  const fallbackUrl = resolveFallbackUrl(apiUrl);
  if (!fallbackUrl) {
    return { kind: 'failed', error: primaryErr };
  }

  try {
    const fallback = await fetchRawSkillEndpoint(fallbackUrl, state, cachedContent, timeoutMs, forceFetch);
    if (fallback.kind !== 'failed') return fallback;
    return { kind: 'failed', error: `${primaryErr}; fallback: ${fallback.error}` };
  } catch (err) {
    const fbErr = err instanceof Error ? err.message : String(err);
    return { kind: 'failed', error: `${primaryErr}; fallback: ${fbErr}` };
  }
}

function applySkillContentToTargets(
  targets: string[],
  content: string,
  contentSha256: string
): { installedPaths: string[]; updatedPaths: string[]; unchangedPaths: string[] } {
  const installedPaths: string[] = [];
  const updatedPaths: string[] = [];
  const unchangedPaths: string[] = [];

  for (const targetPath of targets) {
    try {
      if (!existsSync(targetPath)) {
        writeFileAtomic(targetPath, content);
        installedPaths.push(targetPath);
        continue;
      }
      const current = readFileSync(targetPath, 'utf8');
      if (sha256Text(current) === contentSha256) {
        unchangedPaths.push(targetPath);
        continue;
      }
      writeFileAtomic(targetPath, content);
      updatedPaths.push(targetPath);
    } catch {
      // Never abort the whole sync if one target path is unwritable.
    }
  }

  return { installedPaths, updatedPaths, unchangedPaths };
}

export function isAutoSkillUpdateEnabled(flags?: Record<string, string | boolean>): boolean {
  if (flags?.['no-skill-update'] === true) return false;
  const envVal = process.env.FREEWISH_AUTO_UPDATE_SKILL?.trim().toLowerCase();
  if (envVal === '0' || envVal === 'false' || envVal === 'off' || envVal === 'no') {
    return false;
  }
  return true;
}

export async function syncFreeWishSkill(options: SkillSyncOptions): Promise<SkillSyncResult> {
  const homeDir = options.homeDir ?? resolveHomeDir();
  const cwd = options.cwd ?? process.cwd();
  const configDir = options.homeDir ? join(homeDir, '.config', 'freewish') : getConfigDir();
  const timeoutMs = options.timeoutMs ?? 1800;
  const forceFetch = options.forceFetch === true;

  const state = loadSkillState(configDir);
  const cachedContent = loadValidatedCache(configDir, state?.sha256);

  const targets = discoverSkillTargets({
    homeDir,
    cwd,
    explicitDir: options.explicitDir,
    createDefaultIfEmpty: Boolean(options.explicitDir || options.allowOfflineFallback),
  });

  const outcome = await fetchRemoteSkill(options.apiUrl, state, cachedContent, timeoutMs, forceFetch);

  if (outcome.kind === 'failed') {
    if (options.allowOfflineFallback) {
      const fallbackContent = cachedContent ?? FREEWISH_SKILL_MD;
      const fallbackSha = sha256Text(fallbackContent);
      const written = applySkillContentToTargets(targets, fallbackContent, fallbackSha);
      return {
        status:
          written.installedPaths.length > 0 || written.updatedPaths.length > 0 ? 'updated' : 'up_to_date',
        source: cachedContent ? 'local-cache' : 'bundled',
        version: cachedContent ? state?.version : FREEWISH_SKILL_VERSION,
        sha256: fallbackSha,
        ...written,
        error: outcome.error,
      };
    }

    return {
      status: 'offline',
      installedPaths: [],
      updatedPaths: [],
      unchangedPaths: [],
      error: outcome.error,
    };
  }

  const now = Date.now();
  try {
    if (outcome.kind === 'fetched') {
      writeFileAtomic(getSkillCachePath(configDir), outcome.content);
    }
    const nextState: SkillSyncState = {
      etag: outcome.etag,
      sha256: outcome.sha256,
      version: outcome.version ?? state?.version,
      source: outcome.source,
      checkedAt: now,
      updatedAt: outcome.kind === 'fetched' ? now : (state?.updatedAt ?? now),
    };
    writeFileAtomic(getSkillStatePath(configDir), JSON.stringify(nextState, null, 2));
  } catch {
    // Ignore cache/state write errors so read-only environments remain clean.
  }

  const written = applySkillContentToTargets(targets, outcome.content, outcome.sha256);
  const changed = written.installedPaths.length > 0 || written.updatedPaths.length > 0;

  return {
    status: changed ? 'updated' : 'up_to_date',
    source: outcome.source,
    version: outcome.version ?? state?.version,
    sha256: outcome.sha256,
    ...written,
  };
}

export function getFreeWishSkillStatus(options?: {
  homeDir?: string;
  cwd?: string;
  flags?: Record<string, string | boolean>;
}): SkillStatusReport {
  const homeDir = options?.homeDir ?? resolveHomeDir();
  const cwd = options?.cwd ?? process.cwd();
  const configDir = options?.homeDir ? join(homeDir, '.config', 'freewish') : getConfigDir();
  const state = loadSkillState(configDir);
  const targets = discoverSkillTargets({ homeDir, cwd });

  const targetStatuses: SkillTargetStatus[] = targets.map((p) => {
    if (!isFile(p)) {
      return { path: p, exists: false, sha256: null, matchesCachedLatest: state?.sha256 ? false : null };
    }
    try {
      const content = readFileSync(p, 'utf8');
      const hash = sha256Text(content);
      return {
        path: p,
        exists: true,
        sha256: hash,
        matchesCachedLatest: state?.sha256 ? hash === state.sha256 : null,
      };
    } catch {
      return { path: p, exists: false, sha256: null, matchesCachedLatest: null };
    }
  });

  return {
    autoUpdateEnabled: isAutoSkillUpdateEnabled(options?.flags),
    state,
    targets: targetStatuses,
  };
}

export function formatHomeShortPath(targetPath: string, homeDir = resolveHomeDir()): string {
  const normalizedHome = resolve(homeDir);
  const normalizedTarget = resolve(targetPath);
  if (normalizedTarget === normalizedHome) return '~';
  if (
    normalizedTarget.startsWith(`${normalizedHome}/`) ||
    normalizedTarget.startsWith(`${normalizedHome}\\`)
  ) {
    return `~${normalizedTarget.slice(normalizedHome.length)}`;
  }
  return normalizedTarget;
}
