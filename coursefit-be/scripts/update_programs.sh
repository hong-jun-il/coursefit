#!/usr/bin/env bash
# 비교과 프로그램을 수집해서 DB에 반영한다. 예약 작업(cron 등)이 부르는 파일이다.
#
#   scripts/update_programs.sh
#
# 어느 DB에 넣을지는 DATABASE_URL로 정한다. 수집에 실패하면 DB는 건드리지 않는다.
set -euo pipefail

cd "$(dirname "$0")/.."
echo "[$(date '+%Y-%m-%d %H:%M:%S')] 비교과 수집 시작"
uv run python scripts/crawl_programs.py --approved
uv run python scripts/sync_programs.py
echo "[$(date '+%Y-%m-%d %H:%M:%S')] 끝"
