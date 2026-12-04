#!/bin/sh
# Builds dist/ and packages it into a signed .wgt with the Tizen CLI.
#
#   npm run package                     uses the active signing profile
#   TIZEN_PROFILE=myprofile npm run package
#   TIZEN_CLI=/path/to/tizen npm run package
#
# The Tizen CLI ships with Tizen Studio (tools/ide/bin/tizen). If it isn't on
# your PATH, set TIZEN_CLI. Alternatively open dist/ in the Tizen VS Code
# extension and build from there (dist/tizen_web_project.yaml is generated).
set -e
cd "$(dirname "$0")/.."

TIZEN="${TIZEN_CLI:-tizen}"
if ! command -v "$TIZEN" >/dev/null 2>&1; then
  echo "Tizen CLI not found. Set TIZEN_CLI=/path/to/tizen, or open dist/ in the Tizen VS Code extension." >&2
  exit 1
fi

node scripts/build.mjs "$@"

"$TIZEN" build-web -- dist
if [ -n "$TIZEN_PROFILE" ]; then
  "$TIZEN" package -t wgt -s "$TIZEN_PROFILE" -- dist/.buildResult
else
  "$TIZEN" package -t wgt -- dist/.buildResult
fi
echo "Package written to dist/.buildResult/"
