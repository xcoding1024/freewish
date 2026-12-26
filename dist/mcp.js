import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { FreeWishClient } from './client.js';
import { loadCliConfig } from './config.js';
import { ASSET_CATEGORIES, CLI_VERSION } from './shared.js';
export async function startMcpServer(overrides) {
    const client = new FreeWishClient(loadCliConfig(overrides));
    const server = new McpServer({
        name: 'freewish',
        version: CLI_VERSION,
    });
    server.tool('search_assets', 'Search 100% CC0 public-domain assets on FreeWish (no login required).', {
        query: z.string().optional(),
        category: z.enum(ASSET_CATEGORIES).optional(),
        tag: z.string().optional(),
        sort: z.enum(['popular', 'latest']).optional(),
        limit: z.number().int().min(1).max(60).optional(),
    }, async (args) => {
        const result = await client.searchAssets({
            q: args.query,
            category: args.category,
            tag: args.tag,
            sort: args.sort,
            limit: args.limit,
        });
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    });
    server.tool('get_asset', 'Get detailed metadata, CC0 declaration, AI recipe, and direct download link for a FreeWish asset.', { slug: z.string().min(1) }, async ({ slug }) => {
        const asset = await client.getAsset(slug);
        return { content: [{ type: 'text', text: JSON.stringify(asset, null, 2) }] };
    });
    server.tool('download_asset', 'Download a CC0 asset from FreeWish directly to a local directory with SHA-256 verification (no login required).', {
        slug: z.string().min(1),
        output_dir: z.string().default('./freewish-downloads'),
        include_license: z.boolean().default(true),
    }, async ({ slug, output_dir, include_license }) => {
        const result = await client.downloadAsset(slug, output_dir, include_license);
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    });
    server.tool('list_wishes', 'Browse open-source asset wishes on the FreeWish Wishing Well.', {
        query: z.string().optional(),
        category: z.enum(ASSET_CATEGORIES).optional(),
        status: z.enum(['open', 'granted', 'archived', 'all']).optional(),
        sort: z.enum(['votes', 'latest']).optional(),
        limit: z.number().int().min(1).max(60).optional(),
    }, async (args) => {
        const result = await client.listWishes({
            q: args.query,
            category: args.category,
            status: args.status,
            sort: args.sort,
            limit: args.limit,
        });
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    });
    server.tool('get_wish', 'Inspect a specific wish, including contributors currently working on it and published CC0 solutions.', { slug_or_id: z.string().min(1) }, async ({ slug_or_id }) => {
        const wish = await client.getWish(slug_or_id);
        return { content: [{ type: 'text', text: JSON.stringify(wish, null, 2) }] };
    });
    server.tool('create_wish', 'Post a new CC0 asset wish (requires FreeWish API token).', {
        category: z.enum(ASSET_CATEGORIES),
        title: z.string().min(3).max(120),
        title_zh: z.string().max(120).optional(),
        description: z.string().min(10).max(4000),
        description_zh: z.string().max(4000).optional(),
        tags: z.array(z.string()).optional(),
    }, async (args) => {
        const wish = await client.createWish({
            category: args.category,
            title: args.title,
            titleZh: args.title_zh,
            description: args.description,
            descriptionZh: args.description_zh,
            tags: args.tags,
        });
        return { content: [{ type: 'text', text: JSON.stringify(wish, null, 2) }] };
    });
    server.tool('vote_wish', 'Toggle +1 vote on an existing FreeWish wish (requires FreeWish API token).', { wish_id: z.string().min(1) }, async ({ wish_id }) => {
        const res = await client.voteWish(wish_id);
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
    });
    server.tool('claim_wish', 'Mark a wish as in progress for 48 hours to let others know you are working on it (non-exclusive; requires a FreeWish API token).', { wish_id: z.string().min(1), note: z.string().max(240).optional() }, async ({ wish_id, note }) => {
        const res = await client.claimWish(wish_id, note);
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
    });
    server.tool('submit_asset', 'Upload a local file and publish it under CC0 1.0 (requires a FreeWish API token and cc0_waiver=true).', {
        file_path: z.string().min(1),
        category: z.enum(ASSET_CATEGORIES),
        title: z.string().min(3).max(120),
        title_zh: z.string().max(120).optional(),
        summary: z.string().min(5).max(2000),
        summary_zh: z.string().max(2000).optional(),
        wish_id: z.string().optional(),
        preview_path: z.string().optional(),
        audio_preview_path: z.string().optional(),
        tags: z.array(z.string()).optional(),
        ai_model: z.string().optional(),
        ai_prompt: z.string().optional(),
        estimated_tokens: z.number().int().min(0).optional(),
        cc0_waiver: z.literal(true),
    }, async (args) => {
        const asset = await client.submitAsset({
            filePath: args.file_path,
            category: args.category,
            title: args.title,
            titleZh: args.title_zh,
            summary: args.summary,
            summaryZh: args.summary_zh,
            wishId: args.wish_id,
            previewPath: args.preview_path,
            audioPreviewPath: args.audio_preview_path,
            tags: args.tags,
            aiModel: args.ai_model,
            aiPrompt: args.ai_prompt,
            estimatedTokens: args.estimated_tokens,
            cc0Waiver: args.cc0_waiver,
        });
        return { content: [{ type: 'text', text: JSON.stringify(asset, null, 2) }] };
    });
    const transport = new StdioServerTransport();
    await server.connect(transport);
}
