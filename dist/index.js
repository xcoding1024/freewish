#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { hostname } from 'node:os';
import { CLI_VERSION, formatBytes, normalizeTags } from './shared.js';
import { FreeWishClient } from './client.js';
import { clearCliConfig, loadCliConfig, saveCliConfig } from './config.js';
import { startMcpServer } from './mcp.js';
import { formatHomeShortPath, getFreeWishSkillStatus, isAutoSkillUpdateEnabled, syncFreeWishSkill, } from './skillUpdater.js';
function pushMulti(multiFlags, key, value) {
    const arr = multiFlags[key] ?? [];
    arr.push(value);
    multiFlags[key] = arr;
}
function parseArgv(argv) {
    const positionals = [];
    const flags = {};
    const multiFlags = {};
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--') {
            positionals.push(...argv.slice(i + 1));
            break;
        }
        if (arg === '-o') {
            const val = argv[++i] ?? '';
            flags.out = val;
            pushMulti(multiFlags, 'out', val);
            continue;
        }
        if (arg === '-h') {
            flags.help = true;
            continue;
        }
        if (arg.startsWith('--')) {
            const eq = arg.indexOf('=');
            if (eq > 0) {
                const key = arg.slice(2, eq);
                const val = arg.slice(eq + 1);
                flags[key] = val;
                pushMulti(multiFlags, key, val);
            }
            else {
                const key = arg.slice(2);
                const next = argv[i + 1];
                if (next !== undefined && !next.startsWith('-')) {
                    flags[key] = next;
                    pushMulti(multiFlags, key, next);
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
    return { positionals, flags, multiFlags };
}
function strFlag(flags, key) {
    const v = flags[key];
    return typeof v === 'string' && v.length > 0 ? v : undefined;
}
function collectFilePaths(parsed) {
    const out = [];
    for (const f of parsed.multiFlags.file ?? []) {
        if (f.trim())
            out.push(f.trim());
    }
    for (const raw of parsed.multiFlags.files ?? []) {
        for (const part of raw.split(',')) {
            if (part.trim())
                out.push(part.trim());
        }
    }
    return out;
}
const HELP_TEXT = `freewish - CLI & MCP server for FreeWish (100% CC0 AI Wishing Well)

Usage:
  freewish <command> [options]

Public commands (zero login):
  search [query] [--kind all|sets|singles] [--category 2d|audio|3d|demo] [--tag t] [--model m] [--set <slug>] [--sort popular|latest|votes] [--limit n] [--json]
  sets [query] [--category 2d|audio|3d|demo] [--tag t] [--model m] [--mine] [--sort popular|latest|votes] [--limit n] [--json]
  info <slug> [--json]
  download <slug> [-o dir] [--version <ver-id>] [--model <name>] [--no-license] [--json]
  set info <set-slug> [--json]
  set download <set-slug> [-o dir] [--no-license] [--json]
  wishes [--status open|granted|all] [--category c] [--sort votes|latest] [--limit n] [--json]
  wish show <slug> [--json]

Contributor commands (run "freewish login" once to sign in via browser):
  login [--no-browser] [--name "..."] [--token <fw_...>] [--api <url>]
  logout
  whoami [--json]
  wish create --title "..." --category <cat> --description "..." [--title-zh "..."] [--description-zh "..."] [--tags a,b] [--json]
  wish vote <wish-id> [--json]
  claim <wish-id> [--note "..."] [--json]
  submit --file <path> --title "..." --category <cat> --model "<exact-model-version>" --cc0 [--set <set-slug-or-id>] [--summary "..."]
         [--title-zh "..."] [--summary-zh "..."] [--wish <id>] [--preview <path>] [--audio-preview <path>]
         [--prompt "..."] [--tokens <n>] [--notes "..."] [--tags a,b] [--json]
  version add <asset-slug> --file <path> --model "<exact-model-version>" --cc0 [--notes "..."] [--preview <path>]
              [--audio-preview <path>] [--prompt "..."] [--tokens <n>] [--json]
  version vote <asset-slug> <version-id> [--json]
  set create --title "..." --category <cat> --model "<exact-model-version>" --files <p1,p2,...> --cc0 [--summary "..."] [--title-zh "..."]
             [--summary-zh "..."] [--wish <id>] [--cover <path>] [--prompt "..."] [--tags a,b] [--json]
  set add <set-slug-or-id> --model "<exact-model-version>" --files <p1,p2,...> --cc0 [--category <cat>] [--title "..."] [--summary "..."]
          [--prompt "..."] [--tokens <n>] [--tags a,b] [--json]
  set convert <asset-slug-or-id> --cc0 [--title "..."] [--title-zh "..."] [--summary "..."]
              [--summary-zh "..."] [--category <cat>] [--tags a,b] [--json]   (2d/audio/3d only)

  Note: --model must specify the exact AI model version/variant (e.g. "GPT 6.3 Astra", "Claude Opus 4.5", "Gemini 2.5 Pro").

Agent integration:
  mcp [--api <url>] [--token <fw_...>]   Start local stdio MCP server
  skill status [--json]                  Show local FreeWish Agent Skill status
  skill update [--force] [--json]        Fetch latest Agent Skill and update installed copies
  skill install [--dir <path>] [--json]  Install latest Agent Skill into detected or specified dir

Global flags:
  --api <url>         Override API base URL (default: https://api.freewish.org)
  --token <fw_...>    Override API token (or set FREEWISH_TOKEN)
  --json              Emit machine-readable JSON output
  --no-skill-update   Skip automatic Agent Skill check for this run (or set FREEWISH_AUTO_UPDATE_SKILL=0)
  --version           Print version
  --help, -h          Show this help text
`;
function output(data, asJson, human) {
    if (asJson) {
        process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    }
    else {
        process.stdout.write(`${human}\n`);
    }
}
function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
function tryOpenBrowser(url) {
    try {
        const [bin, args] = process.platform === 'darwin'
            ? ['open', [url]]
            : process.platform === 'win32'
                ? ['cmd', ['/c', 'start', '', url]]
                : ['xdg-open', [url]];
        const child = spawn(bin, args, { detached: true, stdio: 'ignore' });
        child.on('error', () => {
            // Ignore spawn failure in headless/SSH environments.
        });
        child.unref();
        return true;
    }
    catch {
        return false;
    }
}
async function settleAutoSkillSync(pending, asJson) {
    if (!pending)
        return;
    let timer;
    try {
        const timeoutPromise = new Promise((resolve) => {
            timer = setTimeout(() => resolve(null), 1000);
            timer.unref();
        });
        const result = await Promise.race([pending, timeoutPromise]);
        if (!result || asJson)
            return;
        const changed = [...result.installedPaths, ...result.updatedPaths];
        if (changed.length === 0)
            return;
        const preview = changed
            .slice(0, 3)
            .map((p) => formatHomeShortPath(p))
            .join(', ');
        const more = changed.length > 3 ? ` (+${changed.length - 3} more)` : '';
        const ver = result.version ? ` (v${result.version})` : '';
        process.stderr.write(`[freewish] Auto-updated skill${ver} -> ${preview}${more}\n`);
    }
    catch {
        // Auto-update must never affect the primary command.
    }
    finally {
        if (timer)
            clearTimeout(timer);
    }
}
async function runSkillCommand(positionals, flags, apiUrl, asJson) {
    const sub = positionals[1] ?? 'status';
    if (sub === 'status') {
        const report = getFreeWishSkillStatus({ flags });
        const lines = [
            `Auto-update on CLI run: ${report.autoUpdateEnabled ? 'enabled' : 'disabled'}`,
            report.state
                ? `Last remote check: ${new Date(report.state.checkedAt).toISOString()} (${report.state.version ? `v${report.state.version}, ` : ''}sha256: ${report.state.sha256?.slice(0, 12) ?? 'unknown'})`
                : 'Last remote check: never',
            report.targets.length > 0
                ? [
                    `Detected targets (${report.targets.length}):`,
                    ...report.targets.map((t) => {
                        const label = formatHomeShortPath(t.path);
                        if (!t.exists)
                            return `  [missing] ${label}`;
                        const matchHint = t.matchesCachedLatest === true
                            ? 'up-to-date'
                            : t.matchesCachedLatest === false
                                ? 'outdated'
                                : 'installed';
                        return `  [${matchHint}] ${label} (${t.sha256?.slice(0, 12) ?? ''})`;
                    }),
                ].join('\n')
                : 'Detected targets: none (run "freewish skill install" to install into ~/.agents/skills/freewish/SKILL.md)',
        ];
        output(report, asJson, lines.join('\n'));
        return;
    }
    if (sub === 'update' || sub === 'sync') {
        const res = await syncFreeWishSkill({
            apiUrl,
            timeoutMs: 8000,
            forceFetch: flags.force === true,
        });
        if (res.status === 'offline') {
            throw new Error(`Failed to fetch latest FreeWish skill: ${res.error ?? 'network unavailable'}`);
        }
        const changed = [...res.installedPaths, ...res.updatedPaths];
        const human = changed.length > 0
            ? [
                `Synced FreeWish skill${res.version ? ` v${res.version}` : ''} (${res.sha256?.slice(0, 12) ?? ''}):`,
                ...res.installedPaths.map((p) => `  + installed ${formatHomeShortPath(p)}`),
                ...res.updatedPaths.map((p) => `  ~ updated   ${formatHomeShortPath(p)}`),
                ...res.unchangedPaths.map((p) => `  = unchanged ${formatHomeShortPath(p)}`),
            ].join('\n')
            : res.unchangedPaths.length > 0
                ? `FreeWish skill is already up to date (${res.unchangedPaths.length} target(s)).`
                : 'Remote skill cached, but no local Agent skill directories were detected. Run "freewish skill install" to create one.';
        output(res, asJson, human);
        return;
    }
    if (sub === 'install') {
        const res = await syncFreeWishSkill({
            apiUrl,
            timeoutMs: 8000,
            explicitDir: strFlag(flags, 'dir'),
            allowOfflineFallback: true,
            forceFetch: flags.force === true,
        });
        const lines = [
            `Installed FreeWish skill${res.version ? ` v${res.version}` : ''} (source: ${res.source ?? 'unknown'}):`,
            ...res.installedPaths.map((p) => `  + installed ${formatHomeShortPath(p)}`),
            ...res.updatedPaths.map((p) => `  ~ updated   ${formatHomeShortPath(p)}`),
            ...res.unchangedPaths.map((p) => `  = unchanged ${formatHomeShortPath(p)}`),
        ];
        output(res, asJson, lines.join('\n'));
        return;
    }
    throw new Error('Unknown skill subcommand. Use status, update, or install.');
}
async function runCliCommand(cmd, parsedArgs, overrides, asJson) {
    const { positionals, flags } = parsedArgs;
    if (cmd === 'login') {
        const cfg = loadCliConfig(overrides);
        const manualToken = strFlag(flags, 'token');
        if (manualToken) {
            const verifyClient = new FreeWishClient({ apiUrl: cfg.apiUrl, token: manualToken });
            let verifiedUser = null;
            if (flags['skip-verify'] !== true) {
                const who = await verifyClient.whoami();
                if (!who.user) {
                    throw new Error('Invalid or revoked FreeWish API token. Run "freewish login" to sign in via browser, or create a new token at https://freewish.org/settings/tokens.');
                }
                verifiedUser = who.user;
            }
            const savedPath = saveCliConfig({ apiUrl: cfg.apiUrl, token: manualToken });
            output({ ok: true, apiUrl: cfg.apiUrl, credentialsPath: savedPath, user: verifiedUser }, asJson, verifiedUser
                ? `Logged in as ${verifiedUser.displayName} (@${verifiedUser.handle})\nSaved credentials to ${savedPath}`
                : `Saved credentials to ${savedPath}`);
            return;
        }
        const client = new FreeWishClient({ apiUrl: cfg.apiUrl });
        const defaultDeviceName = `freewish CLI (${hostname() || 'terminal'})`.slice(0, 64);
        const deviceName = (strFlag(flags, 'name') || defaultDeviceName).slice(0, 64);
        const started = await client.startCliAuth(deviceName);
        const noBrowser = flags['no-browser'] === true ||
            Boolean(process.env.CI) ||
            process.env.FREEWISH_NO_BROWSER === '1' ||
            process.env.FREEWISH_NO_BROWSER?.toLowerCase() === 'true';
        let browserOpened = false;
        if (!noBrowser) {
            browserOpened = tryOpenBrowser(started.verificationUriComplete);
        }
        const promptLines = [
            '',
            browserOpened
                ? 'Opened your browser to complete FreeWish sign-in.'
                : 'Open this URL in your browser to sign in to FreeWish:',
            `  ${started.verificationUriComplete}`,
            '',
            `One-time verification code: ${started.userCode}`,
            `Waiting for browser approval... (expires in ${Math.max(1, Math.round(started.expiresIn / 60))}m; press Ctrl+C to cancel)`,
            '',
        ].join('\n');
        if (asJson) {
            process.stderr.write(promptLines);
        }
        else {
            process.stdout.write(promptLines);
        }
        const envPollOverride = Number(process.env.FREEWISH_LOGIN_POLL_MS);
        let intervalMs = Number.isFinite(envPollOverride) && envPollOverride >= 50
            ? envPollOverride
            : Math.max(500, started.interval * 1000);
        const deadline = Date.now() + started.expiresIn * 1000;
        while (Date.now() < deadline) {
            await sleep(intervalMs);
            const poll = await client.pollCliAuth(started.deviceCode);
            if (poll.status === 'authorization_pending') {
                continue;
            }
            if (poll.status === 'slow_down') {
                intervalMs = Math.max(intervalMs + 1000, poll.interval * 1000);
                continue;
            }
            if (poll.status === 'access_denied') {
                throw new Error('Authorization was denied in the browser.');
            }
            if (poll.status === 'expired_token') {
                throw new Error('Login code expired. Run "freewish login" to try again.');
            }
            if (poll.status === 'approved') {
                const savedPath = saveCliConfig({ apiUrl: cfg.apiUrl, token: poll.token });
                output({
                    ok: true,
                    apiUrl: cfg.apiUrl,
                    credentialsPath: savedPath,
                    user: poll.user,
                    tokenId: poll.tokenId,
                    tokenPrefix: poll.tokenPrefix,
                }, asJson, `Logged in as ${poll.user.displayName} (@${poll.user.handle})\nSaved credentials to ${savedPath}`);
                return;
            }
        }
        throw new Error('Login timed out waiting for browser approval. Run "freewish login" to try again.');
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
        const kindFlag = strFlag(flags, 'kind');
        const aiModel = strFlag(flags, 'model');
        const sort = strFlag(flags, 'sort') ?? 'latest';
        const limit = strFlag(flags, 'limit') ? Number(strFlag(flags, 'limit')) : 20;
        if (kindFlag) {
            const res = await client.searchCatalog({
                q,
                category,
                tag: strFlag(flags, 'tag'),
                aiModel,
                kind: kindFlag,
                sort,
                limit,
            });
            const lines = res.items.map((entry) => entry.kind === 'set'
                ? `[set/${entry.set.categories.join('+')}] ${entry.set.slug} - ${entry.set.title} [${entry.set.aiModel}] (${entry.set.itemCount} items, ${formatBytes(entry.set.totalSize)}, ${entry.set.downloadCount} dl)`
                : `[${entry.asset.category}] ${entry.asset.slug} - ${entry.asset.title} [${entry.asset.aiModel}${entry.asset.versionCount > 1 ? ` · ${entry.asset.versionCount} versions` : ''}] (${formatBytes(entry.asset.fileSize)}, ${entry.asset.downloadCount} dl)`);
            output(res, asJson, lines.length > 0 ? lines.join('\n') : 'No matching CC0 sets or assets found.');
            return;
        }
        const res = await client.searchAssets({
            q,
            category,
            tag: strFlag(flags, 'tag'),
            aiModel,
            setId: strFlag(flags, 'set'),
            standalone: flags.standalone === true ? true : undefined,
            sort,
            limit,
        });
        const lines = res.items.map((a) => {
            const setHint = a.set ? ` [set: ${a.set.slug}]` : '';
            const verHint = a.versionCount > 1 ? ` (${a.versionCount} AI versions)` : '';
            return `[${a.category}] ${a.slug} - ${a.title} [${a.aiModel}]${verHint}${setHint} (${formatBytes(a.fileSize)}, ${a.downloadCount} dl)`;
        });
        output(res, asJson, lines.length > 0 ? lines.join('\n') : 'No matching CC0 assets found.');
        return;
    }
    if (cmd === 'sets') {
        const q = positionals.slice(1).join(' ').trim() || strFlag(flags, 'q');
        const res = await client.listSets({
            q,
            category: strFlag(flags, 'category'),
            tag: strFlag(flags, 'tag'),
            aiModel: strFlag(flags, 'model'),
            author: strFlag(flags, 'author'),
            mine: flags.mine === true,
            sort: strFlag(flags, 'sort') ?? 'latest',
            limit: strFlag(flags, 'limit') ? Number(strFlag(flags, 'limit')) : 20,
        });
        const lines = res.items.map((s) => `[set/${s.categories.join('+')}] ${s.slug} - ${s.title} [${s.aiModel}] (${s.itemCount} items, ${formatBytes(s.totalSize)}, ${s.downloadCount} dl)`);
        output(res, asJson, lines.length > 0 ? lines.join('\n') : 'No matching CC0 sets found.');
        return;
    }
    if (cmd === 'info') {
        const slug = positionals[1];
        if (!slug)
            throw new Error('Usage: freewish info <slug>');
        try {
            const asset = await client.getAsset(slug);
            const versionLines = asset.versions && asset.versions.length > 0
                ? [
                    `Versions (${asset.versions.length}):`,
                    ...asset.versions.map((v) => `  ${v.isBest ? '[BEST] ' : ''}${v.id} | ${v.aiModel} | +${v.voteCount} votes | @${v.author.handle} | ${formatBytes(v.fileSize)}`),
                ]
                : [];
            const human = [
                `${asset.title} (${asset.slug})`,
                `Category: ${asset.category} | License: ${asset.license} | Size: ${formatBytes(asset.fileSize)}`,
                asset.set ? `Set:      ${asset.set.title} (${asset.set.slug} · ${asset.set.itemCount} items)` : '',
                `AI Model: ${asset.aiModel}`,
                `SHA-256:  ${asset.fileSha256}`,
                `Download: ${asset.downloadUrl}`,
                asset.demoUrl ? `Play URL: ${asset.demoUrl}` : '',
                ...versionLines,
            ]
                .filter(Boolean)
                .join('\n');
            output(asset, asJson, human);
            return;
        }
        catch (err) {
            if (err instanceof Error && err.message.includes('HTTP 404')) {
                const set = await client.getSet(slug);
                const itemLines = (set.items ?? []).map((it, idx) => `  #${idx + 1} [${it.category}] ${it.slug} [${it.aiModel}] - ${it.fileName} (${formatBytes(it.fileSize)})`);
                const human = [
                    `[Set] ${set.title} (${set.slug})`,
                    `AI Model: ${set.aiModel}`,
                    `Categories: ${set.categories.join(', ')} | Items: ${set.itemCount} | Total Size: ${formatBytes(set.totalSize)}`,
                    `Bundle ZIP: ${set.downloadUrl}`,
                    ...itemLines,
                ].join('\n');
                output(set, asJson, human);
                return;
            }
            throw err;
        }
    }
    if (cmd === 'download') {
        const slug = positionals[1];
        if (!slug)
            throw new Error('Usage: freewish download <slug> [-o dir] [--version <id>] [--model <name>]');
        const outDir = strFlag(flags, 'out') ?? strFlag(flags, 'output') ?? '.';
        const includeLicense = flags['no-license'] !== true;
        const versionId = strFlag(flags, 'version');
        const aiModel = strFlag(flags, 'model');
        try {
            const res = await client.downloadAsset(slug, outDir, includeLicense, { versionId, aiModel });
            const verSuffix = res.version ? ` [${res.version.aiModel}, ${res.version.id}]` : '';
            output(res, asJson, `Downloaded ${res.outputPath}${verSuffix} (SHA-256 verified: ${res.sha256.slice(0, 16)}...)`);
            return;
        }
        catch (err) {
            if (!versionId && !aiModel && err instanceof Error && err.message.includes('HTTP 404')) {
                const res = await client.downloadSet(slug, outDir, includeLicense);
                output(res, asJson, `Downloaded set ${res.set.slug} (${res.files.length} items, all SHA-256 verified) to ${res.outputDir}`);
                return;
            }
            throw err;
        }
    }
    if (cmd === 'version') {
        const sub = positionals[1];
        if (sub === 'add') {
            const assetSlug = positionals[2];
            const filePath = strFlag(flags, 'file');
            const aiModel = strFlag(flags, 'model');
            if (!assetSlug || !filePath || !aiModel) {
                throw new Error('Usage: freewish version add <asset-slug> --file <path> --model "<ai-model>" --cc0 [--notes "..."] [--prompt "..."] [--tokens <n>]');
            }
            const res = await client.submitAssetVersion(assetSlug, {
                filePath,
                category: strFlag(flags, 'category'),
                previewPath: strFlag(flags, 'preview'),
                audioPreviewPath: strFlag(flags, 'audio-preview'),
                aiModel,
                aiPrompt: strFlag(flags, 'prompt'),
                estimatedTokens: strFlag(flags, 'tokens') ? Number(strFlag(flags, 'tokens')) : undefined,
                notes: strFlag(flags, 'notes'),
                cc0Waiver: flags.cc0 === true,
            });
            output(res, asJson, `Published AI version ${res.version.id} (${res.version.aiModel}) for ${res.asset.slug} (${res.asset.versionCount} versions total)\nDownload: ${res.version.downloadUrl}`);
            return;
        }
        if (sub === 'vote') {
            const assetSlug = positionals[2];
            const versionId = positionals[3];
            if (!assetSlug || !versionId) {
                throw new Error('Usage: freewish version vote <asset-slug> <version-id>');
            }
            const res = await client.voteAssetVersion(assetSlug, versionId);
            output(res, asJson, `Version ${res.versionId}: ${res.hasVoted ? 'voted' : 'unvoted'} (${res.voteCount} votes; best=${res.bestVersionId ?? 'none'})`);
            return;
        }
        throw new Error('Unknown version subcommand. Use add or vote.');
    }
    if (cmd === 'set') {
        const sub = positionals[1];
        if (sub === 'list') {
            const res = await client.listSets({
                q: strFlag(flags, 'q'),
                category: strFlag(flags, 'category'),
                tag: strFlag(flags, 'tag'),
                author: strFlag(flags, 'author'),
                mine: flags.mine === true,
                sort: strFlag(flags, 'sort') ?? 'latest',
                limit: strFlag(flags, 'limit') ? Number(strFlag(flags, 'limit')) : 20,
            });
            const lines = res.items.map((s) => `[set/${s.categories.join('+')}] ${s.slug} - ${s.title} (${s.itemCount} items, ${formatBytes(s.totalSize)}, ${s.downloadCount} dl)`);
            output(res, asJson, lines.length > 0 ? lines.join('\n') : 'No matching CC0 sets found.');
            return;
        }
        if (sub === 'info' || sub === 'show') {
            const slug = positionals[2];
            if (!slug)
                throw new Error('Usage: freewish set info <set-slug>');
            const set = await client.getSet(slug);
            const itemLines = (set.items ?? []).map((it, idx) => `  #${idx + 1} [${it.category}] ${it.slug} - ${it.fileName} (${formatBytes(it.fileSize)})`);
            const human = [
                `[Set] ${set.title} (${set.slug})`,
                `Categories: ${set.categories.join(', ')} | Items: ${set.itemCount} | Total Size: ${formatBytes(set.totalSize)}`,
                `Bundle ZIP: ${set.downloadUrl}`,
                ...itemLines,
            ].join('\n');
            output(set, asJson, human);
            return;
        }
        if (sub === 'download') {
            const slug = positionals[2];
            if (!slug)
                throw new Error('Usage: freewish set download <set-slug> [-o dir]');
            const outDir = strFlag(flags, 'out') ?? strFlag(flags, 'output') ?? '.';
            const includeLicense = flags['no-license'] !== true;
            const res = await client.downloadSet(slug, outDir, includeLicense);
            output(res, asJson, `Downloaded set ${res.set.slug} (${res.files.length} items, all SHA-256 verified) to ${res.outputDir}`);
            return;
        }
        if (sub === 'create') {
            const filePaths = collectFilePaths(parsedArgs);
            const title = strFlag(flags, 'title');
            const category = strFlag(flags, 'category');
            const aiModel = strFlag(flags, 'model');
            if (filePaths.length === 0 || !title || !category || !aiModel) {
                throw new Error('Usage: freewish set create --title "..." --category <cat> --model "<ai-model>" --files <path1,path2,...> --cc0');
            }
            const cc0 = flags.cc0 === true;
            const summary = strFlag(flags, 'summary') ?? `${title}, a CC0 1.0 asset set published via the freewish CLI.`;
            const totalTokens = strFlag(flags, 'tokens') ? Number(strFlag(flags, 'tokens')) : undefined;
            const perItemTokens = totalTokens !== undefined ? Math.round(totalTokens / filePaths.length) : undefined;
            const set = await client.createSet({
                title,
                titleZh: strFlag(flags, 'title-zh'),
                summary,
                summaryZh: strFlag(flags, 'summary-zh'),
                category,
                wishId: strFlag(flags, 'wish'),
                coverPath: strFlag(flags, 'cover'),
                tags: normalizeTags(strFlag(flags, 'tags')),
                aiModel,
                aiPrompt: strFlag(flags, 'prompt'),
                items: filePaths.map((fp) => ({
                    filePath: fp,
                    estimatedTokens: perItemTokens,
                })),
                cc0Waiver: cc0,
            });
            output(set, asJson, `Published CC0 set ${set.slug} (${set.itemCount} items, model: ${set.aiModel})\nDownload ZIP: ${set.downloadUrl}`);
            return;
        }
        if (sub === 'add') {
            const setIdOrSlug = positionals[2];
            const filePaths = collectFilePaths(parsedArgs);
            const aiModel = strFlag(flags, 'model');
            if (!setIdOrSlug || filePaths.length === 0 || !aiModel) {
                throw new Error('Usage: freewish set add <set-slug-or-id> --model "<ai-model>" --files <path1,path2,...> --cc0 [--category <cat>] [--title "..."]');
            }
            const cc0 = flags.cc0 === true;
            const explicitCat = strFlag(flags, 'category');
            const singleTitle = filePaths.length === 1 ? strFlag(flags, 'title') : undefined;
            const singleTitleZh = filePaths.length === 1 ? strFlag(flags, 'title-zh') : undefined;
            const itemSummary = strFlag(flags, 'summary');
            const itemSummaryZh = strFlag(flags, 'summary-zh');
            const totalTokens = strFlag(flags, 'tokens') ? Number(strFlag(flags, 'tokens')) : undefined;
            const perItemTokens = totalTokens !== undefined ? Math.round(totalTokens / filePaths.length) : undefined;
            const res = await client.appendItemsToSet(setIdOrSlug, {
                fallbackCategory: explicitCat,
                tags: strFlag(flags, 'tags') ? normalizeTags(strFlag(flags, 'tags')) : undefined,
                aiModel,
                aiPrompt: strFlag(flags, 'prompt'),
                items: filePaths.map((fp) => ({
                    filePath: fp,
                    category: explicitCat,
                    title: singleTitle,
                    titleZh: singleTitleZh,
                    summary: itemSummary,
                    summaryZh: itemSummaryZh,
                    previewPath: filePaths.length === 1 ? strFlag(flags, 'preview') : undefined,
                    audioPreviewPath: filePaths.length === 1 ? strFlag(flags, 'audio-preview') : undefined,
                    estimatedTokens: perItemTokens,
                })),
                cc0Waiver: cc0,
            });
            output(res, asJson, `Added ${res.addedItems.length} item(s) to set ${res.set.slug} (now ${res.set.itemCount} items total)`);
            return;
        }
        if (sub === 'convert') {
            const assetIdOrSlug = positionals[2];
            if (!assetIdOrSlug) {
                throw new Error('Usage: freewish set convert <asset-slug-or-id> --cc0 [--title "..."] [--summary "..."]');
            }
            const cc0 = flags.cc0 === true;
            const set = await client.convertAssetToSet(assetIdOrSlug, {
                title: strFlag(flags, 'title'),
                titleZh: strFlag(flags, 'title-zh'),
                summary: strFlag(flags, 'summary'),
                summaryZh: strFlag(flags, 'summary-zh'),
                category: strFlag(flags, 'category'),
                tags: strFlag(flags, 'tags') ? normalizeTags(strFlag(flags, 'tags')) : undefined,
                cc0Waiver: cc0,
            });
            output(set, asJson, `Converted ${assetIdOrSlug} into CC0 set ${set.slug} (${set.itemCount} item)\nDownload ZIP: ${set.downloadUrl}`);
            return;
        }
        throw new Error('Unknown set subcommand. Use list, info, download, create, add, or convert.');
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
        const aiModel = strFlag(flags, 'model');
        if (!filePath || !title || !category || !aiModel) {
            throw new Error('Usage: freewish submit --file <path> --title "..." --category <cat> --model "<ai-model>" [--set <set-slug-or-id>] --cc0');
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
            setId: strFlag(flags, 'set'),
            previewPath: strFlag(flags, 'preview'),
            audioPreviewPath: strFlag(flags, 'audio-preview'),
            tags: normalizeTags(strFlag(flags, 'tags')),
            aiModel,
            aiPrompt: strFlag(flags, 'prompt'),
            estimatedTokens: strFlag(flags, 'tokens') ? Number(strFlag(flags, 'tokens')) : undefined,
            notes: strFlag(flags, 'notes'),
            cc0Waiver: cc0,
        });
        const setLine = asset.set ? `\nSet:      ${asset.set.slug} (${asset.set.itemCount} items)` : '';
        const playLine = asset.demoUrl ? `\nPlay URL: ${asset.demoUrl}` : '';
        output(asset, asJson, `Published ${asset.slug} (CC0-1.0, model: ${asset.aiModel})${setLine}${playLine}\nDownload: ${asset.downloadUrl}`);
        return;
    }
    throw new Error(`Unknown command: ${cmd}. Run "freewish --help".`);
}
async function main() {
    const parsedArgs = parseArgv(process.argv.slice(2));
    const { positionals, flags } = parsedArgs;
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
        await startMcpServer(overrides, { autoUpdateSkill: isAutoSkillUpdateEnabled(flags) });
        return;
    }
    const cfg = loadCliConfig(overrides);
    if (cmd === 'skill') {
        await runSkillCommand(positionals, flags, cfg.apiUrl, asJson);
        return;
    }
    const knownCommands = new Set([
        'login',
        'logout',
        'whoami',
        'search',
        'sets',
        'info',
        'download',
        'version',
        'set',
        'wishes',
        'wish',
        'claim',
        'submit',
    ]);
    const pendingSkillSync = knownCommands.has(cmd) && isAutoSkillUpdateEnabled(flags)
        ? syncFreeWishSkill({ apiUrl: cfg.apiUrl, timeoutMs: 1800 }).catch(() => null)
        : null;
    await runCliCommand(cmd, parsedArgs, overrides, asJson);
    await settleAutoSkillSync(pendingSkillSync, asJson);
}
main().catch((err) => {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
});
