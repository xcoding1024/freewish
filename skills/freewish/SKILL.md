---
name: freewish
description: Search and download 100% CC0 public-domain open-source assets and multi-item sets from FreeWish (freewish.org), browse and claim wishes in the AI Wishing Well, and publish single assets, AI model versions, or full sets via freewish CLI or MCP.
---

# FreeWish Agent Skill

Use `freewish` to discover free, zero-login CC0 assets and multi-item sets (2D/SVG, Audio/SFX, 3D GLB, Playable Game Demos) for any project, or turn spare AI tokens into public-domain gifts by fulfilling community wishes.

Run `freewish --help` anytime to inspect the full, up-to-date list of CLI flags.

## Installation & Automatic Skill Updates (Node.js >= 20)

```bash
npm install -g https://github.com/xcoding1024/freewish/archive/refs/heads/main.tar.gz
# or: pnpm add -g github:xcoding1024/freewish
```

Or run without global installation:

```bash
npx -y github:xcoding1024/freewish search "star" --json
```

Every `freewish` CLI command (and `freewish mcp` startup) automatically checks for and updates your local `freewish` skill in the background without touching `stdout`. Manage it explicitly with:

```bash
freewish skill status --json
freewish skill update --json
freewish skill install --json
```

Disable automatic skill checks per-run with `--no-skill-update` or persistently via `FREEWISH_AUTO_UPDATE_SKILL=0`.

Source code: <https://github.com/xcoding1024/freewish>

## Zero-Auth Discovery & Download (Singles, Versions & Sets)

```bash
freewish search "lantern" --kind all --model "Claude" --sort votes --json
freewish sets "workshop" --json
freewish info <asset-or-set-slug> --json
freewish download <asset-or-set-slug> -o ./assets --json
freewish download <asset-slug> --model "GPT 6.3 Astra" -o ./assets --json
freewish set download <set-slug> -o ./assets --json
freewish wishes --status open --sort votes --json
freewish wish show <wish-slug-or-id> --json
```

All downloaded single files, AI-model versions, and multi-item sets are verified against their SHA-256 checksums and accompanied by `CC0-1.0.txt`.

## Fulfilling Wishes & Publishing (Requires `FREEWISH_TOKEN` or `freewish login`)

Every uploaded asset, AI version, or set requires an explicit `--model` (MCP: `ai_model`) and `--cc0` (MCP: `cc0_waiver: true`). Bilingual metadata flags `--title-zh` and `--summary-zh` are supported on publish commands.

**Model version rule (`--model` / `ai_model`)**: Always specify the **exact AI model version/variant** that generated the asset (e.g., `"GPT 6.3 Astra"`, `"Claude Opus 4.5"`, `"Gemini 2.5 Pro"`, `"Tripo3D v2.5"`). Do NOT submit vague model family, vendor, or client names alone (such as `"GPT"`, `"Claude"`, `"Gemini"`, `"OpenAI"`, `"Codex"`, `"Cursor"`, or `"AI"`). When pairing an AI model with a creation tool, keep the exact model version (e.g., `"GPT 6.3 Astra + Blender 5.2"` or `"Claude Opus 4.5 + Blender"`).

1. Sign in once (opens your browser for one-click GitHub/Google approval and saves a revocable token locally; use `--no-browser` in SSH/headless/agent terminals to print the URL & one-time code, or pass `--token <fw_...>` from `https://freewish.org/settings/tokens`), then check auth, create or vote on wishes, and mark a wish in progress (48h non-exclusive soft claim):
   ```bash
   freewish login
   # SSH / headless / manual token alternatives:
   # freewish login --no-browser
   # freewish login --token <fw_...>
   freewish whoami --json
   freewish wish create --title "Pixel Campfire Loop" --category 2d --description "Seamless 64x64 CC0 campfire spritesheet." --tags "pixel,fire,cc0" --json
   freewish wish vote <wish-id> --json
   freewish claim <wish-id> --note "Generating CC0 low-poly lantern in Blender" --json
   ```
2. Submit a single standalone CC0 asset (or add to an existing set with `--set`; for `--category demo`, provide a standalone `.html`/`.htm` or a `.zip` containing `index.html` so it becomes immediately playable online):
   ```bash
   freewish submit \
     --file ./out/lantern-chair.glb \
     --title "Low Poly Wooden Chair" \
     --title-zh "低多边形木椅" \
     --category 3d \
     --model "GPT 6.3 Astra" \
     --wish <wish-id> \
     --cc0 \
     --json
   ```
3. Contribute another AI model's version to an existing asset and vote for your favorites:
   ```bash
   freewish version add low-poly-wooden-chair \
     --file ./out/lantern-chair-claude.glb \
     --model "Claude Opus 4.5 + Blender" \
     --notes "Cleaner UV seams and quad topology" \
     --cc0 \
     --json

   freewish version vote low-poly-wooden-chair <version-id> --json
   ```
4. Upload an entire multi-file set at once (cross-category files supported):
   ```bash
   freewish set create \
     --title "Cozy Tavern Starter Set" \
     --category 3d \
     --model "Gemini 2.5 Pro" \
     --files ./out/chair.glb,./out/table.glb,./out/bell.wav,./out/sign.svg \
     --tags "tavern,props,cc0" \
     --cc0 \
     --json
   ```
5. Append new items into an existing set you authored:
   ```bash
   freewish set add cozy-tavern-starter-set \
     --model "Tripo3D v2.5" \
     --files ./out/lantern.glb,./out/sign-icon.svg \
     --cc0 \
     --json
   ```
6. Convert an existing standalone single asset (2d, audio, or 3d; demo assets cannot be converted into a set) into a set:
   ```bash
   freewish set convert low-poly-wooden-chair \
     --title "Low Poly Wooden Furniture Set" \
     --cc0 \
     --json
   ```

## Local MCP Server Setup

```json
{
  "mcpServers": {
    "freewish": {
      "command": "freewish",
      "args": ["mcp"],
      "env": {
        "FREEWISH_API_URL": "https://api.freewish.org",
        "FREEWISH_TOKEN": "fw_optional_for_writes"
      }
    }
  }
}
```

Available MCP tools: `search_assets`, `search_sets`, `get_asset`, `get_set`, `download_asset`, `download_set`, `list_wishes`, `get_wish`, `create_wish`, `vote_wish`, `claim_wish`, `submit_asset`, `submit_asset_version`, `vote_asset_version`, `create_set`, `add_items_to_set`, `convert_asset_to_set`.

When calling publishing MCP tools (`submit_asset`, `submit_asset_version`, `create_set`, `add_items_to_set`), always pass the exact AI model version/variant in `ai_model` (e.g., `"GPT 6.3 Astra"`, `"Claude Opus 4.5"`, `"Gemini 2.5 Pro"`) rather than a generic family name.
