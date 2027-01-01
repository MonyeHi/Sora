#!/usr/bin/env bash
set -eu
cd "${1:-/workspace/review/Atmosphere}"
ffmpeg -loglevel error -y -i Moonlit.mp4 -i Sunset.mp4 -i Luminous.mp4 -i Moonlit-Home.mp4 -i Sunset-Home.mp4 -i Luminous-Home.mp4 -filter_complex_threads 2 -filter_complex '
[0:v]crop=390:320:0:240[m];
[1:v]crop=390:320:0:240[s];
[2:v]crop=390:320:0:240[a];
[m][s][a]hstack=inputs=3[above];
[3:v][4:v][5:v]hstack=inputs=3[below];
[above][below]vstack=inputs=2,tpad=stop_mode=clone:stop_duration=0.1[v]' -map '[v]' -t 12 -an -threads 2 -c:v libx264 -crf 17 -pix_fmt yuv420p -movflags +faststart Compare.mp4
