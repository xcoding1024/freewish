import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import { CC0_TEXT, getFileExtension, } from './shared.js';
const MIME_MAP = {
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
function guessMime(filePath) {
    return MIME_MAP[getFileExtension(filePath)] ?? 'application/octet-stream';
}
export class FreeWishClient {
    config;
    constructor(config) {
        this.config = config;
    }
    headers(auth = false, json = true) {
        const h = {};
        if (json)
            h['Content-Type'] = 'application/json';
        if (auth && this.config.token)
            h.Authorization = `Bearer ${this.config.token}`;
        return h;
    }
    async request(path, init) {
        const res = await fetch(`${this.config.apiUrl}${path}`, init);
        if (!res.ok) {
            const errText = await res.text().catch(() => '');
            throw new Error(`HTTP ${res.status} on ${path}: ${errText || res.statusText}`);
        }
        return (await res.json());
    }
    async whoami() {
        return this.request('/api/v1/auth/me', { headers: this.headers(true, false) });
    }
    async searchAssets(params) {
        const qs = new URLSearchParams();
        if (params.q)
            qs.set('q', params.q);
        if (params.category)
            qs.set('category', params.category);
        if (params.tag)
            qs.set('tag', params.tag);
        if (params.sort)
            qs.set('sort', params.sort);
        if (params.limit)
            qs.set('limit', String(params.limit));
        return this.request(`/api/v1/assets?${qs.toString()}`);
    }
    async getAsset(slug) {
        const res = await this.request(`/api/v1/assets/${encodeURIComponent(slug)}`);
        return res.asset;
    }
    async downloadAsset(slug, outputDir, includeLicense = true) {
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
        let licensePath;
        if (includeLicense) {
            licensePath = join(targetDir, `${safeFileName}.CC0-1.0.txt`);
            writeFileSync(licensePath, CC0_TEXT, 'utf8');
        }
        return { asset, outputPath, sha256, verified: true, licensePath };
    }
    async listWishes(params) {
        const qs = new URLSearchParams();
        if (params.q)
            qs.set('q', params.q);
        if (params.category)
            qs.set('category', params.category);
        if (params.status)
            qs.set('status', params.status);
        if (params.sort)
            qs.set('sort', params.sort);
        if (params.limit)
            qs.set('limit', String(params.limit));
        return this.request(`/api/v1/wishes?${qs.toString()}`, { headers: this.headers(true, false) });
    }
    async getWish(slugOrId) {
        const res = await this.request(`/api/v1/wishes/${encodeURIComponent(slugOrId)}`, {
            headers: this.headers(true, false),
        });
        return res.wish;
    }
    async createWish(input) {
        const res = await this.request('/api/v1/wishes', {
            method: 'POST',
            headers: this.headers(true, true),
            body: JSON.stringify(input),
        });
        return res.wish;
    }
    async voteWish(wishId) {
        return this.request(`/api/v1/wishes/${encodeURIComponent(wishId)}/vote`, {
            method: 'POST',
            headers: this.headers(true, false),
        });
    }
    async claimWish(wishId, note) {
        return this.request(`/api/v1/wishes/${encodeURIComponent(wishId)}/claim`, {
            method: 'POST',
            headers: this.headers(true, true),
            body: JSON.stringify({ note }),
        });
    }
    async submitAsset(input) {
        if (!input.cc0Waiver) {
            throw new Error('Explicit CC0 1.0 waiver (--cc0 / cc0_waiver: true) is mandatory.');
        }
        const mainBuf = readFileSync(input.filePath);
        const mainName = basename(input.filePath);
        const mainMime = guessMime(input.filePath);
        const previewBuf = input.previewPath ? readFileSync(input.previewPath) : null;
        const audioBuf = input.audioPreviewPath ? readFileSync(input.audioPreviewPath) : null;
        // 1. Initialize presigned upload to private staging storage
        const initRes = await this.request('/api/v1/uploads/init', {
            method: 'POST',
            headers: this.headers(true, true),
            body: JSON.stringify({
                category: input.category,
                file: { fileName: mainName, contentType: mainMime, size: mainBuf.byteLength },
                previewImage: previewBuf && input.previewPath
                    ? {
                        fileName: basename(input.previewPath),
                        contentType: guessMime(input.previewPath),
                        size: previewBuf.byteLength,
                    }
                    : undefined,
                previewAudio: audioBuf && input.audioPreviewPath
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
        if (!putMain.ok)
            throw new Error(`Main file PUT failed with HTTP ${putMain.status}`);
        if (previewBuf && initRes.previewImage) {
            const putPreview = await fetch(initRes.previewImage.uploadUrl, {
                method: 'PUT',
                headers: initRes.previewImage.headers,
                body: new Uint8Array(previewBuf),
            });
            if (!putPreview.ok)
                throw new Error(`Preview image PUT failed with HTTP ${putPreview.status}`);
        }
        if (audioBuf && initRes.previewAudio) {
            const putAudio = await fetch(initRes.previewAudio.uploadUrl, {
                method: 'PUT',
                headers: initRes.previewAudio.headers,
                body: new Uint8Array(audioBuf),
            });
            if (!putAudio.ok)
                throw new Error(`Audio preview PUT failed with HTTP ${putAudio.status}`);
        }
        // 3. Finalize & publish under CC0 1.0
        const created = await this.request('/api/v1/assets', {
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
