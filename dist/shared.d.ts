export declare const ASSET_CATEGORIES: readonly ["2d", "audio", "3d", "code"];
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];
export declare const WISH_STATUSES: readonly ["open", "granted", "archived", "hidden"];
export type WishStatus = (typeof WISH_STATUSES)[number];
export declare const ASSET_STATUSES: readonly ["published", "taken_down", "pending_review", "rejected"];
export type AssetStatus = (typeof ASSET_STATUSES)[number];
export declare const CC0_LICENSE_ID = "CC0-1.0";
export declare const CC0_LICENSE_URL = "https://creativecommons.org/publicdomain/zero/1.0/";
export declare const CC0_TEXT = "CC0 1.0 Universal (CC0 1.0) Public Domain Dedication\n\nThe person who associated a work with this deed has dedicated the work to the\npublic domain by waiving all of his or her rights to the work worldwide under\ncopyright law, including all related and neighboring rights, to the extent\nallowed by law.\n\nYou can copy, modify, distribute and perform the work, even for commercial\npurposes, all without asking permission.\n\nOfficial deed: https://creativecommons.org/publicdomain/zero/1.0/\nLegal code:    https://creativecommons.org/publicdomain/zero/1.0/legalcode\nDistributed via FreeWish (https://freewish.org)\n";
export declare const CLI_VERSION: string;
export declare function getFileExtension(fileName: string): string;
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
