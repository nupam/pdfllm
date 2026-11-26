#!/bin/bash
# Stage a self-contained copy for TinyEMU's 9p file-list builder.
set -eu
bits=$1
dest=$2
repo=$(cd "$(dirname "$0")" && pwd)
rev=$(git -C "$repo/vendor/tinyllamas" rev-parse HEAD)
mkdir -p "$dest"
cp -RL "$repo/resources/." "$dest/"
(
  cd "$dest"
  for name in stories260K.bin tok512.bin; do
    if head -c 50 "$name" | grep -q '^version https://git-lfs.github.com/spec/v1'; then
      curl --fail --location --retry 2 \
        "https://huggingface.co/karpathy/tinyllamas/resolve/$rev/stories260K/$name" -o "$name"
    fi
  done
  shasum -a 256 -c SHA256SUMS
)
src_rev=350e04fe35433e6d2941dce5a1f53308f87058eb
cache="$repo/build/llama2.c-$src_rev"
mkdir -p "$cache"
for name in run.c LICENSE; do
  if [ ! -s "$cache/$name" ]; then
    curl --fail --location --retry 2 "https://raw.githubusercontent.com/karpathy/llama2.c/$src_rev/$name" -o "$cache/$name.tmp"
    mv "$cache/$name.tmp" "$cache/$name"
  fi
done
(cd "$cache" && echo '9c4f2d5c6ae01b71726d1cc37530d71e60bff0ec7cc012565f16a43c1ca658bd  run.c' | shasum -a 256 -c -)
python3 -m ziglang cc -target "riscv$bits-linux-musl" -mcpu="generic_rv$bits+m+a+f+d+c" \
  -I"$cache" -O2 -static -s "$repo/story.c" -lm -o "$dest/run"
cp "$cache/LICENSE" "$dest/llama2.c-LICENSE"
printf 'Model: karpathy/tinyllamas@%s\nRunner: karpathy/llama2.c@%s\nTarget: riscv%s-linux-musl\n' \
  "$rev" "$src_rev" "$bits" > "$dest/SOURCES"
# Include additional files placed in resources/ alongside the pinned model inputs.
(cd "$dest" && find . -type f ! -path './SHA256SUMS' -print0 | LC_ALL=C sort -z | xargs -0 shasum -a 256 > SHA256SUMS)
