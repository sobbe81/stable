#!/bin/sh
set -eu
source_dir="${HALL_OUTPUT:-/tmp/lindangen-bake}"
if [ "${LIGHTING:-day}" = evening ]; then
  cwebp -quiet -q 93 -m 6 "$source_dir/light.png" -o assets/materials/evening.webp
  exit
fi
node_modules/.bin/gltfpack -i "$source_dir/arena.glb" -o assets/models/arena.glb -kv -kn -km -cc -ce ext -vpf -vtf
cwebp -quiet -q 95 -m 6 "$source_dir/light.png" -o assets/materials/light.webp
