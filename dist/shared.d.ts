export declare const ASSET_CATEGORIES: readonly ["2d", "audio", "3d", "demo"];
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];
export declare const WISH_STATUSES: readonly ["open", "granted", "archived", "hidden"];
export type WishStatus = (typeof WISH_STATUSES)[number];
export declare const ASSET_STATUSES: readonly ["published", "taken_down", "pending_review", "rejected"];
export type AssetStatus = (typeof ASSET_STATUSES)[number];
export declare const CATALOG_KINDS: readonly ["all", "sets", "singles"];
export type CatalogKind = (typeof CATALOG_KINDS)[number];
export declare const CC0_LICENSE_ID = "CC0-1.0";
export declare const CC0_LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/";
export declare const CC0_TEXT = "CC0 1.0 Universal (CC0 1.0) Public Domain Dedication\n\nThe person who associated a work with this deed has dedicated the work to the\npublic domain by waiving all of his or her rights to the work worldwide under\ncopyright law, including all related and neighboring rights, to the extent\nallowed by law.\n\nYou can copy, modify, distribute and perform the work, even for commercial\npurposes, all without asking permission.\n\nOfficial deed: https://creativecommons.org/publicdomain/zero/1.0/\nLegal code:    https://creativecommons.org/publicdomain/zero/1.0/legalcode\nDistributed via FreeWish (https://freewish.org)\n";
export declare const CATEGORY_RULES: Record<AssetCategory, {
    allowedExtensions: readonly string[];
}>;
export declare const CLI_VERSION: string;
export declare const FREEWISH_SKILL_NAME = "freewish";
export declare const FREEWISH_SKILL_VERSION = "0.3.0";
export declare const FREEWISH_SKILL_RAW_FALLBACK_URL = "https://raw.githubusercontent.com/xcoding1024/freewish/main/skills/freewish/SKILL.md";
export declare const FREEWISH_SKILL_MIN_BYTES = 100;
export declare const FREEWISH_SKILL_MAX_BYTES: number;
export interface SkillPayloadDTO {
    name: string;
    version: string;
    sha256: string;
    content: string;
    rawUrl: string;
}
export declare function isValidFreeWishSkillMarkdown(content: unknown): content is string;
export declare const FREEWISH_SKILL_MD: string;
export declare function normalizeAiModel(raw: string): string;
export declare function getFileExtension(fileName: string): string;
export declare function inferAssetCategoryFromFileName(fileName: string, fallback?: AssetCategory): AssetCategory;
export declare function humanizeFileNameToTitle(fileName: string): string;
export declare function sanitizeFileName(rawName: string): string;
export declare function formatBytes(bytes: number): string;
export declare function normalizeTags(input: readonly string[] | string | undefined): string[];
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
export type CatalogItemDTO = {
    kind: 'set';
    set: AssetSetDTO;
} | {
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
export type CliAuthPollResponseDTO = {
    status: 'authorization_pending';
    interval: number;
} | {
    status: 'slow_down';
    interval: number;
} | {
    status: 'access_denied';
} | {
    status: 'expired_token';
} | {
    status: 'approved';
    token: string;
    tokenId: string;
    tokenPrefix: string;
    user: UserSummaryDTO;
};
