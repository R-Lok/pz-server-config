# Project Zomboid Server Config

Static, client-side webapp for editing both Project Zomboid multiplayer configuration files with one-click copy and download. Runs with zero backend.

- **World Settings (`<serverName>_SandboxVars.lua`)** (default tab): zombie population, zombie lore, infection transmission, loot rarity, day length, weather, vehicles, and XP multipliers.
- **Server Settings (`<serverName>.ini`)**: slots, PvP, safehouses, chat/voice, mods, networking, backups, anti-cheat, RCON, Discord, and Steam settings.

## Features

- Unified editor backed by two format codecs (`SandboxVars.lua` nested Lua tables and `.ini` key-value files) with independent per-tab state and a shared server filename.
- Parses official Build 41 and Build 42 comment metadata (numeric bounds, locale comma decimals, numbered enum choices, list separators, and official Steam `Sandbox.json` / `Sandbox_EN.txt` translations).
- Preserves read-only schema fields like `VERSION` verbatim while round-tripping unmodified files byte-for-byte.
- Auto-detects `.lua` vs `.ini` when importing via file upload, drag-and-drop, or paste, and switches to the matching tab automatically.
- Save, load, update, rename, and delete named configuration profiles locally in your browser's `localStorage`, tracking overrides across both World Settings and Server Settings alongside the server filename.
- Live output preview with exact modified-line highlighting (including nested Lua table disambiguation), comment toggle, clipboard copy, and file download.

## Official-Only Template Policy

Bundled defaults in `src/data/` (`servertest_SandboxVars.lua`, `servertest.ini`, and `sandbox-translations.json`) are sourced exclusively from Valve's official SteamCMD installer (`https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz`) connecting directly to Steam App ID `380870` (The Indie Stone's official Project Zomboid Dedicated Server) and booting `./start-server.sh`.

If a bundled template file is unpopulated (empty), the app prompts you to upload, drag-and-drop, or paste your own official file until the sync workflow runs.

### Sync official templates via GitHub Actions

1. Open **Actions** > **Update Official PZ Template** (`.github/workflows/update-template.yml`).
2. Click **Run workflow** (choose `public` or a beta branch like `unstable`, plus optional `force`).
3. The workflow downloads Valve SteamCMD, fetches App ID `380870`, boots `./start-server.sh` to generate both `servertest_SandboxVars.lua` and `servertest.ini`, extracts official EN Sandbox translations, normalizes volatile per-boot `.ini` fields (`ResetID`, `ServerPlayerID`, `Seed`, `RCONPassword`), runs tests and build, and opens a pull request if any template changed.

The workflow also runs automatically every Monday at `06:00 UTC`.

### Sync locally on Linux (with 32-bit SteamCMD support)

```bash
./scripts/fetch-official-template.sh
# Optional flags:
# ./scripts/fetch-official-template.sh --branch unstable --force
```

## Development

```bash
npm install
npm run dev
npm test
npm run build
```

`npm run build` outputs a self-contained static site into `dist/` (`base: './'`) ready for GitHub Pages (`.github/workflows/deploy-pages.yml`) or any static host.
