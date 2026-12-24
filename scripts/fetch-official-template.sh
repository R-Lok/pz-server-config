#!/usr/bin/env bash
set -euo pipefail

STEAM_APP_ID="380870"
STEAMCMD_URL="https://steamcdn-a.akamaihd.net/client/installer/steamcmd_linux.tar.gz"
BRANCH="public"
FORCE="false"
SKIP_DISK_CLEANUP="false"
TIMEOUT_SECONDS="240"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
OUT_INI="$REPO_ROOT/src/data/servertest.ini"
OUT_SANDBOX="$REPO_ROOT/src/data/servertest_SandboxVars.lua"
OUT_TRANSLATIONS="$REPO_ROOT/src/data/sandbox-translations.json"
OUT_META="$REPO_ROOT/src/data/template-meta.json"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --branch)
      BRANCH="$2"
      shift 2
      ;;
    --force)
      FORCE="true"
      shift
      ;;
    --skip-disk-cleanup)
      SKIP_DISK_CLEANUP="true"
      shift
      ;;
    *)
      echo "Unknown option: $1" >&2
      echo "Usage: $0 [--branch <name>] [--force] [--skip-disk-cleanup]" >&2
      exit 1
      ;;
  esac
done

WORK_DIR="$(mktemp -d "${TMPDIR:-/tmp}/pz-official-template.XXXXXX")"
STEAMCMD_DIR="$WORK_DIR/steamcmd"
PZ_DIR="$WORK_DIR/pz-server"
CACHE_DIR="$WORK_DIR/zomboid-cache"
SERVER_LOG="$WORK_DIR/server.log"
SERVER_PID=""

stop_server() {
  if [[ -n "$SERVER_PID" ]]; then
    kill -TERM -- "-$SERVER_PID" 2>/dev/null || true
    sleep 2
    kill -KILL -- "-$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
    SERVER_PID=""
  fi
}

cleanup() {
  stop_server
  if [[ "$SKIP_DISK_CLEANUP" != "true" && -d "$WORK_DIR" ]]; then
    rm -rf "$WORK_DIR"
  fi
}
trap cleanup EXIT

if command -v steamcmd >/dev/null 2>&1; then
  STEAMCMD_BIN="$(command -v steamcmd)"
else
  echo "Downloading official Valve SteamCMD installer..."
  mkdir -p "$STEAMCMD_DIR"
  curl -fsSL "$STEAMCMD_URL" | tar -xz -C "$STEAMCMD_DIR"
  STEAMCMD_BIN="$STEAMCMD_DIR/steamcmd.sh"
  "$STEAMCMD_BIN" +quit >/dev/null 2>&1 || true
fi

echo "Checking official Steam App ID $STEAM_APP_ID metadata (branch: $BRANCH)..."
APP_INFO_OUT="$WORK_DIR/app_info.vdf"
"$STEAMCMD_BIN" +login anonymous +app_info_update 1 +app_info_print "$STEAM_APP_ID" +app_info_print "$STEAM_APP_ID" +quit >"$APP_INFO_OUT" || true

BUILD_JSON="$(node "$SCRIPT_DIR/parse-vdf-buildid.mjs" --branch "$BRANCH" "$APP_INFO_OUT")"
BUILD_ID="$(node -e 'const d = JSON.parse(process.argv[1]); console.log(d.buildId);' "$BUILD_JSON")"
TIME_UPDATED="$(node -e 'const d = JSON.parse(process.argv[1]); console.log(d.timeUpdated ?? "");' "$BUILD_JSON")"

echo "Official Steam buildId=$BUILD_ID (branch=$BRANCH, timeUpdated=${TIME_UPDATED:-unknown})"

if [[ "$FORCE" != "true" && -f "$OUT_META" && -s "$OUT_INI" && -s "$OUT_SANDBOX" ]]; then
  CURRENT_MATCH="$(node -e '
    const fs = require("node:fs");
    const meta = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
    const match = meta.status === "populated" && meta.branch === process.argv[2] && String(meta.buildId) === String(process.argv[3]);
    console.log(match ? "yes" : "no");
  ' "$OUT_META" "$BRANCH" "$BUILD_ID")"
  if [[ "$CURRENT_MATCH" == "yes" ]]; then
    echo "Templates are already up to date for branch=$BRANCH buildId=$BUILD_ID. Skipping download."
    exit 0
  fi
fi

echo "Installing official Project Zomboid Dedicated Server (App ID $STEAM_APP_ID, branch: $BRANCH)..."
mkdir -p "$PZ_DIR" "$CACHE_DIR"

UPDATE_ARGS=(+force_install_dir "$PZ_DIR" +login anonymous +app_update "$STEAM_APP_ID")
if [[ "$BRANCH" != "public" ]]; then
  UPDATE_ARGS+=(-beta "$BRANCH")
fi
UPDATE_ARGS+=(validate +quit)

"$STEAMCMD_BIN" "${UPDATE_ARGS[@]}"

if [[ ! -x "$PZ_DIR/start-server.sh" ]]; then
  echo "Expected executable $PZ_DIR/start-server.sh was not found." >&2
  exit 1
fi

echo "Booting official server to generate clean default servertest.ini and servertest_SandboxVars.lua..."
EPHEMERAL_ADMIN_PW="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(12).toString("hex"))')"
LC_ALL=C.UTF-8 LANG=C.UTF-8 setsid \
  "$PZ_DIR/start-server.sh" \
  -servername servertest \
  -adminpassword "$EPHEMERAL_ADMIN_PW" \
  -cachedir="$CACHE_DIR" \
  </dev/null >"$SERVER_LOG" 2>&1 &
SERVER_PID=$!

INI_PATH="$CACHE_DIR/Server/servertest.ini"
SANDBOX_PATH="$CACHE_DIR/Server/servertest_SandboxVars.lua"
ELAPSED=0
STABLE_SECONDS=0
LAST_SIZE=-1

while (( ELAPSED < TIMEOUT_SECONDS )); do
  if [[ -s "$INI_PATH" && -s "$SANDBOX_PATH" ]]; then
    INI_SIZE="$(wc -c < "$INI_PATH")"
    SANDBOX_SIZE="$(wc -c < "$SANDBOX_PATH")"
    CUR_SIZE=$((INI_SIZE + SANDBOX_SIZE))
    if [[ "$CUR_SIZE" -eq "$LAST_SIZE" && "$CUR_SIZE" -gt 0 ]]; then
      STABLE_SECONDS=$((STABLE_SECONDS + 1))
      if (( STABLE_SECONDS >= 5 )); then
        echo "Detected stable servertest.ini ($INI_SIZE bytes) and servertest_SandboxVars.lua ($SANDBOX_SIZE bytes) after ${ELAPSED}s."
        break
      fi
    else
      LAST_SIZE="$CUR_SIZE"
      STABLE_SECONDS=0
    fi
  fi

  if ! kill -0 "$SERVER_PID" 2>/dev/null; then
    if [[ -s "$INI_PATH" && -s "$SANDBOX_PATH" ]]; then
      break
    fi
    echo "Server exited unexpectedly before generating servertest.ini and servertest_SandboxVars.lua." >&2
    tail -n 80 "$SERVER_LOG" >&2 || true
    exit 1
  fi

  sleep 1
  ELAPSED=$((ELAPSED + 1))
done

stop_server

if [[ ! -s "$INI_PATH" || ! -s "$SANDBOX_PATH" ]]; then
  echo "Timed out after ${TIMEOUT_SECONDS}s waiting for $INI_PATH and $SANDBOX_PATH" >&2
  tail -n 80 "$SERVER_LOG" >&2 || true
  exit 1
fi

TRANSLATIONS_PATH=""
if [[ -s "$PZ_DIR/media/lua/shared/Translate/EN/Sandbox.json" ]]; then
  TRANSLATIONS_PATH="$PZ_DIR/media/lua/shared/Translate/EN/Sandbox.json"
elif [[ -s "$PZ_DIR/media/lua/shared/Translate/EN/Sandbox_EN.txt" ]]; then
  TRANSLATIONS_PATH="$PZ_DIR/media/lua/shared/Translate/EN/Sandbox_EN.txt"
fi

NORM_ARGS=(
  --input "$INI_PATH"
  --out-ini "$OUT_INI"
  --sandbox-input "$SANDBOX_PATH"
  --out-sandbox "$OUT_SANDBOX"
  --out-meta "$OUT_META"
  --branch "$BRANCH"
  --build-id "$BUILD_ID"
)
if [[ -n "$TRANSLATIONS_PATH" ]]; then
  echo "Found official Sandbox translations at $TRANSLATIONS_PATH"
  NORM_ARGS+=(--sandbox-translations "$TRANSLATIONS_PATH" --out-translations "$OUT_TRANSLATIONS")
fi
if [[ -n "$TIME_UPDATED" ]]; then
  NORM_ARGS+=(--time-updated "$TIME_UPDATED")
fi

node "$SCRIPT_DIR/normalize-template.mjs" "${NORM_ARGS[@]}"
