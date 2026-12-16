#!/usr/bin/env bash
# Install the actual tarball in a clean consumer, using that project's peers.
set -euo pipefail

case "${1:-}" in
  24) release=24.2.9 ;;
  25) release=25.0.9 ;;
  26) release=26.0.2 ;;
  *) echo "Usage: $0 24|25|26" >&2; exit 2 ;;
esac
if [[ $1 == 26 ]]; then
  peers=(@semantic-release/core@1.0.0 @semantic-release/commit-analyzer@14.0.0
         @semantic-release/exec@8.0.0 @semantic-release/github@13.0.0
         @semantic-release/release-notes-generator@15.0.1
         conventional-changelog-conventionalcommits@10.4.1)
else
  peers=(@semantic-release/commit-analyzer@13.0.1 @semantic-release/exec@7.1.0
         @semantic-release/github@12.0.11 @semantic-release/release-notes-generator@14.1.1
         conventional-changelog-conventionalcommits@9.3.1)
fi

consumer=$(mktemp -d)
cleanup() {
  node -e 'require("node:fs").rmSync(process.argv[1], {recursive: true, force: true})' "$consumer"
}
trap cleanup EXIT
tarball=$(npm pack --silent --ignore-scripts --pack-destination "$consumer")
cp test/release-notes.test.cjs "$consumer/"
cd "$consumer"
echo '{"name":"example-consumer","private":true}' > package.json
npm install --ignore-scripts --no-audit --no-fund "./$tarball" "semantic-release@$release" "${peers[@]}"
npm ls --depth=0
TEST_PACKED_CONFIG=1 node --test
