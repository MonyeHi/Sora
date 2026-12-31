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
# Offline English voice fallback: Piper en_US-ljspeech-medium (public
# domain LJ Speech dataset, trained from scratch), int8-quantized by
# sherpa-onnx, plus its English lexicon
# for phonemization. Only the model, config and model card are shipped;
# the tarball's eSpeak data is not used.
get "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-en_US-ljspeech-medium-int8.tar.bz2" /tmp/english-tts.tar.bz2 24dc3bd77dd48c291e52c297878d3437c9492f245d823d7f6a06c4bbb67f4b6b
tar -xjf /tmp/english-tts.tar.bz2 -C /tmp vits-piper-en_US-ljspeech-medium-int8/en_US-ljspeech-medium.onnx vits-piper-en_US-ljspeech-medium-int8/en_US-ljspeech-medium.onnx.json vits-piper-en_US-ljspeech-medium-int8/MODEL_CARD
cp /tmp/vits-piper-en_US-ljspeech-medium-int8/en_US-ljspeech-medium.onnx public/english-tts.onnx
cp /tmp/vits-piper-en_US-ljspeech-medium-int8/en_US-ljspeech-medium.onnx.json public/english-tts.json
cp /tmp/vits-piper-en_US-ljspeech-medium-int8/MODEL_CARD public/english-tts-MODEL_CARD.txt
echo "206a8403baad4df7642156918a6ebe205798290d82f24d0d0119d7afa8a2738e  public/english-tts.onnx" | sha256sum -c -
get "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/lexicon-en-us.txt" public/english-lexicon.txt 8b67ae549a465eee78f92ecb74644ad90c3c58ce65f19c68baf85878a10ef73a
curl -fLsS https://www.apache.org/licenses/LICENSE-2.0.txt -o public/APACHE-2.0.txt
curl -fLsS https://raw.githubusercontent.com/microsoft/onnxruntime/v1.23.2/LICENSE -o public/ORT-LICENSE.txt
get "https://cdn.jsdelivr.net/npm/@fontsource-variable/dm-sans@5.2.8/files/dm-sans-latin-wght-normal.woff2" public/dm-sans.woff2 9fea608a947e67020c33cad9a6fe3d60c54119dfb8cff87768a8117a15ed7543
get "https://cdn.jsdelivr.net/npm/@fontsource-variable/dm-sans@5.2.8/LICENSE" public/DM-Sans.txt 6fbd040a29c2037a765dfb9f2561e9965b5c95c6dcb5dce516089d63d5f17af7
voice_dir=$(mktemp -d)
trap 'rm -rf "$voice_dir"' EXIT
get "https://anchpop.github.io/lexide/pizza/v37/runtime.js" "$voice_dir/runtime.js" c1f77546cea65db44efe54f2b2fe050b98769fa9b151175d2e29375d6431e695
get "https://anchpop.github.io/lexide/pizza/v37/runtime_bg.wasm" "$voice_dir/runtime_bg.wasm" 660a2a1ee443884795252a1adec3786ced97ac04e191704e19a5b56d783e419f
get "https://anchpop.github.io/lexide/pizza/v37/frontend-jpn.js" "$voice_dir/frontend-jpn.js" 127a56f78f5b7e3ef8523bb62f5fdb953d7b90d3525c8223043cedac7fb44332
get "https://anchpop.github.io/lexide/pizza/v37/frontend-jpn_bg.wasm" "$voice_dir/frontend-jpn_bg.wasm" 98c1f0c262a26879f5ef42ca5e36f76c0a20ed12c8b60117ea9893dd26065e1c
get "https://anchpop.github.io/lexide/pizza/v37/frontend-notices.txt" "public/frontend-notices.txt" 45a32942c8d3cbfe8aa186d138785e63a079888a4e55264799309dcd070147a6
get "https://voices.yap.town/148c8ba70d4d262c769c505a8e9784bc530539e6863bbf6d94d5efb3bb6826e4.safetensors" "$voice_dir/jp.bin" 148c8ba70d4d262c769c505a8e9784bc530539e6863bbf6d94d5efb3bb6826e4
get "https://images.metmuseum.org/CRDImages/as/web-large/DP141062.jpg" "public/fuji.jpg" ee04fb1878bf135a31cd5afaf58c0c7ca67fca03c58ab60a7494b175a804c297
python3 scripts/project.py
python3 scripts/english.py
python3 scripts/voice.py "$voice_dir" &
voice_pid=$!
python3 scripts/policy.py
python3 scripts/model.py
python3 scripts/embed.py
OPENBLAS_NUM_THREADS=1 python3 scripts/neighbors.py
npm ci
wait "$voice_pid"
mkdir "$voice_dir/examples"
cp "$voice_dir"/*.js "$voice_dir"/*.wasm "$voice_dir/jp.bin" "$voice_dir/examples/"
node scripts/examples.mjs "$voice_dir/examples"
python3 scripts/voice.py "$voice_dir/examples" sentences
npm run build
npm test
