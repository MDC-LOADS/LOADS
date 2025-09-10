#!/usr/bin/env bash
set -e

echo "[ced-db-loads] 检测 JDK... (要求 JDK 11 或以上，推荐 17)"
if ! command -v java >/dev/null 2>&1; then
  echo "未检测到 Java，请安装 JDK 11 或以上（推荐 17）。" >&2
  exit 1
fi

JAVA_VER=$(java -version 2>&1 | head -n1 | sed -E 's/.*version "([0-9]+).*/\1/')
if [ "$JAVA_VER" -lt 11 ]; then
  echo "需要 JDK 11+，当前: $JAVA_VER。请安装 JDK 11/17 并设置 JAVA_HOME。" >&2
  exit 1
fi

cd "$(dirname "$0")/../backend"

run_gradle() {
  if [ -x "./gradlew" ]; then
    ./gradlew bootRun
  elif command -v gradle >/dev/null 2>&1; then
    gradle bootRun
  elif [ -x "./mvnw" ]; then
    ./mvnw spring-boot:run
  elif command -v mvn >/dev/null 2>&1; then
    mvn spring-boot:run
  else
    echo "未找到 Gradle/Maven，请安装其中之一。" >&2
    exit 1
  fi
}

echo "[ced-db-loads] 启动后端 Spring Boot..."

# 优先 Gradle，如不可用且存在 pom.xml 则使用 Maven
if [ -x "./gradlew" ] || command -v gradle >/dev/null 2>&1; then
  echo "[ced-db-loads] 使用 Gradle 运行 (bootRun)"
  run_gradle
elif [ -f "pom.xml" ]; then
  echo "[ced-db-loads] 未检测到 Gradle，检测到 pom.xml，切换使用 Maven"
  if [ -x "./mvnw" ]; then
    ./mvnw spring-boot:run
  elif command -v mvn >/dev/null 2>&1; then
    mvn spring-boot:run
  else
    echo "未找到 Maven（mvn/mvnw），请安装 Gradle 或 Maven。" >&2
    exit 1
  fi
else
  echo "未找到 Gradle（或 gradlew）且无 pom.xml。请安装 Gradle 或添加 Maven 工程文件。" >&2
  exit 1
fi
