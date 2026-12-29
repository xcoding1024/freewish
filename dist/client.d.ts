import { type AssetCategory, type AssetDTO, type AssetSetDTO, type AssetVersionDTO, type CatalogItemDTO, type CatalogKind, type CliAuthPollResponseDTO, type CliAuthStartResponseDTO, type PaginatedResponse, type UserSummaryDTO, type WishDTO } from './shared.js';
import type { CliConfig } from './config.js';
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
export declare class FreeWishClient {
    private readonly config;
    constructor(config: CliConfig);
    private headers;
    private request;
    private putTarget;
    whoami(): Promise<{
        user: UserSummaryDTO | null;
    }>;
    startCliAuth(deviceName?: string): Promise<CliAuthStartResponseDTO>;
    pollCliAuth(deviceCode: string): Promise<CliAuthPollResponseDTO>;
    searchAssets(params: {
        q?: string;
        category?: AssetCategory;
        tag?: string;
        aiModel?: string;
        setId?: string;
        standalone?: boolean;
        sort?: 'popular' | 'latest' | 'votes';
        limit?: number;
    }): Promise<PaginatedResponse<AssetDTO>>;
    searchCatalog(params: {
        q?: string;
        category?: AssetCategory;
        tag?: string;
        aiModel?: string;
        kind?: CatalogKind;
        sort?: 'popular' | 'latest' | 'votes';
        limit?: number;
    }): Promise<PaginatedResponse<CatalogItemDTO>>;
    listSets(params: {
        q?: string;
        category?: AssetCategory;
        tag?: string;
        aiModel?: string;
        author?: string;
        mine?: boolean;
        sort?: 'popular' | 'latest' | 'votes';
        limit?: number;
    }): Promise<PaginatedResponse<AssetSetDTO>>;
    getSet(slugOrId: string): Promise<AssetSetDTO>;
    getAsset(slug: string): Promise<AssetDTO>;
    downloadAsset(slug: string, outputDir: string, includeLicense?: boolean, options?: {
        versionId?: string;
        aiModel?: string;
    }): Promise<{
        asset: AssetDTO;
        version: AssetVersionDTO | null;
        outputPath: string;
        sha256: string;
        verified: boolean;
        licensePath?: string;
    }>;
    downloadSet(slugOrId: string, outputDir: string, includeLicense?: boolean): Promise<{
        set: AssetSetDTO;
        outputDir: string;
        files: Array<{
            slug: string;
            outputPath: string;
            sha256: string;
            verified: boolean;
        }>;
        licensePath?: string;
        metadataPath: string;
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
        setId?: string;
        previewPath?: string;
        audioPreviewPath?: string;
        tags?: string[];
        aiModel: string;
        aiPrompt?: string;
        estimatedTokens?: number;
        notes?: string;
        cc0Waiver: boolean;
    }): Promise<AssetDTO>;
    submitAssetVersion(assetSlugOrId: string, input: {
        filePath: string;
        category?: AssetCategory;
        previewPath?: string;
        audioPreviewPath?: string;
        aiModel: string;
        aiPrompt?: string;
        estimatedTokens?: number;
        notes?: string;
        cc0Waiver: boolean;
    }): Promise<{
        version: AssetVersionDTO;
        asset: AssetDTO;
    }>;
    voteAssetVersion(assetSlugOrId: string, versionId: string): Promise<{
        assetId: string;
        versionId: string;
        hasVoted: boolean;
        voteCount: number;
        bestVersionId: string | null;
        versions: AssetVersionDTO[];
    }>;
    private stageBatchItems;
    createSet(input: {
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
    }): Promise<AssetSetDTO>;
    appendItemsToSet(setSlugOrId: string, input: {
        fallbackCategory?: AssetCategory;
        tags?: string[];
        aiModel?: string;
        aiPrompt?: string;
        items: LocalSetItemInput[];
        cc0Waiver: boolean;
    }): Promise<{
        set: AssetSetDTO;
        addedItems: AssetDTO[];
    }>;
    convertAssetToSet(assetSlugOrId: string, input: {
        title?: string;
        titleZh?: string;
        summary?: string;
        summaryZh?: string;
        category?: AssetCategory;
        tags?: string[];
        cc0Waiver: boolean;
    }): Promise<AssetSetDTO>;
}
