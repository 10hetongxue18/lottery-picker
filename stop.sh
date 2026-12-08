#!/usr/bin/env bash
# 停止 lottery-picker 服务。优先用 PID 文件，兜底按端口查找。
set -euo pipefail

cd "$(dirname "$0")"

PID_FILE=".server.pid"
PORT="${PORT:-3000}"
PID=""

if [ -f "$PID_FILE" ]; then
  FILE_PID=$(cat "$PID_FILE")
  # 仅当该 PID 确实是我们的 node 进程时才使用
  if [ -n "$FILE_PID" ] && ps -p "$FILE_PID" -o comm= 2>/dev/null | grep -q '^node$'; then
    PID="$FILE_PID"
  fi
fi

if [ -z "$PID" ]; then
  PID=$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)
fi

if [ -z "$PID" ]; then
  echo "端口 $PORT 上没有运行中的服务。"
  rm -f "$PID_FILE"
  exit 0
fi

echo "正在停止服务 (PID $PID) ..."
kill "$PID"

# 等待进程退出，最多 10 秒
for i in $(seq 1 20); do
  if ! kill -0 "$PID" 2>/dev/null; then
    rm -f "$PID_FILE"
    echo "✓ 服务已停止"
    exit 0
  fi
  sleep 0.5
done

echo "进程未响应 SIGTERM，强制停止 ..."
kill -9 "$PID"
rm -f "$PID_FILE"
echo "✓ 服务已强制停止"
