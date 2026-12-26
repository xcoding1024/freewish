import type { CliConfig } from './config.js';
import { type AssetCategory, type AssetDTO, type PaginatedResponse, type UploadInitResponseDTO, type UserSummaryDTO, type WishDTO } from './shared.js';
export type { AssetCategory, AssetDTO, PaginatedResponse, UploadInitResponseDTO, UserSummaryDTO, WishDTO };
export type { CliConfig };
export declare class FreeWishClient {
    private readonly config;
    constructor(config: CliConfig);
    private headers;
    private request;
    whoami(): Promise<{
        user: UserSummaryDTO | null;
    }>;
    searchAssets(params: {
        q?: string;
        category?: AssetCategory;
        tag?: string;
        sort?: 'popular' | 'latest';
        limit?: number;
    }): Promise<PaginatedResponse<AssetDTO>>;
    getAsset(slug: string): Promise<AssetDTO>;
    downloadAsset(slug: string, outputDir: string, includeLicense?: boolean): Promise<{
        asset: AssetDTO;
        outputPath: string;
        sha256: string;
        verified: boolean;
        licensePath?: string;
    }>;
    listWishes(params: {
        q?: string;
        category?: AssetCategory;
        status?: 'open' | 'granted' | 'archived' | 'all';
        sort?: 'votes' | 'latest';
        limit?: number;
    }): Promise<PaginatedResponse<WishDTO>>;
    getWish(slugOrId: string): Promise<WishDTO>;
    createWish(input: {
        category: AssetCategory;
        title: string;
        titleZh?: string;
        description: string;
        descriptionZh?: string;
        tags?: string[];
    }): Promise<WishDTO>;
    voteWish(wishId: string): Promise<{
        wishId: string;
        hasVoted: boolean;
        voteCount: number;
    }>;
    claimWish(wishId: string, note?: string): Promise<{
        wishId: string;
        hasClaimed: boolean;
        activeClaimCount: number;
        expiresAt: number;
    }>;
    submitAsset(input: {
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
    }): Promise<AssetDTO>;
}
