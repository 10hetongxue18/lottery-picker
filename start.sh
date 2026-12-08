#!/usr/bin/env bash
# 启动彩票数据服务。默认后台运行；加 --foreground 前台运行（Ctrl+C 停止）。
set -euo pipefail

cd "$(dirname "$0")"

PID_FILE=".server.pid"
LOG_FILE="server.log"
PORT="${PORT:-3000}"
FOREGROUND=0

for arg in "$@"; do
  case "$arg" in
    --foreground|-f) FOREGROUND=1 ;;
    *) echo "未知参数: $arg（可用: --foreground / -f）" >&2; exit 1 ;;
  esac
done

# 端口占用检查（区分是否本脚本启动的实例）
EXISTING_PID=$(lsof -t -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || true)
if [ -n "$EXISTING_PID" ]; then
  echo "端口 $PORT 已被进程 $EXISTING_PID 占用。"
  if [ -f "$PID_FILE" ] && [ "$(cat "$PID_FILE")" = "$EXISTING_PID" ]; then
    echo "服务已在运行（本脚本启动），无需重复启动。"
  else
    echo "请先执行 ./stop.sh，或手动停止该进程。"
  fi
  exit 1
fi

# 清理过期 PID 文件
rm -f "$PID_FILE"

if [ "$FOREGROUND" -eq 1 ]; then
  echo "前台启动服务，端口 $PORT（按 Ctrl+C 停止）..."
  exec env PORT="$PORT" node server.js
fi

echo "后台启动服务，端口 $PORT ..."
env PORT="$PORT" node server.js >>"$LOG_FILE" 2>&1 &
PID=$!
echo "$PID" > "$PID_FILE"

# 等待服务就绪
for i in $(seq 1 30); do
  if curl -fsS -m 1 "http://127.0.0.1:$PORT/api/health" >/dev/null 2>&1; then
    echo "✓ 服务已启动 (PID $PID)"
    echo "  地址: http://localhost:$PORT"
    echo "  日志: $LOG_FILE"
    exit 0
  fi
  # 进程提前退出则报错
  if ! kill -0 "$PID" 2>/dev/null; then
    echo "✗ 服务启动失败，请查看日志: $LOG_FILE" >&2
    tail -20 "$LOG_FILE" >&2
    rm -f "$PID_FILE"
    exit 1
  fi
  sleep 1
done

echo "✗ 服务启动超时，请查看日志: $LOG_FILE" >&2
tail -20 "$LOG_FILE" >&2
exit 1
