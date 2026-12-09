#!/bin/bash
set -e; t=$(mktemp -d)
gltf-transform resize --width 1024 --height 1024 "$1" $t/a.glb >/dev/null
gltf-transform resample $t/a.glb $t/b.glb >/dev/null
gltf-transform prune $t/b.glb $t/c.glb >/dev/null
gltf-transform webp --quality 82 $t/c.glb "$2" >/dev/null
ls -la "$2"
