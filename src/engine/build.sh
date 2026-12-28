#!/usr/bin/env bash
# Builds remesh.mjs and remesh.wasm here: pmp-library (MIT) at a pinned commit, with pmp-remesh.patch, compiled in double
# precision with C++ exceptions kept. The patch is Remesh Studio's (the thin-wall guard, a progress hook, locks for kept
# points and corners, and the runaway caps), plus the speed-ups of 1.23.6 and the smaller memory of 1.23.9 (arrays grown
# and shrunk in place, no copy of the mesh), neither of which changes the result: 1.23.8's guard holds the quick search for
# the nearest triangle to pmp's own answer (src/lib/samebits.test.ts). Two triangles back to back are never split (1.23.8,
# from Remesh Studio 1.14.3; src/lib/pairs.test.ts).
# Needs Emscripten (em++, emcmake), CMake and git. The built files are committed, so `npm run dev` needs only Node.
# Usage: src/engine/build.sh [work folder, .engine-build unless given]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
work="${1:-$here/../../.engine-build}"
PMP_COMMIT=6221d8f531a9b32893a4f4079c96702471334503
mkdir -p "$work" && cd "$work"
if [ ! -d pmp-library ]; then git clone --quiet https://github.com/pmp-library/pmp-library.git; fi
( cd pmp-library && git checkout --quiet "$PMP_COMMIT" && git checkout --quiet -- . && git apply "$here/pmp-remesh.patch" )
emcmake cmake -S pmp-library -B pmp -DCMAKE_BUILD_TYPE=Release -DPMP_BUILD_EXAMPLES=OFF -DPMP_BUILD_VIEWERS=OFF \
  -DPMP_BUILD_TESTS=OFF -DPMP_INSTALL=OFF -DPMP_STRICT_COMPILATION=OFF -DPMP_SCALAR_TYPE=64 > cmake.log 2>&1
cmake --build pmp -j 8 > make.log 2>&1
em++ -O3 -std=c++20 -fexceptions -DPMP_SCALAR_TYPE_64 -I pmp-library/src -I pmp-library/external/eigen-5.0.1 \
  "$here/remesh.cpp" pmp/libpmp.a -o "$here/remesh.mjs" \
  -sMODULARIZE=1 -sEXPORT_ES6=1 -sEXPORT_NAME=createRemeshEngine -sENVIRONMENT=worker,node \
  -sALLOW_MEMORY_GROWTH=1 -sMAXIMUM_MEMORY=2GB -sSTACK_SIZE=5MB \
  -sEXPORTED_FUNCTIONS=_malloc,_free -sEXPORTED_RUNTIME_METHODS=HEAPF64,HEAPU32,HEAP32,HEAPU8,UTF8ToString
cp pmp-library/LICENSE.txt "$here/LICENSE-pmp-library.txt"
ls -l "$here"
