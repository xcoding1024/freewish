import { readFileSync } from 'node:fs';

export const ASSET_CATEGORIES = ['2d', 'audio', '3d', 'demo'] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const WISH_STATUSES = ['open', 'granted', 'archived', 'hidden'] as const;
export type WishStatus = (typeof WISH_STATUSES)[number];

export const ASSET_STATUSES = ['published', 'taken_down', 'pending_review', 'rejected'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

export const CATALOG_KINDS = ['all', 'sets', 'singles'] as const;
export type CatalogKind = (typeof CATALOG_KINDS)[number];

export const CC0_LICENSE_ID = 'CC0-1.0';
export const CC0_LICENSE_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';

export const CC0_TEXT = `CC0 1.0 Universal (CC0 1.0) Public Domain Dedication

The person who associated a work with this deed has dedicated the work to the
public domain by waiving all of his or her rights to the work worldwide under
copyright law, including all related and neighboring rights, to the extent
allowed by law.

You can copy, modify, distribute and perform the work, even for commercial
purposes, all without asking permission.

Official deed: https://creativecommons.org/publicdomain/zero/1.0/
Legal code:    https://creativecommons.org/publicdomain/zero/1.0/legalcode
Distributed via FreeWish (https://freewish.org)
`;

export const CATEGORY_RULES: Record<AssetCategory, { allowedExtensions: readonly string[] }> = {
  '2d': { allowedExtensions: ['.png', '.webp', '.jpg', '.jpeg', '.gif', '.svg', '.zip'] },
  audio: { allowedExtensions: ['.wav', '.mp3', '.ogg', '.flac', '.zip'] },
  '3d': { allowedExtensions: ['.glb', '.gltf', '.zip'] },
  demo: { allowedExtensions: ['.html', '.htm', '.zip'] },
};

function readPackageVersion(): string {
  try {
    const raw = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    const pkg = JSON.parse(raw) as { version?: unknown };
    return typeof pkg.version === 'string' && pkg.version.length > 0 ? pkg.version : '0.2.0';
  } catch {
    return '0.2.0';
  }
}

export const CLI_VERSION = readPackageVersion();

export const FREEWISH_SKILL_NAME = 'freewish';
export const FREEWISH_SKILL_VERSION = '0.3.0';
export const FREEWISH_SKILL_RAW_FALLBACK_URL =
  'https://raw.githubusercontent.com/xcoding1024/freewish/main/skills/freewish/SKILL.md';
export const FREEWISH_SKILL_MIN_BYTES = 100;
export const FREEWISH_SKILL_MAX_BYTES = 256 * 1024;

export interface SkillPayloadDTO {
  name: string;
  version: string;
  sha256: string;
  content: string;
  rawUrl: string;
}

export function isValidFreeWishSkillMarkdown(content: unknown): content is string {
  if (typeof content !== 'string') return false;
  const byteLength = new TextEncoder().encode(content).byteLength;
  if (byteLength < FREEWISH_SKILL_MIN_BYTES || byteLength > FREEWISH_SKILL_MAX_BYTES) {
    return false;
  }
  const normalized = content.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) return false;
  const endIdx = normalized.indexOf('\n---\n', 4);
  if (endIdx < 0) return false;
  const frontmatter = normalized.slice(4, endIdx);
  return /^name:\s*freewish\s*$/m.test(frontmatter);
}

function readBundledSkillMarkdown(): string {
  try {
    return readFileSync(new URL('../skills/freewish/SKILL.md', import.meta.url), 'utf8');
  } catch {
    return `---\nname: freewish\ndescription: FreeWish CC0 CLI and MCP skill\n---\n\n# FreeWish Agent Skill\n`;
  }
}

export const FREEWISH_SKILL_MD = readBundledSkillMarkdown();

export function normalizeAiModel(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function getFileExtension(fileName: string): string {
  const cleaned = fileName.trim().toLowerCase();
  const idx = cleaned.lastIndexOf('.');
  return idx >= 0 ? cleaned.slice(idx) : '';
}

export function inferAssetCategoryFromFileName(
  fileName: string,
  fallback: AssetCategory = '2d'
): AssetCategory {
  const ext = getFileExtension(fileName);
  if (ext === '.glb' || ext === '.gltf') return '3d';
  if (ext === '.wav' || ext === '.mp3' || ext === '.ogg' || ext === '.flac') return 'audio';
  if (ext === '.htm' || ext === '.html') return 'demo';
  if (ext === '.png' || ext === '.webp' || ext === '.jpg' || ext === '.jpeg' || ext === '.gif') return '2d';
  if (ext && CATEGORY_RULES[fallback].allowedExtensions.includes(ext)) return fallback;
  for (const cat of ASSET_CATEGORIES) {
    if (CATEGORY_RULES[cat].allowedExtensions.includes(ext)) return cat;
  }
  return fallback;
}

export function humanizeFileNameToTitle(fileName: string): string {
  const base = fileName.replace(/\\/g, '/').split('/').pop() ?? fileName;
  const idx = base.lastIndexOf('.');
  const rawStem = (idx > 0 ? base.slice(0, idx) : base).trim();
  const words = rawStem
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean)
    .map((word) => (/^[a-z]/.test(word) ? `${word[0]!.toUpperCase()}${word.slice(1)}` : word));
  const title = words.join(' ').slice(0, 120).trim();
  if (title.length >= 3) return title;
  if (title.length > 0) return `Asset ${title}`;
  return 'Untitled Asset';
}

export function sanitizeFileName(rawName: string): string {
  const base = rawName.replace(/\\/g, '/').split('/').pop() ?? 'asset';
  const cleaned = base
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^\.+/, '')
    .replace(/-+/g, '-');
  return cleaned.length > 0 ? cleaned.slice(0, 120) : 'asset';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function normalizeTags(input: readonly string[] | string | undefined): string[] {
  const rawList = Array.isArray(input) ? input : typeof input === 'string' ? input.split(/[,，\n]/) : [];

  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of rawList) {
    const tag = raw
      .trim()
      .toLowerCase()
      .replace(/^#+/, '')
      .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= 12) break;
  }
  return out;
}

export interface UserSummaryDTO {
  id: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  bio: string | null;
  githubUrl: string | null;
  isAdmin?: boolean;
  createdAt: number;
}

export interface CodeManifestFile {
  path: string;
  size: number;
  snippet?: string;
  language?: string;
}

export interface AssetSetSummaryDTO {
  id: string;
  slug: string;
  category: AssetCategory;
  title: string;
  titleZh: string | null;
  itemCount: number;
}

export interface AssetVersionDTO {
  id: string;
  assetId: string;
  author: UserSummaryDTO;
  aiModel: string;
  aiPrompt: string | null;
  estimatedTokens: number | null;
  notes: string | null;
  status: AssetStatus;
  hfRepo: string;
  hfPath: string;
  hfCommitSha: string | null;
  downloadUrl: string;
  previewUrl: string | null;
  audioPreviewUrl: string | null;
  demoUrl: string | null;
  codeManifest: CodeManifestFile[];
  fileName: string;
  fileMime: string;
  fileSize: number;
  fileSha256: string;
  voteCount: number;
  downloadCount: number;
  reportCount: number;
  hasVoted: boolean;
  isBest: boolean;
  publishedAt: number;
  createdAt: number;
}

export interface AssetDTO {
  id: string;
  slug: string;
  wishId: string | null;
  wishSlug: string | null;
  wishTitle: string | null;
  setId?: string | null;
  setOrder?: number;
  set?: AssetSetSummaryDTO | null;
  author: UserSummaryDTO;
  category: AssetCategory;
  title: string;
  titleZh: string | null;
  summary: string;
  summaryZh: string | null;
  tags: string[];
  license: 'CC0-1.0';
  cc0WaiverAcceptedAt: number;
  aiModel: string;
  aiModels: string[];
  aiPrompt: string | null;
  estimatedTokens: number | null;
  bestVersionId: string | null;
  versionCount: number;
  bestVoteCount: number;
  versions?: AssetVersionDTO[];
  status: AssetStatus;
  hfRepo: string;
  hfPath: string;
  hfCommitSha: string | null;
  downloadUrl: string;
  previewUrl: string | null;
  audioPreviewUrl: string | null;
  demoUrl: string | null;
  codeManifest: CodeManifestFile[];
  fileName: string;
  fileMime: string;
  fileSize: number;
  fileSha256: string;
  downloadCount: number;
  reportCount: number;
  publishedAt: number;
  createdAt: number;
}

export interface AssetSetDTO {
  id: string;
  slug: string;
  wishId: string | null;
  wishSlug: string | null;
  wishTitle: string | null;
  author: UserSummaryDTO;
  category: AssetCategory;
  categories: AssetCategory[];
  title: string;
  titleZh: string | null;
  summary: string;
  summaryZh: string | null;
  tags: string[];
  license: 'CC0-1.0';
  cc0WaiverAcceptedAt: number;
  aiModel: string;
  aiModels: string[];
  status: AssetStatus;
  coverUrl: string | null;
  previewImages: string[];
  downloadUrl: string;
  itemCount: number;
  totalSize: number;
  downloadCount: number;
  reportCount: number;
  estimatedTokensTotal: number;
  items?: AssetDTO[];
  publishedAt: number;
  createdAt: number;
  updatedAt: number;
}

export type CatalogItemDTO =
  | {
      kind: 'set';
      set: AssetSetDTO;
    }
  | {
      kind: 'asset';
      asset: AssetDTO;
    };

export interface WishClaimDTO {
  id: string;
  user: UserSummaryDTO;
  note: string | null;
  expiresAt: number;
  createdAt: number;
}

export interface WishDTO {
  id: string;
  slug: string;
  author: UserSummaryDTO;
  category: AssetCategory;
  title: string;
  titleZh: string | null;
  description: string;
  descriptionZh: string | null;
  tags: string[];
  status: WishStatus;
  voteCount: number;
  fulfillmentCount: number;
  activeClaimCount: number;
  hasVoted?: boolean;
  hasClaimed?: boolean;
  claims?: WishClaimDTO[];
  assets?: AssetDTO[];
  sets?: AssetSetDTO[];
  createdAt: number;
  updatedAt: number;
}

export interface PresignedTargetDTO {
  key: string;
  uploadUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
}

export interface UploadInitResponseDTO {
  uploadId: string;
  expiresAt: number;
  mode: 'mock' | 'live';
  file: PresignedTargetDTO;
  previewImage: PresignedTargetDTO | null;
  previewAudio: PresignedTargetDTO | null;
}

export interface BatchUploadInitResponseDTO {
  expiresAt: number;
  mode: 'mock' | 'live';
  coverImage: {
    uploadId: string;
    target: PresignedTargetDTO;
  } | null;
  items: UploadInitResponseDTO[];
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface CliAuthStartResponseDTO {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete: string;
  expiresIn: number;
  interval: number;
}

export type CliAuthCodeStatus = 'pending' | 'approved' | 'denied' | 'expired' | 'consumed';

export interface CliAuthInfoResponseDTO {
  userCode: string;
  deviceName: string;
  status: CliAuthCodeStatus;
  expiresAt: number;
}

export type CliAuthPollResponseDTO =
  | {
      status: 'authorization_pending';
      interval: number;
    }
  | {
      status: 'slow_down';
      interval: number;
    }
  | {
      status: 'access_denied';
    }
  | {
      status: 'expired_token';
    }
  | {
      status: 'approved';
      token: string;
      tokenId: string;
      tokenPrefix: string;
      user: UserSummaryDTO;
    };
