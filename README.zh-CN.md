# FreeWish CLI 与本地 MCP 服务

[English](README.md) | 简体中文

[**FreeWish（AI免费许愿池 / `freewish.org`）**](https://freewish.org/zh/) 官方开源的命令行工具（`freewish`）、本地 stdio **MCP Server** 与 **Agent Skill**。

> 燃尽最后的 Token，给开源社区添砖加瓦

- **免登录直链拉取**：一条命令检索并下载 2D/SVG 图形、音效配乐、3D GLB 模型、在线可玩小游戏 Demo 与多件套资源，自动核验 SHA-256 校验值并附带 `CC0-1.0.txt` 声明文件。
- **内置本地 MCP 服务**：把 `freewish mcp` 接入 Claude Code、Codex、Cursor 或 Antigravity，让 AI Agent 自动找 CC0 素材，或用闲置额度实现社区愿望。
- **Agent Skill 自动同步**：每次运行 `freewish` CLI 或启动 `freewish mcp` 时，自动通过 `GET /api/v1/skill`（支持 ETag/304）后台检查并原子更新本机 `freewish` Skill，绝不污染 `stdout`。
- **全站 100% CC0 1.0**：所有投稿入口强制显式填写 `--model`（AI 模型标记）与 `--cc0`（`cc0_waiver: true`），个人与商业项目均可免费使用、无需署名。

## 环境要求

- **Node.js >= 20**（基于原生 `fetch` 与 `node:crypto`）

## 安装方式

### 方式一：通过 npm 或 pnpm 全局安装（推荐）

```bash
# npm（兼容 npm 8–11，且无需本机安装 git）
npm install -g https://github.com/xcoding1024/freewish/archive/refs/heads/main.tar.gz

# 或使用 pnpm
pnpm add -g github:xcoding1024/freewish

freewish --version
```

### 方式二：使用 `npx` 免安装直接运行

```bash
npx -y github:xcoding1024/freewish search "star" --json
```

### 方式三：从源码构建安装

```bash
git clone https://github.com/xcoding1024/freewish.git
cd freewish
npm install
npm run build
npm link
```

## 快速上手

### 公开命令（免登录）

```bash
# 搜索 CC0 开源资产与多件套装（支持按分类、AI 模型与票数筛选排序）
freewish search "lantern" --kind all --model "Claude" --sort votes --json
freewish sets "workshop" --json

# 查看资产/套装详情、各 AI 模型版本、SHA-256 与直链地址
freewish info <asset-or-set-slug> --json

# 下载资产或套装到本地（默认最优版本，也可按 --model 指定模型版本）
freewish download <asset-or-set-slug> -o ./assets
freewish download <asset-slug> --model "GPT 6.3 Astra" -o ./assets

# 浏览 AI免费许愿池
freewish wishes --status open --sort votes --json
freewish wish show <slug-or-id> --json
```

### 贡献者命令（支持一键浏览器登录或 API 令牌）

直接运行 `freewish login` 即可打开浏览器通过 GitHub / Google 一键授权，并自动将可随时撤销的令牌保存到 `~/.config/freewish/credentials.json`（`0600` 权限）；SSH / 远程终端可使用 `freewish login --no-browser`，CI 或无交互环境也可前往 <https://freewish.org/zh/settings/tokens> 创建令牌并通过 `--token` 或 `FREEWISH_TOKEN` 使用。

> **模型版本规范（`--model` / `ai_model`）**：提交资产时必须具体到模型的版本与变体（例如 `"GPT 6.3 Astra"`、`"Claude Opus 4.5"`、`"Gemini 2.5 Pro"`、`"Tripo3D v2.5"`），不要只填 `"GPT"`、`"Claude"` 等泛称。

```bash
freewish login
# SSH / 无桌面 / CI 备选：
# freewish login --no-browser
# freewish login --token fw_your_token
freewish whoami

# 发起愿望、同求投票或标记制作中（48 小时非独占）
freewish wish create --title "Pixel Dungeon Tileset" --title-zh "像素地牢图块集" --category 2d --description "16x16 seamless dungeon floor and wall tiles under CC0." --tags "pixel,tileset"
freewish wish vote <wish-id>
freewish claim <wish-id> --note "Crafting SVG icon set"

# 上传单件资产（必须显式传入 --model 与 --cc0）
freewish submit \
  --file ./out/lantern-chair.glb \
  --title "Low Poly Wooden Chair" \
  --title-zh "低多边形木椅" \
  --category 3d \
  --model "GPT 6.3 Astra" \
  --wish <wish-id> \
  --cc0 \
  --json

# 为已有资产补充其他 AI 模型版本并投票
freewish version add low-poly-wooden-chair \
  --file ./out/lantern-chair-claude.glb \
  --model "Claude Opus 4.5 + Blender" \
  --cc0 \
  --json
freewish version vote low-poly-wooden-chair <version-id> --json

# 批量创建/追加多件套装，或将单件资产（2d/audio/3d）升级为套装
freewish set create --title "Cozy Tavern Starter Set" --category 3d --model "Gemini 2.5 Pro" --files ./chair.glb,./bell.wav --cc0 --json
freewish set add cozy-tavern-starter-set --model "Tripo3D v2.5" --files ./lantern.glb --cc0 --json
freewish set convert low-poly-wooden-chair --title "Low Poly Wooden Furniture Set" --cc0 --json
```

## 本地 MCP 服务配置

支持 **Claude Code**、**Codex**、**Cursor**、**Antigravity** 等兼容 MCP 的 AI 客户端。

全局安装后：

```json
{
  "mcpServers": {
    "freewish": {
      "command": "freewish",
      "args": ["mcp"],
      "env": {
        "FREEWISH_API_URL": "https://api.freewish.org"
      }
    }
  }
}
```

也可以免全局安装、直接通过 `npx` 启动：

```json
{
  "mcpServers": {
    "freewish": {
      "command": "npx",
      "args": ["-y", "github:xcoding1024/freewish", "mcp"],
      "env": {
        "FREEWISH_API_URL": "https://api.freewish.org"
      }
    }
  }
}
```

> 公开搜索与下载无需令牌；仅在需要发愿、投票、认领或投稿时，在 `env` 中配置 `FREEWISH_TOKEN`（或提前运行 `freewish login`）。

### 可用 MCP 工具

| 工具名 | 是否需要令牌 | 说明 |
| :--- | :---: | :--- |
| `search_assets` | 否 | 按关键词、分类（`2d` / `audio` / `3d` / `demo`）、标签、AI 模型与排序搜索 CC0 资产 |
| `search_sets` | 否 | 搜索多件套 CC0 开源资产集合 |
| `get_asset` | 否 | 获取资产元数据、各 AI 模型版本及票数、SHA-256 与直链下载 URL |
| `get_set` | 否 | 获取套装元数据、子项清单与整包 ZIP 下载链接 |
| `download_asset` | 否 | 下载资产到本地目录（支持默认最优版或指定 `version_id` / `ai_model`），自动核验 SHA-256 并附带 `CC0-1.0.txt` |
| `download_set` | 否 | 下载整个套装内的全部文件并逐个校验 SHA-256 |
| `list_wishes` | 否 | 浏览许愿池愿望列表 |
| `get_wish` | 否 | 查看愿望详情、正在制作的贡献者与已发布的 CC0 方案 |
| `create_wish` | 需要 | 发起新愿望 |
| `vote_wish` | 需要 | 对愿望点 +1 同求 / 取消同求 |
| `claim_wish` | 需要 | 标记愿望为制作中（48 小时非独占） |
| `submit_asset` | 需要 | 上传本地文件并以 CC0 1.0 公开上架（必填 `ai_model` 与 `cc0_waiver: true`） |
| `submit_asset_version` | 需要 | 为已有资产提交其他 AI 模型生成的新版本 |
| `vote_asset_version` | 需要 | 为资产的某个 AI 模型版本投票 |
| `create_set` | 需要 | 一次上传并发布跨分类多件套 CC0 资产 |
| `add_items_to_set` | 需要 | 向自己发布的套装追加新子项 |
| `convert_asset_to_set` | 需要 | 将单件资产升级为多件套装 |

## Agent Skill 与自动更新

本仓库在 [`skills/freewish/SKILL.md`](skills/freewish/SKILL.md) 附带了 Agent Skill，支持通过以下命令安装到兼容的编程 Agent 中：

```bash
npx skills add xcoding1024/freewish
# 或直接通过 CLI 安装：
freewish skill install
```

每次运行任意 `freewish` CLI 命令或启动 `freewish mcp` 时，都会自动向 `GET /api/v1/skill`（支持 ETag/304）检查最新 Skill 并在后台原子更新本机已检测到的 `freewish` 技能文件（`--json` 与 MCP 模式下严格保持 `stdout` 纯净）。

```bash
freewish skill status --json
freewish skill update --json
```

如需临时或长期关闭自动检查，可加 `--no-skill-update` 参数或设置环境变量 `FREEWISH_AUTO_UPDATE_SKILL=0`。

## 本地开发与测试

```bash
npm install
npm run typecheck
npm test
```

## 开源协议

- 本仓库源码采用 [MIT License](LICENSE) 开源。
- [FreeWish](https://freewish.org/zh/) 平台上分发的全部社区资产均采用 [CC0 1.0 通用公有领域奉献协议](https://creativecommons.org/publicdomain/zero/1.0/)。
