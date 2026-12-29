import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { promisify } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const execFileAsync = promisify(execFile);
const CLI_BIN = resolve(import.meta.dirname, '..', 'dist', 'index.js');
const BUNDLED_SKILL_MD = readFileSync(
  resolve(import.meta.dirname, '..', 'skills', 'freewish', 'SKILL.md'),
  'utf8'
);

function sha256Hex(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  return Buffer.concat(chunks);
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

describe('freewish-cli & MCP integration', () => {
  let workDir = '';
  let homeDir = '';
  let apiUrl = '';
  let server = null;

  const validToken = 'fw_test_token_123456';
  const mockUser = {
    id: 'usr_1',
    handle: 'cli-tester',
    displayName: 'CLI Tester',
    avatarUrl: null,
    bio: null,
    githubUrl: null,
    createdAt: 1_700_000_000_000,
  };

  const wishes = new Map();
  const assets = new Map();
  const assetFiles = new Map();
  const uploads = new Map();
  let skillReqCount = 0;
  let skill304Count = 0;
  const skillSha = sha256Hex(Buffer.from(BUNDLED_SKILL_MD, 'utf8'));
  const skillEtag = `"${skillSha}"`;

  before(async () => {
    workDir = mkdtempSync(join(tmpdir(), 'freewish-cli-test-'));
    homeDir = join(workDir, 'home');

    server = createServer(async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      const path = url.pathname;
      const method = req.method ?? 'GET';
      const isAuthed = req.headers.authorization === `Bearer ${validToken}`;

      if (method === 'GET' && path === '/api/v1/auth/me') {
        sendJson(res, 200, { user: isAuthed ? mockUser : null });
        return;
      }

      if (method === 'POST' && path === '/api/v1/auth/cli/start') {
        sendJson(res, 201, {
          deviceCode: 'dev_code_test_1234567890abcdef',
          userCode: 'TEST-9988',
          verificationUri: 'https://freewish.org/cli-auth',
          verificationUriComplete: 'https://freewish.org/cli-auth?code=TEST-9988',
          expiresIn: 600,
          interval: 1,
        });
        return;
      }

      if (method === 'POST' && path === '/api/v1/auth/cli/poll') {
        sendJson(res, 200, {
          status: 'approved',
          token: validToken,
          tokenId: 'tok_1',
          tokenPrefix: validToken.slice(0, 10),
          user: mockUser,
        });
        return;
      }

      if (method === 'GET' && path === '/api/v1/skill') {
        skillReqCount += 1;
        if (req.headers['if-none-match'] === skillEtag) {
          skill304Count += 1;
          res.writeHead(304, { ETag: skillEtag });
          res.end();
          return;
        }
        const body = JSON.stringify({
          name: 'freewish',
          version: '0.2.0',
          sha256: skillSha,
          content: BUNDLED_SKILL_MD,
          rawUrl: `${apiUrl}/api/v1/skill/raw`,
        });
        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          ETag: skillEtag,
        });
        res.end(body);
        return;
      }

      if (method === 'POST' && path === '/api/v1/wishes') {
        if (!isAuthed) return sendJson(res, 401, { error: 'Unauthorized' });
        const body = JSON.parse((await readBody(req)).toString('utf8'));
        const wish = {
          id: 'wsh_test_001',
          slug: 'cli-star-icon',
          author: mockUser,
          category: body.category,
          title: body.title,
          titleZh: body.titleZh ?? null,
          description: body.description,
          descriptionZh: body.descriptionZh ?? null,
          tags: body.tags ?? [],
          status: 'open',
          voteCount: 1,
          fulfillmentCount: 0,
          activeClaimCount: 0,
          createdAt: Date.now(),
          updatedAt: Date.now(),
        };
        wishes.set(wish.id, wish);
        sendJson(res, 201, { wish });
        return;
      }

      if (method === 'GET' && path === '/api/v1/wishes') {
        const items = [...wishes.values()];
        sendJson(res, 200, { items, total: items.length, page: 1, limit: 20 });
        return;
      }

      if (method === 'POST' && path === '/api/v1/wishes/wsh_test_001/vote') {
        if (!isAuthed) return sendJson(res, 401, { error: 'Unauthorized' });
        const wish = wishes.get('wsh_test_001');
        if (!wish) return sendJson(res, 404, { error: 'Not found' });
        wish.voteCount += 1;
        sendJson(res, 200, { wishId: wish.id, hasVoted: true, voteCount: wish.voteCount });
        return;
      }

      if (method === 'POST' && path === '/api/v1/wishes/wsh_test_001/claim') {
        if (!isAuthed) return sendJson(res, 401, { error: 'Unauthorized' });
        const wish = wishes.get('wsh_test_001');
        if (!wish) return sendJson(res, 404, { error: 'Not found' });
        wish.activeClaimCount = 1;
        sendJson(res, 200, {
          wishId: wish.id,
          hasClaimed: true,
          activeClaimCount: 1,
          expiresAt: Date.now() + 48 * 3600 * 1000,
        });
        return;
      }

      if (method === 'POST' && path === '/api/v1/uploads/init') {
        if (!isAuthed) return sendJson(res, 401, { error: 'Unauthorized' });
        const body = JSON.parse((await readBody(req)).toString('utf8'));
        const uploadId = `upl_${uploads.size + 1}`;
        uploads.set(uploadId, {
          category: body.category,
          fileName: body.file.fileName,
          contentType: body.file.contentType,
        });
        sendJson(res, 200, {
          uploadId,
          expiresAt: Date.now() + 15 * 60 * 1000,
          mode: 'mock',
          file: {
            key: `tmp/${uploadId}/${body.file.fileName}`,
            uploadUrl: `${apiUrl}/upload-put/${uploadId}`,
            method: 'PUT',
            headers: { 'Content-Type': body.file.contentType },
          },
          previewImage: null,
          previewAudio: null,
        });
        return;
      }

      if (method === 'PUT' && path.startsWith('/upload-put/')) {
        const uploadId = path.slice('/upload-put/'.length);
        const rec = uploads.get(uploadId);
        if (!rec) return sendJson(res, 404, { error: 'Upload not found' });
        rec.buf = await readBody(req);
        res.writeHead(200);
        res.end();
        return;
      }

      if (method === 'POST' && path === '/api/v1/assets') {
        if (!isAuthed) return sendJson(res, 401, { error: 'Unauthorized' });
        const body = JSON.parse((await readBody(req)).toString('utf8'));
        if (body.cc0Waiver !== true) return sendJson(res, 400, { error: 'cc0Waiver must be true' });
        const rec = uploads.get(body.uploadId);
        if (!rec?.buf) return sendJson(res, 400, { error: 'Missing uploaded file' });

        const slug = 'amber-star-svg';
        const sha256 = sha256Hex(rec.buf);
        const asset = {
          id: 'ast_test_001',
          slug,
          wishId: body.wishId,
          wishSlug: body.wishId ? 'cli-star-icon' : null,
          wishTitle: body.wishId ? 'CLI Star Icon' : null,
          author: mockUser,
          category: rec.category,
          title: body.title,
          titleZh: body.titleZh,
          summary: body.summary,
          summaryZh: body.summaryZh,
          tags: body.tags,
          license: 'CC0-1.0',
          cc0WaiverAcceptedAt: Date.now(),
          aiModel: body.aiModel,
          aiModels: [body.aiModel],
          aiPrompt: body.aiPrompt,
          estimatedTokens: body.estimatedTokens,
          bestVersionId: 'ver_test_001',
          versionCount: 1,
          bestVoteCount: 0,
          status: 'published',
          hfRepo: 'zdxjj/freewish-cc0-assets',
          hfPath: `assets/2d/${slug}/${rec.fileName}`,
          hfCommitSha: 'mocksha',
          downloadUrl: `${apiUrl}/api/v1/assets/${slug}/download`,
          previewUrl: null,
          audioPreviewUrl: null,
          demoUrl: null,
          codeManifest: [],
          fileName: rec.fileName,
          fileMime: rec.contentType,
          fileSize: rec.buf.byteLength,
          fileSha256: sha256,
          downloadCount: 0,
          reportCount: 0,
          publishedAt: Date.now(),
          createdAt: Date.now(),
        };
        assets.set(slug, asset);
        assetFiles.set(slug, rec.buf);
        sendJson(res, 201, { asset });
        return;
      }

      if (method === 'GET' && path === '/api/v1/assets') {
        const q = (url.searchParams.get('q') ?? '').toLowerCase();
        const items = [...assets.values()].filter(
          (a) => !q || a.title.toLowerCase().includes(q) || a.slug.includes(q)
        );
        sendJson(res, 200, { items, total: items.length, page: 1, limit: 20 });
        return;
      }

      if (method === 'GET' && path === '/api/v1/assets/amber-star-svg') {
        const asset = assets.get('amber-star-svg');
        if (!asset) return sendJson(res, 404, { error: 'Not found' });
        sendJson(res, 200, { asset });
        return;
      }

      if (method === 'GET' && path === '/api/v1/assets/amber-star-svg/download') {
        const buf = assetFiles.get('amber-star-svg');
        if (!buf) return sendJson(res, 404, { error: 'Not found' });
        res.writeHead(200, {
          'Content-Type': 'image/svg+xml',
          'Content-Length': buf.byteLength,
        });
        res.end(buf);
        return;
      }

      sendJson(res, 404, { error: `Unhandled route: ${method} ${path}` });
    });

    await new Promise((resolveReady) => {
      server.listen(0, '127.0.0.1', () => resolveReady());
    });
    const addr = server.address();
    apiUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolveClose) => {
      if (!server) return resolveClose();
      server.close(() => resolveClose());
    });
    if (workDir && existsSync(workDir)) rmSync(workDir, { recursive: true, force: true });
  });

  it('prints help and version cleanly with zero side effects', async () => {
    const { stdout: helpOut } = await execFileAsync(process.execPath, [CLI_BIN, '--help']);
    assert.match(helpOut, /freewish - CLI & MCP server/);
    assert.match(helpOut, /\bmcp\b/);

    const { stdout: verOut } = await execFileAsync(process.execPath, [CLI_BIN, '--version']);
    assert.equal(verOut.trim(), '0.3.0');
  });

  it('supports interactive Device Flow login via freewish login --no-browser', async () => {
    const devHome = join(workDir, 'device-home');
    mkdirSync(devHome, { recursive: true });
    const env = {
      ...process.env,
      HOME: devHome,
      FREEWISH_HOME: devHome,
      FREEWISH_API_URL: apiUrl,
      FREEWISH_TOKEN: '',
      FREEWISH_AUTO_UPDATE_SKILL: '0',
      FREEWISH_LOGIN_POLL_MS: '60',
    };
    const { stdout, stderr } = await execFileAsync(
      process.execPath,
      [CLI_BIN, 'login', '--no-browser', '--json'],
      { env }
    );
    assert.match(stderr, /TEST-9988/);
    const loginJson = JSON.parse(stdout);
    assert.equal(loginJson.ok, true);
    assert.equal(loginJson.user.handle, 'cli-tester');
  });

  it('supports login, whoami, logout, wish workflow, presigned submit, SHA-256 download, and MCP stdio tools', async () => {
    const env = { ...process.env, HOME: homeDir, FREEWISH_HOME: homeDir, FREEWISH_API_URL: '', FREEWISH_TOKEN: '' };

    await execFileAsync(
      process.execPath,
      [CLI_BIN, 'login', '--token', validToken, '--api', apiUrl, '--json'],
      { env }
    );

    const { stdout: whoamiOut } = await execFileAsync(process.execPath, [CLI_BIN, 'whoami', '--json'], {
      env,
    });
    assert.equal(JSON.parse(whoamiOut).user.handle, 'cli-tester');

    const { stdout: wishOut } = await execFileAsync(
      process.execPath,
      [
        CLI_BIN,
        'wish',
        'create',
        '--title',
        'CLI Star Icon',
        '--category',
        '2d',
        '--description',
        'Need a clean CC0 SVG star icon generated from terminal.',
        '--tags',
        'star,svg',
        '--json',
      ],
      { env }
    );
    const wish = JSON.parse(wishOut);
    assert.equal(wish.id, 'wsh_test_001');

    const { stdout: claimOut } = await execFileAsync(
      process.execPath,
      [CLI_BIN, 'claim', wish.id, '--note', 'on it', '--json'],
      { env }
    );
    assert.equal(JSON.parse(claimOut).hasClaimed, true);

    const svgPath = join(workDir, 'star.svg');
    const svgContent =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="24" fill="#E85D04"/></svg>';
    writeFileSync(svgPath, svgContent, 'utf8');

    // Reject submit without --cc0
    await assert.rejects(() =>
      execFileAsync(
        process.execPath,
        [CLI_BIN, 'submit', '--file', svgPath, '--title', 'Amber Star SVG', '--category', '2d'],
        { env }
      )
    );

    const { stdout: subOut } = await execFileAsync(
      process.execPath,
      [
        CLI_BIN,
        'submit',
        '--file',
        svgPath,
        '--title',
        'Amber Star SVG',
        '--title-zh',
        '琥珀星辰 SVG 图标',
        '--summary',
        'Clean CC0 SVG star icon uploaded via CLI.',
        '--summary-zh',
        '通过 CLI 上传的开源 CC0 矢量星辰图标。',
        '--category',
        '2d',
        '--wish',
        wish.id,
        '--model',
        'cli-bot',
        '--tokens',
        '8000',
        '--tags',
        'star,amber',
        '--cc0',
        '--json',
      ],
      { env }
    );
    const asset = JSON.parse(subOut);
    assert.equal(asset.status, 'published');
    assert.equal(asset.titleZh, '琥珀星辰 SVG 图标');

    await execFileAsync(process.execPath, [CLI_BIN, 'logout', '--json'], { env });

    // Public zero-auth search & download
    const publicEnv = { ...process.env, HOME: homeDir, FREEWISH_HOME: homeDir, FREEWISH_API_URL: apiUrl, FREEWISH_TOKEN: '' };
    const { stdout: searchOut } = await execFileAsync(
      process.execPath,
      [CLI_BIN, 'search', 'amber', '--json'],
      { env: publicEnv }
    );
    assert.equal(JSON.parse(searchOut).total, 1);

    const dlDir = join(workDir, 'downloads');
    const { stdout: dlOut } = await execFileAsync(
      process.execPath,
      [CLI_BIN, 'download', asset.slug, '-o', dlDir, '--json'],
      { env: publicEnv }
    );
    const dlJson = JSON.parse(dlOut);
    assert.equal(dlJson.verified, true);
    assert.equal(sha256Hex(readFileSync(dlJson.outputPath)), asset.fileSha256);
    assert.equal(existsSync(`${dlJson.outputPath}.CC0-1.0.txt`), true);

    // MCP stdio handshake & tool call
    const mcpEnv = { ...process.env, HOME: homeDir, FREEWISH_HOME: homeDir };
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [CLI_BIN, 'mcp', '--api', apiUrl],
      env: Object.fromEntries(Object.entries(mcpEnv).filter(([, v]) => typeof v === 'string')),
    });
    const client = new Client({ name: 'freewish-test-client', version: '0.2.0' });
    await client.connect(transport);
    try {
      const tools = await client.listTools();
      const toolNames = tools.tools.map((t) => t.name);
      assert.ok(toolNames.includes('search_assets'));
      assert.ok(toolNames.includes('download_asset'));
      assert.ok(toolNames.includes('list_wishes'));
      assert.ok(toolNames.includes('submit_asset'));

      const searchToolRes = await client.callTool({
        name: 'search_assets',
        arguments: { query: 'amber' },
      });
      const textContent = searchToolRes.content[0]?.text ?? '';
      assert.match(textContent, /amber-star-svg/);
    } finally {
      await client.close();
    }
  });

  it('auto-checks and updates local Agent Skill on CLI runs with ETag 304 and opt-out support', async () => {
    const skillHome = join(workDir, 'skill-auto-home');
    const skillFile = join(skillHome, '.agents', 'skills', 'freewish', 'SKILL.md');
    const oldSkill = '---\nname: freewish\ndescription: stale\n---\n# Stale\n';
    mkdirSync(join(skillHome, '.agents', 'skills', 'freewish'), { recursive: true });
    writeFileSync(skillFile, oldSkill, 'utf8');

    const env = {
      ...process.env,
      HOME: skillHome,
      FREEWISH_HOME: skillHome,
      FREEWISH_API_URL: apiUrl,
      FREEWISH_TOKEN: '',
    };

    const reqBefore = skillReqCount;
    const res1 = await execFileAsync(process.execPath, [CLI_BIN, 'search', 'amber'], { env });
    assert.match(res1.stderr, /\[freewish\] Auto-updated skill/);
    assert.equal(readFileSync(skillFile, 'utf8'), BUNDLED_SKILL_MD);

    const res2 = await execFileAsync(process.execPath, [CLI_BIN, 'search', 'amber', '--json'], { env });
    assert.doesNotThrow(() => JSON.parse(res2.stdout));
    assert.equal(res2.stderr, '');
    assert.ok(skillReqCount >= reqBefore + 2);
    assert.ok(skill304Count >= 1);

    writeFileSync(skillFile, oldSkill, 'utf8');
    await execFileAsync(process.execPath, [CLI_BIN, 'search', 'amber', '--no-skill-update', '--json'], {
      env,
    });
    assert.equal(readFileSync(skillFile, 'utf8'), oldSkill);

    const { stdout: updateOut } = await execFileAsync(
      process.execPath,
      [CLI_BIN, 'skill', 'update', '--json'],
      { env }
    );
    assert.equal(JSON.parse(updateOut).status, 'updated');
    assert.equal(readFileSync(skillFile, 'utf8'), BUNDLED_SKILL_MD);
  });
});
