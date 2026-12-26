#!/bin/sh
# CodeGuard CLI installer — copies the stdlib-only Python scanner to
# ~/.local/bin/codeguard. No dependencies, no network, nothing downloaded.
set -eu

SRC_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
DEST_DIR="${CODEGUARD_INSTALL_DIR:-$HOME/.local/bin}"

if ! command -v python3 >/dev/null 2>&1; then
  echo "error: python3 (3.10+) is required but was not found." >&2
  exit 1
fi
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)' || {
  echo "error: python3 3.10 or newer is required." >&2
  exit 1
}

mkdir -p "$DEST_DIR"
cp "$SRC_DIR/cli/codeguard.py" "$DEST_DIR/codeguard"
chmod +x "$DEST_DIR/codeguard"
echo "Installed: $DEST_DIR/codeguard"
case ":$PATH:" in
  *":$DEST_DIR:"*) echo "Run it:  codeguard --help" ;;
  *) echo "Note: $DEST_DIR is not on your PATH. Add it, or run $DEST_DIR/codeguard" ;;
esac
