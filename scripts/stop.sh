#!/usr/bin/env bash
set -e

# 停止本地开发进程：后端 (APP_PORT 默认 8080) 和前端 (Vite 5173)

APP_PORT=${APP_PORT:-8080}
FRONT_PORT=${FRONT_PORT:-5173}

kill_by_port() {
  local port=$1
  if command -v lsof >/dev/null 2>&1; then
    local pids=$(lsof -ti tcp:${port} -sTCP:LISTEN || true)
    if [ -n "$pids" ]; then
      echo "发现端口 ${port} 监听进程: ${pids}，尝试结束..."
      kill ${pids} || true
      sleep 1
      # 强制结束仍存活的进程
      local remain=$(lsof -ti tcp:${port} -sTCP:LISTEN || true)
      if [ -n "$remain" ]; then
        echo "进程仍存活，执行 kill -9: ${remain}"
        kill -9 ${remain} || true
      fi
    else
      echo "端口 ${port} 无监听进程。"
    fi
  else
    echo "未找到 lsof，无法按端口结束进程。请手动结束监听 ${port} 的进程。" >&2
  fi
}

echo "[ced-db-loads] 停止后端 (端口 ${APP_PORT})"
kill_by_port ${APP_PORT}

echo "[ced-db-loads] 停止前端 (端口 ${FRONT_PORT})"
kill_by_port ${FRONT_PORT}

echo "完成。"

