#!/usr/bin/env bash
# 下載測試用的投籃影片，轉成測試瀏覽器都能播的 WebM。影片不放進這個 repo。
# 來源：https://github.com/Ez-C99/my-computer-vision-jumpshot（Apache-2.0），固定在同一個版本
set -euo pipefail
cd "$(dirname "$0")/.."; mkdir -p test-clips
curl -fsSL --retry 3 -o test-clips/shot.mp4 https://raw.githubusercontent.com/Ez-C99/my-computer-vision-jumpshot/e12cfe51a1b8fb532c38c0c5a41b56ed265a8955/examples/sample_video.mp4
echo "ca29d9c29a66226ef6aa786cf4ce2ff1800fc25de5dc7a866c1c3940d30b1231  test-clips/shot.mp4" | sha256sum -c -
ffmpeg -v error -y -i test-clips/shot.mp4 -an -c:v libvpx -b:v 2M -crf 10 -pix_fmt yuv420p test-clips/shot.webm
