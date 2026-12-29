import { ASSET_CATEGORIES, CLI_VERSION } from './shared.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { FreeWishClient } from './client.js';
import { loadCliConfig } from './config.js';
import { isAutoSkillUpdateEnabled, syncFreeWishSkill } from './skillUpdater.js';
const AI_MODEL_VERSION_DESC = 'Exact AI model version/variant used (e.g., "GPT 6.3 Astra", "Claude Opus 4.5", "Gemini 2.5 Pro", "Tripo3D v2.5"); never pass a generic family or client name like "GPT", "Claude", or "AI".';
const mcpSetItemSchema = z.object({
    file_path: z.string().min(1),
    category: z.enum(ASSET_CATEGORIES).optional(),
    title: z.string().min(3).max(120).optional(),
    title_zh: z.string().max(120).optional(),
    summary: z.string().min(5).max(2000).optional(),
    summary_zh: z.string().max(2000).optional(),
    preview_path: z.string().optional(),
    audio_preview_path: z.string().optional(),
    tags: z.array(z.string()).optional(),
    ai_model: z.string().describe(AI_MODEL_VERSION_DESC).optional(),
    ai_prompt: z.string().optional(),
    estimated_tokens: z.number().int().min(0).optional(),
});
export async function startMcpServer(overrides, options) {
    const cfg = loadCliConfig(overrides);
    const shouldSyncSkill = options?.autoUpdateSkill ?? isAutoSkillUpdateEnabled();
    if (shouldSyncSkill) {
        void syncFreeWishSkill({ apiUrl: cfg.apiUrl, timeoutMs: 2500 }).catch(() => undefined);
    }
    const client = new FreeWishClient(cfg);
    const server = new McpServer({
        name: 'freewish',
        version: CLI_VERSION,
    });
    server.tool('search_assets', 'Search 100% CC0 public-domain assets on FreeWish (no login required), including filtering by AI model and sorting by top votes.', {
        query: z.string().optional(),
        category: z.enum(ASSET_CATEGORIES).optional(),
        tag: z.string().optional(),
        ai_model: z.string().optional(),
        set_id: z.string().optional(),
        standalone: z.boolean().optional(),
        sort: z.enum(['popular', 'latest', 'votes']).optional(),
        limit: z.number().int().min(1).max(60).optional(),
    }, async (args) => {
        const result = await client.searchAssets({
            q: args.query,
            category: args.category,
            tag: args.tag,
            aiModel: args.ai_model,
            setId: args.set_id,
            standalone: args.standalone,
            sort: args.sort,
            limit: args.limit,
        });
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    });
    server.tool('search_sets', 'Search multi-item CC0 public-domain asset sets on FreeWish (no login required unless mine=true).', {
        query: z.string().optional(),
        category: z.enum(ASSET_CATEGORIES).optional(),
        tag: z.string().optional(),
        ai_model: z.string().optional(),
        mine: z.boolean().optional(),
        sort: z.enum(['popular', 'latest', 'votes']).optional(),
        limit: z.number().int().min(1).max(60).optional(),
    }, async (args) => {
        const result = await client.listSets({
            q: args.query,
            category: args.category,
            tag: args.tag,
            aiModel: args.ai_model,
            mine: args.mine,
            sort: args.sort,
            limit: args.limit,
        });
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    });
    server.tool('get_asset', 'Get detailed metadata, CC0 declaration, AI model versions with vote counts, set membership, and direct download link for a FreeWish asset.', { slug: z.string().min(1) }, async ({ slug }) => {
        const asset = await client.getAsset(slug);
        return { content: [{ type: 'text', text: JSON.stringify(asset, null, 2) }] };
    });
    server.tool('get_set', 'Get detailed metadata, item manifest, and zero-login ZIP bundle download link for a FreeWish CC0 asset set.', { slug_or_id: z.string().min(1) }, async ({ slug_or_id }) => {
        const set = await client.getSet(slug_or_id);
        return { content: [{ type: 'text', text: JSON.stringify(set, null, 2) }] };
    });
    server.tool('download_asset', 'Download a CC0 asset (defaults to highest-voted Best Version, or pass version_id / ai_model) from FreeWish with SHA-256 verification (no login required).', {
        slug: z.string().min(1),
        output_dir: z.string().default('./freewish-downloads'),
        version_id: z.string().optional(),
        ai_model: z.string().optional(),
        include_license: z.boolean().default(true),
    }, async ({ slug, output_dir, version_id, ai_model, include_license }) => {
        const result = await client.downloadAsset(slug, output_dir, include_license, {
            versionId: version_id,
            aiModel: ai_model,
        });
        return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    });
    server.tool('download_set', 'Download all items of a CC0 asset set from FreeWish into a local directory with per-file SHA-256 verification (no login required).', {
        slug_or_id: z.string().min(1),
        output_dir: z.string().default('./freewish-downloads'),
        include_license: z.boolean().default(true),
    }, async ({ slug_or_id, output_dir, include_license }) => {
        const result = await client.downloadSet(slug_or_id, output_dir, include_license);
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
    server.tool('submit_asset', 'Upload a local file and publish it under CC0 1.0 (for category="demo", upload a standalone .html/.htm or a .zip containing index.html to host it playable online), optionally adding it into one of your existing sets via set_id (requires a FreeWish API token, exact model version in ai_model such as "GPT 6.3 Astra", and cc0_waiver=true).', {
        file_path: z.string().min(1),
        category: z.enum(ASSET_CATEGORIES),
        title: z.string().min(3).max(120),
        title_zh: z.string().max(120).optional(),
        summary: z.string().min(5).max(2000),
        summary_zh: z.string().max(2000).optional(),
        wish_id: z.string().optional(),
        set_id: z.string().optional(),
        preview_path: z.string().optional(),
        audio_preview_path: z.string().optional(),
        tags: z.array(z.string()).optional(),
        ai_model: z.string().trim().min(2).max(100).describe(AI_MODEL_VERSION_DESC),
        ai_prompt: z.string().optional(),
        estimated_tokens: z.number().int().min(0).optional(),
        notes: z.string().max(1000).optional(),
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
            setId: args.set_id,
            previewPath: args.preview_path,
            audioPreviewPath: args.audio_preview_path,
            tags: args.tags,
            aiModel: args.ai_model,
            aiPrompt: args.ai_prompt,
            estimatedTokens: args.estimated_tokens,
            notes: args.notes,
            cc0Waiver: args.cc0_waiver,
        });
        return { content: [{ type: 'text', text: JSON.stringify(asset, null, 2) }] };
    });
    server.tool('submit_asset_version', 'Submit an additional AI-model version for an existing published FreeWish asset so users can compare and vote for the best version (requires FreeWish API token, exact model version in ai_model such as "GPT 6.3 Astra", and cc0_waiver=true).', {
        asset_slug_or_id: z.string().min(1),
        file_path: z.string().min(1),
        ai_model: z.string().trim().min(2).max(100).describe(AI_MODEL_VERSION_DESC),
        preview_path: z.string().optional(),
        audio_preview_path: z.string().optional(),
        ai_prompt: z.string().optional(),
        estimated_tokens: z.number().int().min(0).optional(),
        notes: z.string().max(1000).optional(),
        cc0_waiver: z.literal(true),
    }, async (args) => {
        const res = await client.submitAssetVersion(args.asset_slug_or_id, {
            filePath: args.file_path,
            aiModel: args.ai_model,
            previewPath: args.preview_path,
            audioPreviewPath: args.audio_preview_path,
            aiPrompt: args.ai_prompt,
            estimatedTokens: args.estimated_tokens,
            notes: args.notes,
            cc0Waiver: args.cc0_waiver,
        });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
    });
    server.tool('vote_asset_version', 'Toggle upvote on a specific AI-model version of a FreeWish asset (multi-select voting supported; requires a FreeWish API token).', {
        asset_slug_or_id: z.string().min(1),
        version_id: z.string().min(1),
    }, async ({ asset_slug_or_id, version_id }) => {
        const res = await client.voteAssetVersion(asset_slug_or_id, version_id);
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
    });
    server.tool('create_set', 'Upload multiple local files at once (cross-category mixing supported) and publish them together as a CC0 1.0 asset set (requires a FreeWish API token, exact model version in ai_model such as "GPT 6.3 Astra", and cc0_waiver=true).', {
        title: z.string().min(3).max(120),
        title_zh: z.string().max(120).optional(),
        summary: z.string().min(5).max(2000),
        summary_zh: z.string().max(2000).optional(),
        category: z.enum(ASSET_CATEGORIES),
        wish_id: z.string().optional(),
        cover_path: z.string().optional(),
        tags: z.array(z.string()).optional(),
        ai_model: z.string().trim().min(2).max(100).describe(AI_MODEL_VERSION_DESC),
        ai_prompt: z.string().optional(),
        items: z.array(mcpSetItemSchema).min(1).max(50),
        cc0_waiver: z.literal(true),
    }, async (args) => {
        const set = await client.createSet({
            title: args.title,
            titleZh: args.title_zh,
            summary: args.summary,
            summaryZh: args.summary_zh,
            category: args.category,
            wishId: args.wish_id,
            coverPath: args.cover_path,
            tags: args.tags,
            aiModel: args.ai_model,
            aiPrompt: args.ai_prompt,
            items: args.items.map((it) => ({
                filePath: it.file_path,
                category: it.category,
                title: it.title,
                titleZh: it.title_zh,
                summary: it.summary,
                summaryZh: it.summary_zh,
                previewPath: it.preview_path,
                audioPreviewPath: it.audio_preview_path,
                tags: it.tags,
                aiModel: it.ai_model,
                aiPrompt: it.ai_prompt,
                estimatedTokens: it.estimated_tokens,
            })),
            cc0Waiver: args.cc0_waiver,
        });
        return { content: [{ type: 'text', text: JSON.stringify(set, null, 2) }] };
    });
    server.tool('add_items_to_set', 'Upload and append one or more local files into an existing CC0 asset set you authored (requires a FreeWish API token, exact model version in ai_model such as "GPT 6.3 Astra", and cc0_waiver=true).', {
        set_slug_or_id: z.string().min(1),
        tags: z.array(z.string()).optional(),
        ai_model: z.string().trim().min(2).max(100).describe(AI_MODEL_VERSION_DESC),
        ai_prompt: z.string().optional(),
        items: z.array(mcpSetItemSchema).min(1).max(50),
        cc0_waiver: z.literal(true),
    }, async (args) => {
        const res = await client.appendItemsToSet(args.set_slug_or_id, {
            tags: args.tags,
            aiModel: args.ai_model,
            aiPrompt: args.ai_prompt,
            items: args.items.map((it) => ({
                filePath: it.file_path,
                category: it.category,
                title: it.title,
                titleZh: it.title_zh,
                summary: it.summary,
                summaryZh: it.summary_zh,
                previewPath: it.preview_path,
                audioPreviewPath: it.audio_preview_path,
                tags: it.tags,
                aiModel: it.ai_model,
                aiPrompt: it.ai_prompt,
                estimatedTokens: it.estimated_tokens,
            })),
            cc0Waiver: args.cc0_waiver,
        });
        return { content: [{ type: 'text', text: JSON.stringify(res, null, 2) }] };
    });
    server.tool('convert_asset_to_set', 'Convert one of your existing standalone single CC0 assets (2d, audio, or 3d; demo assets cannot be converted into a set) into an asset set so more items can be added (requires a FreeWish API token and cc0_waiver=true).', {
        asset_slug_or_id: z.string().min(1),
        title: z.string().min(3).max(120).optional(),
        title_zh: z.string().max(120).optional(),
        summary: z.string().min(5).max(2000).optional(),
        summary_zh: z.string().max(2000).optional(),
        category: z.enum(ASSET_CATEGORIES).optional(),
        tags: z.array(z.string()).optional(),
        cc0_waiver: z.literal(true),
    }, async (args) => {
        const set = await client.convertAssetToSet(args.asset_slug_or_id, {
            title: args.title,
            titleZh: args.title_zh,
            summary: args.summary,
            summaryZh: args.summary_zh,
            category: args.category,
            tags: args.tags,
            cc0Waiver: args.cc0_waiver,
        });
        return { content: [{ type: 'text', text: JSON.stringify(set, null, 2) }] };
    });
    const transport = new StdioServerTransport();
    await server.connect(transport);
}
