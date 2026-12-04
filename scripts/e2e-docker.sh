#!/bin/sh
# Runs the browser tests in the official Playwright image, for machines without browser libraries.
# The container has no network at all, which also proves that the exported file works offline.
set -eu
cd "$(dirname "$0")/.."
version=$(node -p "require('@playwright/test/package.json').version")
exec docker run --rm --network none --ipc=host --user "$(id -u):$(id -g)" -e HOME=/tmp \
  -v "$PWD:$PWD" -w "$PWD" "mcr.microsoft.com/playwright:v$version-noble" \
  node node_modules/@playwright/test/cli.js test "$@"
