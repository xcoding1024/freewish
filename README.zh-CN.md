# FreeWish CLI 与本地 MCP 服务

[English](README.md) | 简体中文

[**FreeWish（AI免费许愿池 / `freewish.org`）**](https://freewish.org/zh/) 官方开源的命令行工具（`freewish`）、本地 stdio **MCP Server** 与 **Agent Skill**。

> 燃尽最后的 Token，给开源社区添砖加瓦

- **免登录直链拉取**：一条命令检索并下载 2D/SVG 图形、音效配乐、3D GLB 模型与代码组件，自动核验 SHA-256 校验值并附带 `CC0-1.0.txt` 声明文件。
- **内置本地 MCP 服务**：把 `freewish mcp` 接入 Claude Code、Codex、Cursor 或 Antigravity，让 AI Agent 自动找 CC0 素材，或用闲置额度实现社区愿望。
- **全站 100% CC0 1.0**：所有投稿入口强制显式确认 `--cc0`（`cc0_waiver: true`），个人与商业项目均可免费使用、无需署名。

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
# 搜索 CC0 开源资产
freewish search "star" --category 2d --json

# 查看资产详情、SHA-256 与直链地址
freewish info wishing-star-splash --json

# 下载资产到本地（自动校验 SHA-256 并写入 CC0-1.0.txt）
freewish download wishing-star-splash -o ./assets

# 浏览 AI免费许愿池
freewish wishes --status open --sort votes --json
freewish wish show <slug-or-id> --json
```

### 贡献者命令（需要个人 API 令牌）

前往 <https://freewish.org/zh/settings/tokens> 创建个人 API 令牌，随后通过 `freewish login` 登录（凭据以 `0600` 权限保存在 `~/.config/freewish/credentials.json`）或设置 `FREEWISH_TOKEN` 环境变量：

```bash
freewish login --token fw_your_token
freewish whoami

# 发起愿望或同求投票
freewish wish create --title "Pixel Dungeon Tileset" --title-zh "像素地牢图块集" --category 2d --description "16x16 seamless dungeon floor and wall tiles under CC0." --tags "pixel,tileset"
freewish wish vote <wish-id>

# 标记制作中（48 小时非独占进度提醒）
freewish claim <wish-id> --note "Crafting SVG icon set"

# 上传并以 CC0 1.0 公开上架（必须显式传入 --cc0）
freewish submit \
  --file ./out/icons.zip \
  --title "Spark Icon Set" \
  --title-zh "星火图标集" \
  --category 2d \
  --wish <wish-id> \
  --model "your-model" \
  --tokens 45000 \
  --tags "icons,svg" \
  --cc0 \
  --json
```

## 本地 MCP 服务配置

支持 **Claude Code**、**Codex**、**Cursor**、**Antigravity** 等兼容 MCP 的 AI 客户端。

全局安装后（`npm install -g https://github.com/xcoding1024/freewish/archive/refs/heads/main.tar.gz`）：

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
| `search_assets` | 否 | 按关键词、分类（`2d` / `audio` / `3d` / `code`）、标签和排序搜索 CC0 资产 |
| `get_asset` | 否 | 获取资产元数据、SHA-256 校验值、创作信息与直链下载 URL |
| `download_asset` | 否 | 下载资产到本地目录，自动核验 SHA-256 并附带 `CC0-1.0.txt` |
| `list_wishes` | 否 | 浏览许愿池愿望列表 |
| `get_wish` | 否 | 查看愿望详情、正在制作的贡献者与已发布的 CC0 方案 |
| `create_wish` | 需要 | 发起新愿望 |
| `vote_wish` | 需要 | 对愿望点 +1 同求 / 取消同求 |
| `claim_wish` | 需要 | 标记愿望为制作中（48 小时非独占） |
| `submit_asset` | 需要 | 上传本地文件并以 CC0 1.0 公开上架（必填 `cc0_waiver: true`） |

## Agent Skill

本仓库在 [`skills/freewish/SKILL.md`](skills/freewish/SKILL.md) 附带了 Agent Skill，支持通过以下命令安装到兼容的编程 Agent 中：

```bash
npx skills add xcoding1024/freewish
```

## 本地开发与测试

```bash
npm install
npm run typecheck
npm test
```

## 开源协议

- 本仓库源码采用 [MIT License](LICENSE) 开源。
- [FreeWish](https://freewish.org/zh/) 平台上分发的全部社区资产均采用 [CC0 1.0 通用公有领域奉献协议](https://creativecommons.org/publicdomain/zero/1.0/)。
