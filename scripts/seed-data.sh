#!/usr/bin/env bash
set -e

API_BASE=${API_BASE:-http://127.0.0.1:8080}
DEVICE=${DEVICE:-root.demo.dev1}
echo "向后端 ${API_BASE} 写入 10k 行种子数据至 ${DEVICE} (t1,t2,t3)"

check_node() {
  if ! command -v node >/dev/null 2>&1; then
    echo "需要 Node.js 来生成批量数据。" >&2
    exit 1
  fi
}

check_node

BATCH=1000
COUNT=10000
START=$(($(date +%s%3N)-10000))

for ((i=0; i<COUNT; i+=BATCH)); do
  CUR=$((START + i))
  N=$BATCH
  echo "批次: $((i/BATCH+1)) 记录数: ${N}"
  PAYLOAD=$(node - <<EOF
const device = '${DEVICE}';
const start = ${CUR};
const n = ${N};
const recs = [];
for (let k=0;k<n;k++) {
  const ts = start + k;
  const v1 = (Math.sin((k)/50)*100).toFixed(3);
  const v2 = (Math.cos((k)/50)*50+50).toFixed(3);
  const v3 = ((k%100)*1.0).toFixed(3);
  recs.push({ device, timestamp: ts, measurements: ['t1','t2','t3'], values: [String(v1), String(v2), String(v3)] });
}
process.stdout.write(JSON.stringify({ records: recs }));
EOF
)
  curl -sS -X POST "${API_BASE}/api/write/records" -H "Content-Type: application/json" -d "$PAYLOAD" > /dev/null
done

echo "完成。"

echo "可选：直接使用 Session 写入 (运行 SeedDataMain)"
echo "  cd backend && (./gradlew -q -PskipTests=true :run -PmainClass=com.example.ceddbloads.SeedDataMain || gradle -q -PskipTests=true :run -PmainClass=com.example.ceddbloads.SeedDataMain)"

