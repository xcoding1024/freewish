import { readFileSync } from 'node:fs';
export const ASSET_CATEGORIES = ['2d', 'audio', '3d', 'code'];
export const WISH_STATUSES = ['open', 'granted', 'archived', 'hidden'];
export const ASSET_STATUSES = ['published', 'taken_down', 'pending_review', 'rejected'];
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
function readPackageVersion() {
    try {
        const raw = readFileSync(new URL('../package.json', import.meta.url), 'utf8');
        const pkg = JSON.parse(raw);
        return typeof pkg.version === 'string' && pkg.version.length > 0 ? pkg.version : '0.1.0';
    }
    catch {
        return '0.1.0';
    }
}
export const CLI_VERSION = readPackageVersion();
export function getFileExtension(fileName) {
    const cleaned = fileName.trim().toLowerCase();
    const idx = cleaned.lastIndexOf('.');
    return idx >= 0 ? cleaned.slice(idx) : '';
}
export function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0)
        return '0 B';
    if (bytes < 1024)
        return `${bytes} B`;
    if (bytes < 1024 * 1024)
        return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024)
        return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
export function normalizeTags(input) {
    const rawList = Array.isArray(input) ? input : typeof input === 'string' ? input.split(/[,，\n]/) : [];
    const seen = new Set();
    const out = [];
    for (const raw of rawList) {
        const tag = raw
            .trim()
            .toLowerCase()
            .replace(/^#+/, '')
            .replace(/[^a-z0-9\u4e00-\u9fa5_-]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 32);
        if (!tag || seen.has(tag))
            continue;
        seen.add(tag);
        out.push(tag);
        if (out.length >= 12)
            break;
    }
    return out;
}
