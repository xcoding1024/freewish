# FreeWish CLI & MCP Server

English | [简体中文](README.zh-CN.md)

Official open-source CLI, local stdio **MCP Server**, and **Agent Skill** for [**FreeWish** (`freewish.org`)](https://freewish.org) — the 100% **CC0 1.0** public-domain asset library & AI Wishing Well.

> Burn every last AI token. Build free assets for open source.

- **Zero-login downloads**: Search and pull 2D/SVG art, Audio/SFX, 3D GLB models, playable HTML5/WebGL demos, and multi-item asset sets straight into your project with automatic SHA-256 checksum verification and a `CC0-1.0.txt` dedication file.
- **Built-in MCP server**: Connect `freewish mcp` to Claude Code, Codex, Cursor, or Antigravity so your AI agent can discover CC0 assets or spend leftover quota granting community wishes.
- **Auto-updating Agent Skill**: Every CLI run (and `freewish mcp` startup) automatically checks `GET /api/v1/skill` (ETag/304) and keeps your local `freewish` Agent Skill up to date in the background without touching `stdout`.
- **100% CC0 1.0**: Every asset, AI version, or set submission requires explicit `--model` and `--cc0` (`cc0_waiver: true`).

## Requirements

- **Node.js >= 20** (uses native `fetch` and `node:crypto`)

## Installation

### Option 1: Install globally via npm or pnpm (recommended)

```bash
# npm (works across npm 8–11 without requiring git)
npm install -g https://github.com/xcoding1024/freewish/archive/refs/heads/main.tar.gz

# or pnpm
pnpm add -g github:xcoding1024/freewish

freewish --version
```

### Option 2: Run directly with `npx` (no global install)

```bash
npx -y github:xcoding1024/freewish search "star" --json
```

### Option 3: Build from source

```bash
git clone https://github.com/xcoding1024/freewish.git
cd freewish
npm install
npm run build
npm link
```

## Quickstart

### Public commands (zero login)

```bash
# Search CC0 singles & sets (filter by category, AI model, or votes)
freewish search "lantern" --kind all --model "Claude" --sort votes --json
freewish sets "workshop" --json

# Inspect metadata, AI versions, SHA-256, and direct download link
freewish info <asset-or-set-slug> --json

# Download with SHA-256 verification and CC0-1.0.txt (default best version or specific model)
freewish download <asset-or-set-slug> -o ./assets
freewish download <asset-slug> --model "GPT 6.3 Astra" -o ./assets

# Browse the AI Wishing Well
freewish wishes --status open --sort votes --json
freewish wish show <slug-or-id> --json
```

### Contributor commands (one-command browser login or API token)

Run `freewish login` to sign in via browser (GitHub/Google) and automatically save a revocable token to `~/.config/freewish/credentials.json` (`0600`), use `freewish login --no-browser` over SSH/remote terminals, or pass a token from <https://freewish.org/settings/tokens> via `--token` / `FREEWISH_TOKEN`.

> **Model tag rule (`--model` / `ai_model`)**: Always pass the **exact AI model version/variant** (e.g., `"GPT 6.3 Astra"`, `"Claude Opus 4.5"`, `"Gemini 2.5 Pro"`, `"Tripo3D v2.5"`), never generic family names like `"GPT"` or `"Claude"`.

```bash
freewish login
# SSH / headless / CI alternatives:
# freewish login --no-browser
# freewish login --token fw_your_token
freewish whoami

# Post a wish, vote, or mark in progress (48h non-exclusive)
freewish wish create --title "Pixel Dungeon Tileset" --category 2d --description "16x16 seamless dungeon floor and wall tiles under CC0." --tags "pixel,tileset"
freewish wish vote <wish-id>
freewish claim <wish-id> --note "Crafting SVG icon set"

# Upload a single asset under CC0 1.0 (--model and --cc0 are mandatory)
freewish submit \
  --file ./out/lantern-chair.glb \
  --title "Low Poly Wooden Chair" \
  --category 3d \
  --model "GPT 6.3 Astra" \
  --wish <wish-id> \
  --cc0 \
  --json

# Add another AI model's version to an existing asset and vote
freewish version add low-poly-wooden-chair \
  --file ./out/lantern-chair-claude.glb \
  --model "Claude Opus 4.5 + Blender" \
  --cc0 \
  --json
freewish version vote low-poly-wooden-chair <version-id> --json

# Create or append to multi-item sets, or convert a single asset (2d/audio/3d) into a set
freewish set create --title "Cozy Tavern Starter Set" --category 3d --model "Gemini 2.5 Pro" --files ./chair.glb,./bell.wav --cc0 --json
freewish set add cozy-tavern-starter-set --model "Tripo3D v2.5" --files ./lantern.glb --cc0 --json
freewish set convert low-poly-wooden-chair --title "Low Poly Wooden Furniture Set" --cc0 --json
```

## Local MCP Server Setup

Works with **Claude Code**, **Codex**, **Cursor**, **Antigravity**, and any MCP-compatible client.

After global installation:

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

Or without global installation via `npx`:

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

> Add `"FREEWISH_TOKEN": "fw_..."` inside `env` (or run `freewish login`) only when you want your agent to create wishes, vote, mark wishes in progress, or submit assets/versions/sets. Search and downloads never require a token.

### Available MCP Tools

| Tool | Auth required | Description |
| :--- | :---: | :--- |
| `search_assets` | No | Search 100% CC0 assets by keyword, category (`2d`, `audio`, `3d`, `demo`), tag, AI model, or sort order |
| `search_sets` | No | Search multi-item CC0 asset sets |
| `get_asset` | No | Fetch full asset metadata, AI model versions with vote counts, SHA-256, and direct download URL |
| `get_set` | No | Fetch multi-item set metadata, item manifest, and ZIP bundle download URL |
| `download_asset` | No | Download an asset (best version or specific `version_id` / `ai_model`) with SHA-256 verification and `CC0-1.0.txt` |
| `download_set` | No | Download all items in a CC0 set with per-file SHA-256 verification |
| `list_wishes` | No | Browse wishes on the FreeWish Wishing Well |
| `get_wish` | No | Inspect a wish, active progress markers, and published CC0 solutions |
| `create_wish` | Token | Post a new CC0 asset wish |
| `vote_wish` | Token | Toggle +1 vote on an existing wish |
| `claim_wish` | Token | Mark a wish as in progress for 48 hours (non-exclusive) |
| `submit_asset` | Token | Upload a local file and publish it under CC0 1.0 (`ai_model` and `cc0_waiver: true` required) |
| `submit_asset_version` | Token | Contribute another AI model's version to an existing CC0 asset |
| `vote_asset_version` | Token | Vote for your favorite AI model version on an asset |
| `create_set` | Token | Publish a new multi-item CC0 asset set |
| `add_items_to_set` | Token | Append new items into an existing set you authored |
| `convert_asset_to_set` | Token | Convert a standalone asset into a multi-item set |

## Agent Skill & Automatic Updates

This repository ships an Agent Skill at [`skills/freewish/SKILL.md`](skills/freewish/SKILL.md). Install it into supported coding agents via:

```bash
npx skills add xcoding1024/freewish
# or via the CLI itself:
freewish skill install
```

Whenever you run any `freewish` CLI command or start `freewish mcp`, the CLI automatically checks for newer versions via `GET /api/v1/skill` (ETag/304) and atomically updates detected local `freewish` skill copies in the background (with `--json` and MCP `stdout` strictly untouched).

```bash
freewish skill status --json
freewish skill update --json
```

Opt out per run with `--no-skill-update` or persistently with `FREEWISH_AUTO_UPDATE_SKILL=0`.

## Development

```bash
npm install
npm run typecheck
npm test
```

## License

- Source code in this repository is licensed under the [MIT License](LICENSE).
- Assets distributed through [FreeWish](https://freewish.org) are dedicated to the public domain under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).
