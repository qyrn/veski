#!/usr/bin/env bash
set -euo pipefail

project_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$project_dir"

version="$(node -p 'require("./package.json").version')"
name="veski-${version}-linux"
release_dir="dist/release"
stage="${release_dir}/${name}"

pnpm build
rm -rf "$stage" "${release_dir}/${name}.tar.gz"
mkdir -p "$stage/server" "$stage/lib" "$stage/scripts"

cp -r dist/chrome-mv3 "$stage/extension"
find server lib -maxdepth 1 -name '*.ts' ! -name '*.test.ts' -exec cp --parents {} "$stage" \;
cp scripts/install-service.sh "$stage/scripts/"
cp LICENSE README.md "$stage/"
printf '{\n  "name": "veski-server",\n  "version": "%s",\n  "private": true,\n  "type": "module"\n}\n' "$version" > "$stage/package.json"

tar -czf "${release_dir}/${name}.tar.gz" -C "$release_dir" "$name"
echo "${release_dir}/${name}.tar.gz"
