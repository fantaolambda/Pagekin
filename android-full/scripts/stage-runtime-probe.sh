#!/usr/bin/env bash
set -euo pipefail
root=android-full/runtime-probe
archive="$(mktemp)"
extract="$(mktemp -d)"
trap 'rm -f "$archive"; rm -rf "$extract"' EXIT
curl --fail --location --retry 3 --output "$archive" 'https://github.com/fogtape/nodejs-mobile/releases/download/v24.22.1-0/nodejs-mobile-android-24.22.1-0.zip'
echo "d6fd9f610fe5d81fede8f0d400c5a62723247725a19831835f15abf4f0604250  $archive" | sha256sum --check
unzip -q "$archive" -d "$extract"
header="$(find "$extract" -path '*/include/node/node.h' -type f -print -quit)"
test -n "$header"
mkdir -p "$root/app/libnode"
cp -r "$(dirname "$(dirname "$(dirname "$header")")")/include" "$root/app/libnode/"
for abi in arm64-v8a x86_64; do
  library="$(find "$extract" -path "*/$abi/libnode.so" -type f -print -quit)"
  test -n "$library"
  mkdir -p "$root/app/libnode/bin/$abi"
  cp "$library" "$root/app/libnode/bin/$abi/"
done
assets="$root/app/src/main/assets/runtime"
mkdir -p "$assets/android-full/tests" "$assets/android-full/runtime"
cp "$root/device-test.mjs" "$assets/"
cp android-full/runtime/sqlite-compat.cjs "$assets/android-full/runtime/"
cp android-full/tests/{run-schema-test.mjs,electron-migration-stub.mjs,original-schema-test.bundle.mjs} "$assets/android-full/tests/"
cp android-full/tests/{run-controller-test.mjs,controller-host-test.bundle.mjs} "$assets/android-full/tests/"
cp android-full/runtime-probe/controller-host.bundle.mjs "$assets/"
cp android-full/tests/{run-project-knowledge-test.mjs,project-knowledge-test.bundle.mjs} "$assets/android-full/tests/"
cp android-full/tests/{run-project-controller-test.mjs,project-controller-test.bundle.mjs,project-sqlite-worker.js,project-sqlite-worker.bundle.mjs} "$assets/android-full/tests/"
cp android-full/runtime/apache-arrow.cjs "$assets/android-full/runtime/"
printf '{"type":"module"}\n' > "$assets/package.json"
cp android-full/runtime-probe/renderer-host.bundle.mjs "$assets/"
cp android-full/tests/{project-sqlite-worker.js,project-sqlite-worker.bundle.mjs} "$assets/"
node android-full/scripts/stage-original-renderer.mjs
