#!/usr/bin/env bash
set -euo pipefail

TARGET_DIR="${1:-$HOME/.gemini/config/plugins/thinking-viewer}"
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: Node.js (>= 20.19) is required." >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "Error: npm is required." >&2
  exit 1
fi

echo "Installing thinking-viewer from: $REPO_ROOT"
echo "Target plugin directory: $TARGET_DIR"

mkdir -p "$TARGET_DIR"

for item in \
  ".github" ".gitignore" "LICENSE" "README.md" \
  "package.json" "package-lock.json" "tsconfig.json" "vite.config.ts" \
  "plugin.json" "mcp_config.json" "hooks.json" \
  "assets" "rules" "skills" "scripts" "src" "tests" "dist"
do
  if [ -e "$REPO_ROOT/$item" ]; then
    rm -rf "$TARGET_DIR/$item"
    cp -R "$REPO_ROOT/$item" "$TARGET_DIR/$item"
  fi
done

cd "$TARGET_DIR"
npm install --omit=dev

echo ""
echo "Installation complete!"
echo "1. Restart or refresh the 'thinking-viewer' plugin / 'viewer' MCP server in Antigravity."
echo "2. Existing local cache/ (API keys & topic history) was preserved if present."
