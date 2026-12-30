#!/usr/bin/env bash
set -eu
mkdir -p public
cp scripts/manifest.webmanifest scripts/icon.svg scripts/icon-*.png scripts/NOTICE.txt public/
base=https://raw.githubusercontent.com/jkindrix/japanese-language-data/04014e06019fc9d4af76e6dbb64ec709fe863c4d/data
get(){ if [ ! -s "$2" ]; then curl -fLsS --retry 2 "$1" -o "$2.part" && mv "$2.part" "$2"; fi; echo "$3  $2" | sha256sum -c -; }
get "$base/core/words.json" /tmp/words.json b051f32e42d2c2702378354d2defcfe52ad0cdeb00fa2c5d608df69ad942c09e
get "$base/cross-refs/word-relations.json" /tmp/relations a1b60e87abcf1bc08ecd3f33d839319b2412ed6a53da123e5470fe63f5fe23d9
get "$base/enrichment/frequency-web.json" /tmp/freq 70f7462ffbb0b1dcd9c0fa5069913a48f0189fe8c444cd2d6b2a6a160e678cd5
get 'https://github.com/scriptin/jmdict-simplified/releases/download/3.6.2%2B20260406125001/jmdict-examples-eng-3.6.2+20260406125001.json.tgz' /tmp/j.tgz 2c4be6ecc6ac433280ef3783820fd10ddc2263def932148a14ebff5275d3feff
sig=https://huggingface.co/raonigabriel/siglip2-base-patch32-256-static-w8a8/resolve/bb80898d7d1a3de341d50ba53447a86dff99d688
get "https://media.githubusercontent.com/media/opencv/opencv_zoo/48b10fa505aeb51fbd127fc60a5c660040e823b7/models/object_detection_nanodet/object_detection_nanodet_2022nov.onnx" public/nanodet.onnx 4b82da9944b88577175ee23a459dce2e26e6e4be573def65b1055dc2d9720186
get "$sig/onnx/vision_model_static.onnx" public/image.onnx 621d57ff769e21d1efc23017e72f4a094f8671cdadfdd702212df30166efbd4a
get "$sig/onnx/text_model_static.onnx" /tmp/text_model_static.onnx e7ea948fb8cd3652f07b030975c3af5c1650c8ac445fc8be2efe8b469744055b
get "$sig/tokenizer.json" /tmp/tokenizer.json cb9140fae3ac5122c972d37adf83e1248471a38147ad76f8215c8872c6fd8322
curl -fLsS https://www.apache.org/licenses/LICENSE-2.0.txt -o public/APACHE-2.0.txt
curl -fLsS https://raw.githubusercontent.com/microsoft/onnxruntime/v1.23.2/LICENSE -o public/ORT-LICENSE.txt
python3 scripts/project.py
python3 scripts/policy.py
python3 scripts/model.py
python3 scripts/embed.py
npm ci
npm run build
npm test
