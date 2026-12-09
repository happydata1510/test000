#!/bin/sh
# 배포된 서버의 접속 기록을 data/visits.json 으로 내려받는다.
# 사용법: sh fetch-visits.sh https://내주소.vercel.app
set -eu
[ $# -eq 1 ] || { echo "사용법: sh fetch-visits.sh https://내주소.vercel.app"; exit 1; }
cd "$(dirname "$0")"
mkdir -p data
curl -fsS "${1%/}/api/visits" -o data/visits.json
echo "data/visits.json 저장 완료"
