#!/usr/bin/env bash
set -eu
: "${KG:?Set KG to your yomu-data/linguistic-graph/v2 checkout}"
mkdir -p public
cp scripts/manifest.webmanifest scripts/icon.svg scripts/NOTICE.txt public/
base=https://raw.githubusercontent.com/jkindrix/japanese-language-data/04014e06019fc9d4af76e6dbb64ec709fe863c4d/data
get(){ if [ ! -s "$2" ]; then curl -fLsS --retry 2 "$1" -o "$2.part" && mv "$2.part" "$2"; fi; }
get "$base/core/words.json" /tmp/words.json
get "$base/cross-refs/word-relations.json" /tmp/relations
get "$base/enrichment/frequency-web.json" /tmp/freq
get 'https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20260406125001/jmdict-examples-eng-3.6.2+20260406125001.json.tgz' /tmp/j.tgz
apple=https://huggingface.co/apple/MobileCLIP2-S0/resolve/3136ea51c8ed56b9f9abfab04cb816735aaad6cb
get "$apple/LICENSE" public/APPLE-LICENSE.txt
get https://raw.githubusercontent.com/microsoft/onnxruntime/v1.23.2/LICENSE public/ORT-LICENSE.txt
get "$apple/mobileclip2_s0.pt" /tmp/s0.pt
python scripts/policy.py "$@"
python scripts/model.py
python scripts/embed.py
npm ci
npm run build
npm test
