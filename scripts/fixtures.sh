#!/usr/bin/env bash
set -eu
mkdir -p /tmp/photos fixtures
for f in coffee.png chelsea.png rocket.jpg astronaut.png brick.png grass.png gravel.png camera.png motorcycle_left.png; do
curl -fsSL "https://raw.githubusercontent.com/scikit-image/scikit-image/v0.24.0/skimage/data/$f" -o "/tmp/photos/$f"
done
for f in china.jpg flower.jpg; do
curl -fsSL "https://raw.githubusercontent.com/scikit-learn/scikit-learn/1.8.0/sklearn/datasets/images/$f" -o "/tmp/photos/$f"
done
curl -fsSL https://raw.githubusercontent.com/opencv/opencv/4.x/samples/data/vtest.avi -o /tmp/v.avi
curl -fsSL https://github.com/ultralytics/assets/releases/download/v0.0.0/coco128.zip -o /tmp/co.zip
echo '45cddc9490be69345cbdab64ca583be65987e864ca408038e648db99e10516cf  /tmp/v.avi' | sha256sum -c -
echo '61e5e3028863d8ffc3b81d6a514603954889f0edd5e4b44c4ce60b2da99aeb8e  /tmp/co.zip' | sha256sum -c -
unzip -oq /tmp/co.zip -d /tmp
ffmpeg -y -loglevel error -i /tmp/v.avi -t 6 -vf 'scale=512:384,fps=12' -c:v libvpx -threads 2 -an fixtures/street.webm
ffmpeg -y -loglevel error -i fixtures/street.webm -vf fps=1 fixtures/%d.jpg
