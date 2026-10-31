#!/bin/sh
# Ad Library test — sends Facebook the same requests as the server collector and prints the answers.
#   sh tools/adlib-test.sh "real estate" BD
#   PROXY="http://user:pass@host:port" sh tools/adlib-test.sh "real estate" BD     (through a proxy)
# Runs in the app's own image (Node + undici), so nothing has to be installed.
# The full answers are saved in tools/adlib-test-out/.
cd "$(dirname "$0")" || exit 1
mkdir -p adlib-test-out
docker run --rm \
  -e PROXY="${PROXY:-}" -e OUT_NAME="$PWD/adlib-test-out" \
  -v "$PWD/adlib-test.mjs:/app/server/adlib-test.mjs:ro" \
  -v "$PWD/adlib-test-out:/out" \
  -w /app/server --entrypoint node \
  fb-ad-lead-finder-app:latest adlib-test.mjs "${1:-real estate}" "${2:-BD}"
