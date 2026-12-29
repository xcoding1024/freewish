import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import {
  type AssetCategory,
  type AssetDTO,
  type AssetSetDTO,
  type AssetVersionDTO,
  type BatchUploadInitResponseDTO,
  type CatalogItemDTO,
  type CatalogKind,
  CC0_TEXT,
  type CliAuthPollResponseDTO,
  type CliAuthStartResponseDTO,
  getFileExtension,
  humanizeFileNameToTitle,
  inferAssetCategoryFromFileName,
  normalizeAiModel,
  type PaginatedResponse,
  type PresignedTargetDTO,
  sanitizeFileName,
  type UploadInitResponseDTO,
  type UserSummaryDTO,
  type WishDTO,
} from './shared.js';
import type { CliConfig } from './config.js';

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
  '.htm': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.ts': 'text/typescript',
  '.tsx': 'text/typescript',
};

function guessMime(filePath: string): string {
  return MIME_MAP[getFileExtension(filePath)] ?? 'application/octet-stream';
}

export interface LocalSetItemInput {
  filePath: string;
  category?: AssetCategory;
  title?: string;
  titleZh?: string;
  summary?: string;
  summaryZh?: string;
  previewPath?: string;
  audioPreviewPath?: string;
  tags?: string[];
  aiModel?: string;
  aiPrompt?: string;
  estimatedTokens?: number;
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
      const authHint =
        res.status === 401 ? ' (Run "freewish login" to sign in via browser, or set FREEWISH_TOKEN.)' : '';
      throw new Error(`HTTP ${res.status} on ${path}: ${errText || res.statusText}${authHint}`);
    }
    return (await res.json()) as T;
  }

  private async putTarget(target: PresignedTargetDTO, buf: Buffer, label: string): Promise<void> {
    const res = await fetch(target.uploadUrl, {
      method: 'PUT',
      headers: target.headers,
      body: new Uint8Array(buf),
    });
    if (!res.ok) throw new Error(`${label} PUT failed with HTTP ${res.status}`);
  }

  async whoami(): Promise<{ user: UserSummaryDTO | null }> {
    return this.request('/api/v1/auth/me', { headers: this.headers(true, false) });
  }

  async startCliAuth(deviceName?: string): Promise<CliAuthStartResponseDTO> {
    return this.request('/api/v1/auth/cli/start', {
      method: 'POST',
      headers: this.headers(false, true),
      body: JSON.stringify(deviceName ? { deviceName } : {}),
    });
  }

  async pollCliAuth(deviceCode: string): Promise<CliAuthPollResponseDTO> {
    return this.request('/api/v1/auth/cli/poll', {
      method: 'POST',
      headers: this.headers(false, true),
      body: JSON.stringify({ deviceCode }),
    });
  }

  async searchAssets(params: {
    q?: string;
    category?: AssetCategory;
    tag?: string;
    aiModel?: string;
    setId?: string;
    standalone?: boolean;
    sort?: 'popular' | 'latest' | 'votes';
    limit?: number;
  }): Promise<PaginatedResponse<AssetDTO>> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.tag) qs.set('tag', params.tag);
    if (params.aiModel) qs.set('aiModel', params.aiModel);
    if (params.setId) qs.set('setId', params.setId);
    if (params.standalone !== undefined) qs.set('standalone', params.standalone ? 'true' : 'false');
    if (params.sort) qs.set('sort', params.sort);
    if (params.limit) qs.set('limit', String(params.limit));
    return this.request(`/api/v1/assets?${qs.toString()}`);
  }

  async searchCatalog(params: {
    q?: string;
    category?: AssetCategory;
    tag?: string;
    aiModel?: string;
    kind?: CatalogKind;
    sort?: 'popular' | 'latest' | 'votes';
    limit?: number;
  }): Promise<PaginatedResponse<CatalogItemDTO>> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.tag) qs.set('tag', params.tag);
    if (params.aiModel) qs.set('aiModel', params.aiModel);
    if (params.kind) qs.set('kind', params.kind);
    if (params.sort) qs.set('sort', params.sort);
    if (params.limit) qs.set('limit', String(params.limit));
    return this.request(`/api/v1/catalog?${qs.toString()}`);
  }

  async listSets(params: {
    q?: string;
    category?: AssetCategory;
    tag?: string;
    aiModel?: string;
    author?: string;
    mine?: boolean;
    sort?: 'popular' | 'latest' | 'votes';
    limit?: number;
  }): Promise<PaginatedResponse<AssetSetDTO>> {
    const qs = new URLSearchParams();
    if (params.q) qs.set('q', params.q);
    if (params.category) qs.set('category', params.category);
    if (params.tag) qs.set('tag', params.tag);
    if (params.aiModel) qs.set('aiModel', params.aiModel);
    if (params.author) qs.set('author', params.author);
    if (params.mine) qs.set('mine', 'true');
    if (params.sort) qs.set('sort', params.sort);
    if (params.limit) qs.set('limit', String(params.limit));
    return this.request(`/api/v1/sets?${qs.toString()}`, {
      headers: this.headers(Boolean(params.mine), false),
    });
  }

  async getSet(slugOrId: string): Promise<AssetSetDTO> {
    const res = await this.request<{ set: AssetSetDTO }>(`/api/v1/sets/${encodeURIComponent(slugOrId)}`);
    return res.set;
  }

  async getAsset(slug: string): Promise<AssetDTO> {
    const res = await this.request<{ asset: AssetDTO }>(`/api/v1/assets/${encodeURIComponent(slug)}`, {
      headers: this.headers(true, false),
    });
    return res.asset;
  }

  async downloadAsset(
    slug: string,
    outputDir: string,
    includeLicense = true,
    options?: { versionId?: string; aiModel?: string }
  ): Promise<{
    asset: AssetDTO;
    version: AssetVersionDTO | null;
    outputPath: string;
    sha256: string;
    verified: boolean;
    licensePath?: string;
  }> {
    const asset = await this.getAsset(slug);
    const versions = asset.versions ?? [];

    let selectedVersion: AssetVersionDTO | null = null;
    if (options?.versionId?.trim()) {
      selectedVersion = versions.find((v) => v.id === options.versionId!.trim()) ?? null;
      if (!selectedVersion) {
        throw new Error(`Version "${options.versionId}" not found on asset "${asset.slug}".`);
      }
    } else if (options?.aiModel?.trim()) {
      const needle = options.aiModel.trim().toLowerCase();
      selectedVersion =
        versions.find((v) => v.aiModel.toLowerCase() === needle) ??
        versions.find((v) => v.aiModel.toLowerCase().includes(needle)) ??
        null;
      if (!selectedVersion) {
        throw new Error(
          `No version matching AI model "${options.aiModel}" on asset "${asset.slug}". Available: ${versions.map((v) => v.aiModel).join(', ') || asset.aiModel}`
        );
      }
    } else {
      selectedVersion = versions.find((v) => v.id === asset.bestVersionId) ?? versions[0] ?? null;
    }

    const expectedFileName = selectedVersion?.fileName ?? asset.fileName;
    const expectedSha256 = selectedVersion?.fileSha256 ?? asset.fileSha256;

    const targetDir = resolve(outputDir);
    mkdirSync(targetDir, { recursive: true });
    const safeFileName = basename(expectedFileName).replace(/[^a-zA-Z0-9._-]+/g, '-');
    const outputPath = join(targetDir, safeFileName);
    const expectedPrefix = targetDir.endsWith(sep) ? targetDir : `${targetDir}${sep}`;
    if (!outputPath.startsWith(expectedPrefix)) {
      throw new Error('Unsafe output filename rejected');
    }

    const versionQuery =
      selectedVersion && selectedVersion.id !== asset.bestVersionId
        ? `?version=${encodeURIComponent(selectedVersion.id)}`
        : options?.versionId && selectedVersion
          ? `?version=${encodeURIComponent(selectedVersion.id)}`
          : '';

    // Download via FreeWish redirect endpoint (counts download & forwards to HF direct link)
    const dlRes = await fetch(
      `${this.config.apiUrl}/api/v1/assets/${encodeURIComponent(slug)}/download${versionQuery}`
    );
    if (!dlRes.ok) {
      throw new Error(`Download failed with HTTP ${dlRes.status}`);
    }
    const bytes = Buffer.from(await dlRes.arrayBuffer());
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    if (sha256 !== expectedSha256) {
      throw new Error(`SHA-256 mismatch! expected=${expectedSha256} actual=${sha256}`);
    }

    writeFileSync(outputPath, bytes);
    let licensePath: string | undefined;
    if (includeLicense) {
      licensePath = join(targetDir, `${safeFileName}.CC0-1.0.txt`);
      writeFileSync(licensePath, CC0_TEXT, 'utf8');
    }
    return { asset, version: selectedVersion, outputPath, sha256, verified: true, licensePath };
  }

  async downloadSet(
    slugOrId: string,
    outputDir: string,
    includeLicense = true
  ): Promise<{
    set: AssetSetDTO;
    outputDir: string;
    files: Array<{ slug: string; outputPath: string; sha256: string; verified: boolean }>;
    licensePath?: string;
    metadataPath: string;
  }> {
    const set = await this.getSet(slugOrId);
    const items = set.items ?? [];
    if (items.length === 0) {
      throw new Error(`Set ${set.slug} contains no published items.`);
    }

    const targetDir = resolve(outputDir, sanitizeFileName(set.slug));
    mkdirSync(targetDir, { recursive: true });
    const expectedPrefix = targetDir.endsWith(sep) ? targetDir : `${targetDir}${sep}`;

    const usedNames = new Set<string>(['cc0-1.0.txt', 'set-metadata.json']);
    const downloadedFiles: Array<{ slug: string; outputPath: string; sha256: string; verified: boolean }> =
      [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i]!;
      const cleanBase = sanitizeFileName(basename(item.fileName));
      let fileName = cleanBase;
      let attempt = 2;
      while (usedNames.has(fileName.toLowerCase())) {
        fileName = `${String(i + 1).padStart(2, '0')}-${attempt === 2 ? cleanBase : `${attempt}-${cleanBase}`}`;
        attempt++;
      }
      usedNames.add(fileName.toLowerCase());

      const outputPath = join(targetDir, fileName);
      if (!outputPath.startsWith(expectedPrefix)) {
        throw new Error('Unsafe output filename rejected');
      }

      const dlRes = await fetch(
        `${this.config.apiUrl}/api/v1/assets/${encodeURIComponent(item.slug)}/download`
      );
      if (!dlRes.ok) {
        throw new Error(`Failed downloading set item ${item.slug} (HTTP ${dlRes.status})`);
      }
      const bytes = Buffer.from(await dlRes.arrayBuffer());
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      if (sha256 !== item.fileSha256) {
        throw new Error(`SHA-256 mismatch on ${item.slug}! expected=${item.fileSha256} actual=${sha256}`);
      }
      writeFileSync(outputPath, bytes);
      downloadedFiles.push({ slug: item.slug, outputPath, sha256, verified: true });
    }

    let licensePath: string | undefined;
    if (includeLicense) {
      licensePath = join(targetDir, 'CC0-1.0.txt');
      writeFileSync(licensePath, CC0_TEXT, 'utf8');
    }

    const metadataPath = join(targetDir, 'set-metadata.json');
    writeFileSync(
      metadataPath,
      `${JSON.stringify(
        {
          id: set.id,
          slug: set.slug,
          title: set.title,
          titleZh: set.titleZh,
          summary: set.summary,
          summaryZh: set.summaryZh,
          primaryCategory: set.category,
          categories: set.categories,
          license: set.license,
          itemCount: items.length,
          files: downloadedFiles,
        },
        null,
        2
      )}\n`,
      'utf8'
    );

    return { set, outputDir: targetDir, files: downloadedFiles, licensePath, metadataPath };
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
    setId?: string;
    previewPath?: string;
    audioPreviewPath?: string;
    tags?: string[];
    aiModel: string;
    aiPrompt?: string;
    estimatedTokens?: number;
    notes?: string;
    cc0Waiver: boolean;
  }): Promise<AssetDTO> {
    if (!input.cc0Waiver) {
      throw new Error('Explicit CC0 1.0 waiver (--cc0 / cc0_waiver: true) is mandatory.');
    }
    const aiModel = normalizeAiModel(input.aiModel ?? '');
    if (aiModel.length < 2) {
      throw new Error('AI model (--model / ai_model) is mandatory (at least 2 characters).');
    }

    const mainBuf = readFileSync(input.filePath);
    const mainName = basename(input.filePath);
    const mainMime = guessMime(input.filePath);

    const previewBuf = input.previewPath ? readFileSync(input.previewPath) : null;
    const audioBuf = input.audioPreviewPath ? readFileSync(input.audioPreviewPath) : null;

    // 1. Initialize presigned upload to private R2 tmp/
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

    // 2. Direct PUT to presigned R2 staging URL
    await this.putTarget(initRes.file, mainBuf, 'Main file');
    if (previewBuf && initRes.previewImage) {
      await this.putTarget(initRes.previewImage, previewBuf, 'Preview image');
    }
    if (audioBuf && initRes.previewAudio) {
      await this.putTarget(initRes.previewAudio, audioBuf, 'Audio preview');
    }

    // 3. Finalize & auto-publish to Hugging Face + cdn.freewish.org
    const created = await this.request<{ asset: AssetDTO }>('/api/v1/assets', {
      method: 'POST',
      headers: this.headers(true, true),
      body: JSON.stringify({
        uploadId: initRes.uploadId,
        wishId: input.wishId ?? null,
        setId: input.setId ?? null,
        title: input.title,
        titleZh: input.titleZh ?? null,
        summary: input.summary,
        summaryZh: input.summaryZh ?? null,
        tags: input.tags ?? [],
        cc0Waiver: true,
        aiModel,
        aiPrompt: input.aiPrompt ?? null,
        estimatedTokens: input.estimatedTokens ?? null,
        notes: input.notes ?? null,
      }),
    });
    return created.asset;
  }

  async submitAssetVersion(
    assetSlugOrId: string,
    input: {
      filePath: string;
      category?: AssetCategory;
      previewPath?: string;
      audioPreviewPath?: string;
      aiModel: string;
      aiPrompt?: string;
      estimatedTokens?: number;
      notes?: string;
      cc0Waiver: boolean;
    }
  ): Promise<{ version: AssetVersionDTO; asset: AssetDTO }> {
    if (!input.cc0Waiver) {
      throw new Error('Explicit CC0 1.0 waiver (--cc0 / cc0_waiver: true) is mandatory.');
    }
    const aiModel = normalizeAiModel(input.aiModel ?? '');
    if (aiModel.length < 2) {
      throw new Error('AI model (--model / ai_model) is mandatory (at least 2 characters).');
    }

    const targetAsset = input.category ? null : await this.getAsset(assetSlugOrId);
    const category = input.category ?? targetAsset!.category;

    const mainBuf = readFileSync(input.filePath);
    const mainName = basename(input.filePath);
    const mainMime = guessMime(input.filePath);

    const previewBuf = input.previewPath ? readFileSync(input.previewPath) : null;
    const audioBuf = input.audioPreviewPath ? readFileSync(input.audioPreviewPath) : null;

    const initRes = await this.request<UploadInitResponseDTO>('/api/v1/uploads/init', {
      method: 'POST',
      headers: this.headers(true, true),
      body: JSON.stringify({
        category,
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

    await this.putTarget(initRes.file, mainBuf, 'Version main file');
    if (previewBuf && initRes.previewImage) {
      await this.putTarget(initRes.previewImage, previewBuf, 'Version preview image');
    }
    if (audioBuf && initRes.previewAudio) {
      await this.putTarget(initRes.previewAudio, audioBuf, 'Version audio preview');
    }

    return this.request<{ version: AssetVersionDTO; asset: AssetDTO }>(
      `/api/v1/assets/${encodeURIComponent(assetSlugOrId)}/versions`,
      {
        method: 'POST',
        headers: this.headers(true, true),
        body: JSON.stringify({
          uploadId: initRes.uploadId,
          cc0Waiver: true,
          aiModel,
          aiPrompt: input.aiPrompt ?? null,
          estimatedTokens: input.estimatedTokens ?? null,
          notes: input.notes ?? null,
        }),
      }
    );
  }

  async voteAssetVersion(
    assetSlugOrId: string,
    versionId: string
  ): Promise<{
    assetId: string;
    versionId: string;
    hasVoted: boolean;
    voteCount: number;
    bestVersionId: string | null;
    versions: AssetVersionDTO[];
  }> {
    return this.request(
      `/api/v1/assets/${encodeURIComponent(assetSlugOrId)}/versions/${encodeURIComponent(versionId)}/vote`,
      {
        method: 'POST',
        headers: this.headers(true, false),
      }
    );
  }

  private async stageBatchItems(
    items: LocalSetItemInput[],
    fallbackCategory: AssetCategory,
    coverPath?: string
  ): Promise<{
    batchInit: BatchUploadInitResponseDTO;
    resolvedItems: Array<{
      uploadId: string;
      title: string;
      titleZh: string | null;
      summary: string | null;
      summaryZh: string | null;
      tags: string[] | undefined;
      aiModel: string | null;
      aiPrompt: string | null;
      estimatedTokens: number | null;
    }>;
  }> {
    const localPayloads = items.map((item) => {
      const mainBuf = readFileSync(item.filePath);
      const mainName = basename(item.filePath);
      const category = item.category ?? inferAssetCategoryFromFileName(mainName, fallbackCategory);
      const previewBuf = item.previewPath ? readFileSync(item.previewPath) : null;
      const audioBuf = item.audioPreviewPath ? readFileSync(item.audioPreviewPath) : null;
      return {
        input: item,
        category,
        mainBuf,
        mainName,
        mainMime: guessMime(item.filePath),
        previewBuf,
        audioBuf,
      };
    });

    const coverBuf = coverPath ? readFileSync(coverPath) : null;

    const batchInit = await this.request<BatchUploadInitResponseDTO>('/api/v1/uploads/init-batch', {
      method: 'POST',
      headers: this.headers(true, true),
      body: JSON.stringify({
        items: localPayloads.map((p) => ({
          category: p.category,
          file: { fileName: p.mainName, contentType: p.mainMime, size: p.mainBuf.byteLength },
          previewImage:
            p.previewBuf && p.input.previewPath
              ? {
                  fileName: basename(p.input.previewPath),
                  contentType: guessMime(p.input.previewPath),
                  size: p.previewBuf.byteLength,
                }
              : undefined,
          previewAudio:
            p.audioBuf && p.input.audioPreviewPath
              ? {
                  fileName: basename(p.input.audioPreviewPath),
                  contentType: guessMime(p.input.audioPreviewPath),
                  size: p.audioBuf.byteLength,
                }
              : undefined,
        })),
        coverImage:
          coverBuf && coverPath
            ? {
                fileName: basename(coverPath),
                contentType: guessMime(coverPath),
                size: coverBuf.byteLength,
              }
            : undefined,
      }),
    });

    if (coverBuf && batchInit.coverImage) {
      await this.putTarget(batchInit.coverImage.target, coverBuf, 'Set cover image');
    }

    const resolvedItems: Array<{
      uploadId: string;
      title: string;
      titleZh: string | null;
      summary: string | null;
      summaryZh: string | null;
      tags: string[] | undefined;
      aiModel: string | null;
      aiPrompt: string | null;
      estimatedTokens: number | null;
    }> = [];

    for (let i = 0; i < localPayloads.length; i++) {
      const p = localPayloads[i]!;
      const target = batchInit.items[i]!;
      await this.putTarget(target.file, p.mainBuf, `Item #${i + 1} (${p.mainName})`);
      if (p.previewBuf && target.previewImage) {
        await this.putTarget(target.previewImage, p.previewBuf, `Item #${i + 1} preview`);
      }
      if (p.audioBuf && target.previewAudio) {
        await this.putTarget(target.previewAudio, p.audioBuf, `Item #${i + 1} audio preview`);
      }
      resolvedItems.push({
        uploadId: target.uploadId,
        title: p.input.title?.trim() || humanizeFileNameToTitle(p.mainName),
        titleZh: p.input.titleZh ?? null,
        summary: p.input.summary?.trim() || null,
        summaryZh: p.input.summaryZh ?? null,
        tags: p.input.tags,
        aiModel: p.input.aiModel ?? null,
        aiPrompt: p.input.aiPrompt ?? null,
        estimatedTokens: p.input.estimatedTokens ?? null,
      });
    }

    return { batchInit, resolvedItems };
  }

  async createSet(input: {
    title: string;
    titleZh?: string;
    summary: string;
    summaryZh?: string;
    category: AssetCategory;
    wishId?: string;
    coverPath?: string;
    tags?: string[];
    aiModel: string;
    aiPrompt?: string;
    items: LocalSetItemInput[];
    cc0Waiver: boolean;
  }): Promise<AssetSetDTO> {
    if (!input.cc0Waiver) {
      throw new Error('Explicit CC0 1.0 waiver (--cc0 / cc0_waiver: true) is mandatory.');
    }
    const aiModel = normalizeAiModel(input.aiModel ?? '');
    if (aiModel.length < 2) {
      throw new Error('AI model (--model / ai_model) is mandatory (at least 2 characters).');
    }
    if (input.items.length === 0) {
      throw new Error('At least one file is required to create an asset set.');
    }

    const { batchInit, resolvedItems } = await this.stageBatchItems(
      input.items,
      input.category,
      input.coverPath
    );

    const created = await this.request<{ set: AssetSetDTO }>('/api/v1/sets', {
      method: 'POST',
      headers: this.headers(true, true),
      body: JSON.stringify({
        title: input.title,
        titleZh: input.titleZh ?? null,
        summary: input.summary,
        summaryZh: input.summaryZh ?? null,
        category: input.category,
        wishId: input.wishId ?? null,
        coverUploadId: batchInit.coverImage?.uploadId ?? null,
        tags: input.tags ?? [],
        cc0Waiver: true,
        aiModel,
        aiPrompt: input.aiPrompt ?? null,
        items: resolvedItems,
      }),
    });

    return created.set;
  }

  async appendItemsToSet(
    setSlugOrId: string,
    input: {
      fallbackCategory?: AssetCategory;
      tags?: string[];
      aiModel?: string;
      aiPrompt?: string;
      items: LocalSetItemInput[];
      cc0Waiver: boolean;
    }
  ): Promise<{ set: AssetSetDTO; addedItems: AssetDTO[] }> {
    if (!input.cc0Waiver) {
      throw new Error('Explicit CC0 1.0 waiver (--cc0 / cc0_waiver: true) is mandatory.');
    }
    if (input.items.length === 0) {
      throw new Error('At least one file is required to add to the set.');
    }
    const batchModel = input.aiModel ? normalizeAiModel(input.aiModel) : '';
    const allHaveModel =
      batchModel.length >= 2 || input.items.every((it) => normalizeAiModel(it.aiModel ?? '').length >= 2);
    if (!allHaveModel) {
      throw new Error('AI model (--model / ai_model) is mandatory for the batch or each item.');
    }

    const existing = await this.getSet(setSlugOrId);
    const fallbackCategory = input.fallbackCategory ?? existing.category;
    const { resolvedItems } = await this.stageBatchItems(input.items, fallbackCategory);

    return this.request<{ set: AssetSetDTO; addedItems: AssetDTO[] }>(
      `/api/v1/sets/${encodeURIComponent(setSlugOrId)}/items`,
      {
        method: 'POST',
        headers: this.headers(true, true),
        body: JSON.stringify({
          cc0Waiver: true,
          tags: input.tags,
          aiModel: batchModel || null,
          aiPrompt: input.aiPrompt ?? null,
          items: resolvedItems,
        }),
      }
    );
  }

  async convertAssetToSet(
    assetSlugOrId: string,
    input: {
      title?: string;
      titleZh?: string;
      summary?: string;
      summaryZh?: string;
      category?: AssetCategory;
      tags?: string[];
      cc0Waiver: boolean;
    }
  ): Promise<AssetSetDTO> {
    if (!input.cc0Waiver) {
      throw new Error('Explicit CC0 1.0 waiver (--cc0 / cc0_waiver: true) is mandatory.');
    }

    const res = await this.request<{ set: AssetSetDTO }>(
      `/api/v1/assets/${encodeURIComponent(assetSlugOrId)}/convert-to-set`,
      {
        method: 'POST',
        headers: this.headers(true, true),
        body: JSON.stringify({
          title: input.title,
          titleZh: input.titleZh,
          summary: input.summary,
          summaryZh: input.summaryZh,
          category: input.category,
          tags: input.tags,
          cc0Waiver: true,
        }),
      }
    );
    return res.set;
  }
}
