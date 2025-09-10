#!/usr/bin/env bash
set -euo pipefail

REPO_URL="${1:-https://gitee.com/zcy09120016/ced-db-loads.git}"

cd "$(dirname "$0")/.."

if ! command -v git >/dev/null 2>&1; then
  echo "请先安装 git" >&2
  exit 1
fi

echo "初始化 git 仓库（如已初始化会跳过）..."
git init >/dev/null 2>&1 || true

echo "配置 .gitignore ..."
if [ ! -f .gitignore ]; then
  cat > .gitignore <<'EOF'
.DS_Store
*.log
*.tmp
*.swp
*.iml
.idea/
.vscode/
frontend/node_modules/
frontend/dist/
frontend/.vite/
backend/build/
backend/target/
backend/.gradle/
backend/nodes-data.json
backend/monitors-data.json
.env
frontend/.env
EOF
fi

echo "添加并提交..."
git add .
git commit -m "chore: initial import for gitee" || true

echo "设置远程: $REPO_URL"
git remote remove gitee >/dev/null 2>&1 || true
git remote add gitee "$REPO_URL"

BRANCH=$(git symbolic-ref --short -q HEAD || echo main)
if [ "$BRANCH" != "main" ]; then
  git branch -M main
fi

echo "推送到 Gitee（首次需输入账号/Token）..."
git push -u gitee main

echo "完成。Gitee: $REPO_URL"

