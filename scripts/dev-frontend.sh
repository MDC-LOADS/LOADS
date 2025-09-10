#!/usr/bin/env bash
set -e

cd "$(dirname "$0")/../frontend"

pm=""
if command -v pnpm >/dev/null 2>&1; then
  pm=pnpm
elif command -v yarn >/dev/null 2>&1; then
  pm=yarn
else
  pm=npm
fi

echo "[ced-db-loads] 使用包管理器: $pm"

if [ "$pm" = "yarn" ]; then
  yarn install
  yarn dev
else
  $pm install
  $pm run dev
fi

echo "访问: http://127.0.0.1:5173  (VITE_API_BASE=${VITE_API_BASE:-http://127.0.0.1:8080})"

