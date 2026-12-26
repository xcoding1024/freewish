import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import type { CliConfig } from './config.js';
import {
  type AssetCategory,
  type AssetDTO,
  CC0_TEXT,
  getFileExtension,
  type PaginatedResponse,
  type UploadInitResponseDTO,
  type UserSummaryDTO,
  type WishDTO,
} from './shared.js';

export type { AssetCategory, AssetDTO, PaginatedResponse, UploadInitResponseDTO, UserSummaryDTO, WishDTO };
export type { CliConfig };

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.zip': 'application/zip',
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.ts': 'text/typescript',
  '.tsx': 'text/typescript',
};

function guessMime(filePath: string): string {
  return MIME_MAP[getFileExtension(filePath)] ?? 'application/octet-stream';
}

export class FreeWishClient {
  constructor(private readonly config: CliConfig) {}

  private headers(auth = false, json = true): Record<string, string> {
    const h: Record<string, string> = {};
    if (json) h['Content-Type'] = 'application/json';
    if (auth && this.config.token) h.Authorization = `Bearer ${this.config.token}`;
    return h;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.config.apiUrl}${path}`, init);
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} on ${path}: ${errText || res.statusText}`);
    }
    return (await res.json()) as T;
  }

  async whoami(): Promise<{ user: UserSummaryDTO | null }> {
    return this.request('/api/v1/auth/me', { headers: this.headers(true, false) });
  }

  async searchAssets(params: {
    q?: string;
    category?: AssetCategory;
    tag?: string;
    sort?: 'popular' | 'latest';
    limit?: number;
  }): Promise<PaginatedResponse<AssetDTO>> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.tag) qs.set('tag', params.tag);
    if (params.sort) qs.set('sort', params.sort);
    if (params.limit) qs.set('limit', String(params.limit));
    return this.request(`/api/v1/assets?${qs.toString()}`);
  }

  async getAsset(slug: string): Promise<AssetDTO> {
    const res = await this.request<{ asset: AssetDTO }>(`/api/v1/assets/${encodeURIComponent(slug)}`);
    return res.asset;
  }

  async downloadAsset(
    slug: string,
    outputDir: string,
    includeLicense = true
  ): Promise<{
    asset: AssetDTO;
    outputPath: string;
    sha256: string;
    verified: boolean;
    licensePath?: string;
  }> {
    const asset = await this.getAsset(slug);
    const targetDir = resolve(outputDir);
    mkdirSync(targetDir, { recursive: true });
    const safeFileName = basename(asset.fileName).replace(/[^a-zA-Z0-9._-]+/g, '-');
    const outputPath = join(targetDir, safeFileName);
    const expectedPrefix = targetDir.endsWith(sep) ? targetDir : `${targetDir}${sep}`;
    if (!outputPath.startsWith(expectedPrefix)) {
      throw new Error('Unsafe output filename rejected');
    }

    // Download via FreeWish redirect endpoint (counts download & forwards to direct link)
    const dlRes = await fetch(`${this.config.apiUrl}/api/v1/assets/${encodeURIComponent(slug)}/download`);
    if (!dlRes.ok) {
      throw new Error(`Download failed with HTTP ${dlRes.status}`);
    }
    const bytes = Buffer.from(await dlRes.arrayBuffer());
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== asset.fileSha256) {
      throw new Error(`SHA-256 mismatch! expected=${asset.fileSha256} actual=${sha256}`);
    }

    writeFileSync(outputPath, bytes);
    let licensePath: string | undefined;
    if (includeLicense) {
      licensePath = join(targetDir, `${safeFileName}.CC0-1.0.txt`);
      writeFileSync(licensePath, CC0_TEXT, 'utf8');
    }
    return { asset, outputPath, sha256, verified: true, licensePath };
  }

  async listWishes(params: {
    q?: string;
    category?: AssetCategory;
    status?: 'open' | 'granted' | 'archived' | 'all';
    sort?: 'votes' | 'latest';
    limit?: number;
  }): Promise<PaginatedResponse<WishDTO>> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.status) qs.set('status', params.status);
    if (params.sort) qs.set('sort', params.sort);
    if (params.limit) qs.set('limit', String(params.limit));
    return this.request(`/api/v1/wishes?${qs.toString()}`, { headers: this.headers(true, false) });
  }

  async getWish(slugOrId: string): Promise<WishDTO> {
    const res = await this.request<{ wish: WishDTO }>(`/api/v1/wishes/${encodeURIComponent(slugOrId)}`, {
      headers: this.headers(true, false),
    });
    return res.wish;
  }

  async createWish(input: {
    category: AssetCategory;
    title: string;
    titleZh?: string;
    description: string;
    descriptionZh?: string;
    tags?: string[];
  }): Promise<WishDTO> {
    const res = await this.request<{ wish: WishDTO }>('/api/v1/wishes', {
      method: 'POST',
      headers: this.headers(true, true),
      body: JSON.stringify(input),
    });
    return res.wish;
  }

  async voteWish(wishId: string): Promise<{ wishId: string; hasVoted: boolean; voteCount: number }> {
    return this.request(`/api/v1/wishes/${encodeURIComponent(wishId)}/vote`, {
      method: 'POST',
      headers: this.headers(true, false),
    });
  }

  async claimWish(
    wishId: string,
    note?: string
  ): Promise<{ wishId: string; hasClaimed: boolean; activeClaimCount: number; expiresAt: number }> {
    return this.request(`/api/v1/wishes/${encodeURIComponent(wishId)}/claim`, {
      method: 'POST',
      headers: this.headers(true, true),
      body: JSON.stringify({ note }),
    });
  }

  async submitAsset(input: {
    filePath: string;
    category: AssetCategory;
    title: string;
    titleZh?: string;
    summary: string;
    summaryZh?: string;
    wishId?: string;
    previewPath?: string;
    audioPreviewPath?: string;
    tags?: string[];
    aiModel?: string;
    aiPrompt?: string;
    estimatedTokens?: number;
    cc0Waiver: boolean;
  }): Promise<AssetDTO> {
    if (!input.cc0Waiver) {
      throw new Error('Explicit CC0 1.0 waiver (--cc0 / cc0_waiver: true) is mandatory.');
    }

    const mainBuf = readFileSync(input.filePath);
    const mainName = basename(input.filePath);
    const mainMime = guessMime(input.filePath);

    const previewBuf = input.previewPath ? readFileSync(input.previewPath) : null;
    const audioBuf = input.audioPreviewPath ? readFileSync(input.audioPreviewPath) : null;

    // 1. Initialize presigned upload to private staging storage
    const initRes = await this.request<UploadInitResponseDTO>('/api/v1/uploads/init', {
      method: 'POST',
      headers: this.headers(true, true),
      body: JSON.stringify({
        category: input.category,
        file: { fileName: mainName, contentType: mainMime, size: mainBuf.byteLength },
        previewImage:
          previewBuf && input.previewPath
            ? {
                fileName: basename(input.previewPath),
                contentType: guessMime(input.previewPath),
                size: previewBuf.byteLength,
              }
            : undefined,
        previewAudio:
          audioBuf && input.audioPreviewPath
            ? {
                fileName: basename(input.audioPreviewPath),
                contentType: guessMime(input.audioPreviewPath),
                size: audioBuf.byteLength,
              }
            : undefined,
      }),
    });

    // 2. Direct PUT to presigned staging URL
    const putMain = await fetch(initRes.file.uploadUrl, {
      method: 'PUT',
      headers: initRes.file.headers,
      body: new Uint8Array(mainBuf),
    });
    if (!putMain.ok) throw new Error(`Main file PUT failed with HTTP ${putMain.status}`);

    if (previewBuf && initRes.previewImage) {
      const putPreview = await fetch(initRes.previewImage.uploadUrl, {
        method: 'PUT',
        headers: initRes.previewImage.headers,
        body: new Uint8Array(previewBuf),
      });
      if (!putPreview.ok) throw new Error(`Preview image PUT failed with HTTP ${putPreview.status}`);
    }

    if (audioBuf && initRes.previewAudio) {
      const putAudio = await fetch(initRes.previewAudio.uploadUrl, {
        method: 'PUT',
        headers: initRes.previewAudio.headers,
        body: new Uint8Array(audioBuf),
      });
      if (!putAudio.ok) throw new Error(`Audio preview PUT failed with HTTP ${putAudio.status}`);
    }

    // 3. Finalize & publish under CC0 1.0
    const created = await this.request<{ asset: AssetDTO }>('/api/v1/assets', {
      method: 'POST',
      headers: this.headers(true, true),
      body: JSON.stringify({
        uploadId: initRes.uploadId,
        wishId: input.wishId ?? null,
        title: input.title,
        titleZh: input.titleZh ?? null,
        summary: input.summary,
        summaryZh: input.summaryZh ?? null,
        tags: input.tags ?? [],
        cc0Waiver: true,
        aiModel: input.aiModel ?? null,
        aiPrompt: input.aiPrompt ?? null,
        estimatedTokens: input.estimatedTokens ?? null,
      }),
    });
    return created.asset;
  }
}
