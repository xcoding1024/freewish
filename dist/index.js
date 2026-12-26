#!/usr/bin/env node
import { FreeWishClient } from './client.js';
import { clearCliConfig, loadCliConfig, saveCliConfig } from './config.js';
import { startMcpServer } from './mcp.js';
import { CLI_VERSION, formatBytes, normalizeTags } from './shared.js';
function parseArgv(argv) {
    const positionals = [];
    const flags = {};
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--') {
            positionals.push(...argv.slice(i + 1));
            break;
        }
        if (arg === '-o') {
            flags.out = argv[++i] ?? '';
            continue;
        }
        if (arg === '-h') {
            flags.help = true;
            continue;
        }
        if (arg.startsWith('--')) {
            const eq = arg.indexOf('=');
            if (eq > 0) {
                flags[arg.slice(2, eq)] = arg.slice(eq + 1);
            }
            else {
                const key = arg.slice(2);
                const next = argv[i + 1];
                if (next !== undefined && !next.startsWith('-')) {
                    flags[key] = next;
                    i++;
                }
                else {
                    flags[key] = true;
                }
            }
            continue;
        }
        positionals.push(arg);
    }
    return { positionals, flags };
}
function strFlag(flags, key) {
    const v = flags[key];
    return typeof v === 'string' && v.length > 0 ? v : undefined;
}
const HELP_TEXT = `freewish - CLI & MCP server for FreeWish (100% CC0 AI Wishing Well)

Usage:
  freewish <command> [options]

Public commands (zero login):
  search [query] [--category 2d|audio|3d|code] [--tag t] [--sort popular|latest] [--limit n] [--json]
  info <slug> [--json]
  download <slug> [-o dir] [--no-license] [--json]
  wishes [--status open|granted|all] [--category c] [--sort votes|latest] [--limit n] [--json]
  wish show <slug> [--json]

Contributor commands (requires API token):
  login --token <fw_...> [--api <url>]
  logout
  whoami [--json]
  wish create --title "..." --category <cat> --description "..." [--title-zh "..."] [--description-zh "..."] [--tags a,b] [--json]
  wish vote <wish-id> [--json]
  claim <wish-id> [--note "..."] [--json]
  submit --file <path> --title "..." --category <cat> --cc0 [--summary "..."] [--title-zh "..."]
         [--summary-zh "..."] [--wish <id>] [--preview <path>] [--audio-preview <path>]
         [--model "..."] [--prompt "..."] [--tokens <n>] [--tags a,b] [--json]

Agent integration:
  mcp [--api <url>] [--token <fw_...>]   Start local stdio MCP server

Global flags:
  --api <url>       Override API base URL (default: https://api.freewish.org)
  --token <fw_...>  Override API token (or set FREEWISH_TOKEN)
  --json            Emit machine-readable JSON output
  --version         Print version
  --help, -h        Show this help text
`;
function output(data, asJson, human) {
    if (asJson) {
        process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    }
    else {
        process.stdout.write(`${human}\n`);
    }
}
async function main() {
    const { positionals, flags } = parseArgv(process.argv.slice(2));
    const asJson = flags.json === true;
    const cmd = positionals[0];
    if (flags.version === true) {
        process.stdout.write(`${CLI_VERSION}\n`);
        return;
    }
    if (!cmd || cmd === 'help' || flags.help === true) {
        process.stdout.write(HELP_TEXT);
        return;
    }
    const overrides = {
        apiUrl: strFlag(flags, 'api'),
        token: strFlag(flags, 'token'),
    };
    if (cmd === 'mcp') {
        await startMcpServer(overrides);
        return;
    }
    if (cmd === 'login') {
        const token = strFlag(flags, 'token');
        if (!token)
            throw new Error('Missing --token <fw_...>');
        const cfg = loadCliConfig(overrides);
        const savedPath = saveCliConfig({ apiUrl: cfg.apiUrl, token });
        output({ ok: true, apiUrl: cfg.apiUrl, credentialsPath: savedPath }, asJson, `Saved credentials to ${savedPath}`);
        return;
    }
    if (cmd === 'logout') {
        clearCliConfig();
        output({ ok: true }, asJson, 'Cleared saved FreeWish credentials.');
        return;
    }
    const client = new FreeWishClient(loadCliConfig(overrides));
    if (cmd === 'whoami') {
        const res = await client.whoami();
        const human = res.user ? `${res.user.displayName} (@${res.user.handle})` : 'Not authenticated';
        output(res, asJson, human);
        return;
    }
    if (cmd === 'search') {
        const q = positionals.slice(1).join(' ').trim() || undefined;
        const category = strFlag(flags, 'category');
        const res = await client.searchAssets({
            q,
            category,
            tag: strFlag(flags, 'tag'),
            sort: strFlag(flags, 'sort') ?? 'latest',
            limit: strFlag(flags, 'limit') ? Number(strFlag(flags, 'limit')) : 20,
        });
        const lines = res.items.map((a) => `[${a.category}] ${a.slug} - ${a.title} (${formatBytes(a.fileSize)}, ${a.downloadCount} dl)`);
        output(res, asJson, lines.length > 0 ? lines.join('\n') : 'No matching CC0 assets found.');
        return;
    }
    if (cmd === 'info') {
        const slug = positionals[1];
        if (!slug)
            throw new Error('Usage: freewish info <slug>');
        const asset = await client.getAsset(slug);
        const human = [
            `${asset.title} (${asset.slug})`,
            `Category: ${asset.category} | License: ${asset.license} | Size: ${formatBytes(asset.fileSize)}`,
            `SHA-256:  ${asset.fileSha256}`,
            `Download: ${asset.downloadUrl}`,
            asset.aiModel ? `AI Model: ${asset.aiModel}` : '',
        ]
            .filter(Boolean)
            .join('\n');
        output(asset, asJson, human);
        return;
    }
    if (cmd === 'download') {
        const slug = positionals[1];
        if (!slug)
            throw new Error('Usage: freewish download <slug> [-o dir]');
        const outDir = strFlag(flags, 'out') ?? strFlag(flags, 'output') ?? '.';
        const includeLicense = flags['no-license'] !== true;
        const res = await client.downloadAsset(slug, outDir, includeLicense);
        output(res, asJson, `Downloaded ${res.outputPath} (SHA-256 verified: ${res.sha256.slice(0, 16)}...)`);
        return;
    }
    if (cmd === 'wishes') {
        const res = await client.listWishes({
            q: strFlag(flags, 'q'),
            category: strFlag(flags, 'category'),
            status: strFlag(flags, 'status') ?? 'all',
            sort: strFlag(flags, 'sort') ?? 'votes',
            limit: strFlag(flags, 'limit') ? Number(strFlag(flags, 'limit')) : 20,
        });
        const lines = res.items.map((w) => `[${w.status}/${w.category}] ${w.id} (+${w.voteCount}) ${w.title} (${w.fulfillmentCount} solutions)`);
        output(res, asJson, lines.length > 0 ? lines.join('\n') : 'No wishes found.');
        return;
    }
    if (cmd === 'wish') {
        const sub = positionals[1];
        if (sub === 'show') {
            const id = positionals[2];
            if (!id)
                throw new Error('Usage: freewish wish show <slug-or-id>');
            const wish = await client.getWish(id);
            output(wish, asJson, `${wish.title} (${wish.id})\nStatus: ${wish.status} | Votes: ${wish.voteCount} | Solutions: ${wish.fulfillmentCount}\n${wish.description}`);
            return;
        }
        if (sub === 'create') {
            const title = strFlag(flags, 'title');
            const category = strFlag(flags, 'category');
            const description = strFlag(flags, 'description');
            if (!title || !category || !description) {
                throw new Error('Usage: freewish wish create --title "..." --category <cat> --description "..."');
            }
            const wish = await client.createWish({
                title,
                titleZh: strFlag(flags, 'title-zh'),
                category,
                description,
                descriptionZh: strFlag(flags, 'description-zh'),
                tags: normalizeTags(strFlag(flags, 'tags')),
            });
            output(wish, asJson, `Created wish ${wish.id} (${wish.slug})`);
            return;
        }
        if (sub === 'vote') {
            const id = positionals[2];
            if (!id)
                throw new Error('Usage: freewish wish vote <wish-id>');
            const res = await client.voteWish(id);
            output(res, asJson, `Wish ${res.wishId}: ${res.hasVoted ? 'voted' : 'unvoted'} (${res.voteCount} total)`);
            return;
        }
        throw new Error('Unknown wish subcommand. Use show, create, or vote.');
    }
    if (cmd === 'claim') {
        const id = positionals[1];
        if (!id)
            throw new Error('Usage: freewish claim <wish-id> [--note "..."]');
        const res = await client.claimWish(id, strFlag(flags, 'note'));
        output(res, asJson, `Marked ${res.wishId} as in progress for 48h (${res.activeClaimCount} working).`);
        return;
    }
    if (cmd === 'submit') {
        const filePath = strFlag(flags, 'file');
        const title = strFlag(flags, 'title');
        const category = strFlag(flags, 'category');
        if (!filePath || !title || !category) {
            throw new Error('Usage: freewish submit --file <path> --title "..." --category <cat> --cc0');
        }
        const cc0 = flags.cc0 === true;
        const summary = strFlag(flags, 'summary') ?? `${title}, published under CC0 1.0 via the freewish CLI.`;
        const asset = await client.submitAsset({
            filePath,
            title,
            titleZh: strFlag(flags, 'title-zh'),
            summary,
            summaryZh: strFlag(flags, 'summary-zh'),
            category,
            wishId: strFlag(flags, 'wish'),
            previewPath: strFlag(flags, 'preview'),
            audioPreviewPath: strFlag(flags, 'audio-preview'),
            tags: normalizeTags(strFlag(flags, 'tags')),
            aiModel: strFlag(flags, 'model'),
            aiPrompt: strFlag(flags, 'prompt'),
            estimatedTokens: strFlag(flags, 'tokens') ? Number(strFlag(flags, 'tokens')) : undefined,
            cc0Waiver: cc0,
        });
        output(asset, asJson, `Published ${asset.slug} (CC0-1.0)\nDownload: ${asset.downloadUrl}`);
        return;
    }
    throw new Error(`Unknown command: ${cmd}. Run "freewish --help".`);
}
main().catch((err) => {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
});
