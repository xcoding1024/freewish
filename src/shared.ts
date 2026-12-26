import { readFileSync } from 'node:fs';

export const ASSET_CATEGORIES = ['2d', 'audio', '3d', 'code'] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export const WISH_STATUSES = ['open', 'granted', 'archived', 'hidden'] as const;
export type WishStatus = (typeof WISH_STATUSES)[number];

export const ASSET_STATUSES = ['published', 'taken_down', 'pending_review', 'rejected'] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];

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

function readPackageVersion(): string {
  try {
    const raw = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
    const pkg = JSON.parse(raw) as { version?: unknown };
    return typeof pkg.version === 'string' && pkg.version.length > 0 ? pkg.version : '0.1.0';
  } catch {
    return '0.1.0';
  }
}

export const CLI_VERSION = readPackageVersion();

export function getFileExtension(fileName: string): string {
  const cleaned = fileName.trim().toLowerCase();
  const idx = cleaned.lastIndexOf('.');
  return idx >= 0 ? cleaned.slice(idx) : '';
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

export interface AssetDTO {
  id: string;
  slug: string;
  wishId: string | null;
  wishSlug: string | null;
  wishTitle: string | null;
  author: UserSummaryDTO;
  category: AssetCategory;
  title: string;
  titleZh: string | null;
  summary: string;
  summaryZh: string | null;
  tags: string[];
  license: 'CC0-1.0';
  cc0WaiverAcceptedAt: number;
  aiModel: string | null;
  aiPrompt: string | null;
  estimatedTokens: number | null;
  status: AssetStatus;
  hfRepo: string;
  hfPath: string;
  hfCommitSha: string | null;
  downloadUrl: string;
  previewUrl: string | null;
  audioPreviewUrl: string | null;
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

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
