# Project Zomboid Server Config

Static, client-side webapp for editing a Project Zomboid multiplayer server settings file (`servertest.ini`) with one-click copy and download. Runs with zero backend.

## Features

- Parses official Project Zomboid `.ini` files (Build 41 and Build 42 comment formats), extracting bounds, inline enum options, descriptions, and list separators.
- Categorizes keys automatically and places any newly added Steam keys under **Other** with inferred input controls.
- Validates integer/float ranges, boolean flags, and enum choices live.
- Supports importing an existing `.ini` via file upload, drag-and-drop, or paste.
- Live `.ini` output preview with modified-line highlighting, comment toggle, custom filename, clipboard copy, and file download.

## Official-Only Template Policy

Bundled defaults in `src/data/servertest.ini` are sourced exclusively from Valve's official SteamCMD installer (`https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz`) connecting directly to Steam App ID `380870` (The Indie Stone's official Project Zomboid Dedicated Server) and booting `./start-server.sh` to generate `servertest.ini`.

Until the sync workflow or script runs, `src/data/servertest.ini` stays empty (`status: "unpopulated"` in `src/data/template-meta.json`) and the app prompts you to upload or paste your own official `servertest.ini`.

### Sync the official template via GitHub Actions

1. Open **Actions** > **Update Official PZ Template** (`.github/workflows/update-template.yml`).
2. Click **Run workflow** (choose `public` or a beta branch like `unstable`, plus optional `force`).
3. The workflow downloads Valve SteamCMD, fetches App ID `380870`, generates `servertest.ini`, normalizes volatile per-boot fields (`ResetID`, `ServerPlayerID`, `Seed`, `RCONPassword`), runs tests and build, and opens a pull request if the template changed.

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
