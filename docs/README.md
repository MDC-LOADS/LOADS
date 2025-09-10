# CED DB Loads

一个可运行的全栈示例，用于连接本机 Apache IoTDB 1.3.3（非容器），展示历史/实时数据与监控指标。项目包含后端（Spring Boot 2.7 + IoTDB Session 客户端）、前端（React 18 + TypeScript + Vite + Tailwind + Ant Design + ECharts）、脚本与基础测试。

- 仓库根目录：`ced-db-loads`
- 后端模块：`backend`（Gradle 工程名为 `ced-db-loads-backend`，包名 `com.example.ceddbloads`）
- 前端模块：`frontend`（npm 包名 `ced-db-loads-frontend`，构建产物 `dist`）
- 脚本：`scripts/`（`dev-backend.sh`、`dev-frontend.sh`、`seed-data.sh`）
- 文档：`docs/`（`README.md`、`openapi.yaml`）

> 命名规范已严格使用：ced-db-loads / ced-db-loads-backend / ced-db-loads-frontend / com.example.ceddbloads / CED DB Loads。

## 目录结构

```
ced-db-loads/
  backend/
    src/main/java/com/example/ceddbloads/...
    src/main/resources/application.yml
    build.gradle.kts
    settings.gradle.kts
  frontend/
    src/
    public/ (可选)
    package.json
    vite.config.ts
    tailwind.config.ts
    tsconfig.json
  scripts/
    dev-backend.sh
    dev-frontend.sh
    seed-data.sh
  docs/
    README.md
    openapi.yaml
```

## 前置条件

- JDK 11 或以上（推荐 17）
- Node.js（建议 18+）
- 本机已安装并启动 Apache IoTDB 1.3.3（默认 Thrift 端口 6667）
- Prometheus/JMX 指标：可通过 IoTDB 的 `/metrics` 暴露（默认示例使用 `http://127.0.0.1:9091/metrics`）。

IoTDB 开启指标示例（按本地环境调整）：
- Prometheus Exporter 监听 `9091`，或通过 JMX + Prometheus JMX Exporter 暴露；
- 前端页面“监控”直接从后端 `/api/metrics` 获取该地址的文本内容，并可通过关键字筛选。

## 配置

后端：`backend/src/main/resources/application.yml`

```yaml
server:
  port: ${APP_PORT:8080}

iotdb:
  host: ${IOTDB_HOST:127.0.0.1}
  port: ${IOTDB_THRIFT_PORT:6667}
  username: ${IOTDB_USERNAME:root}
  password: ${IOTDB_PASSWORD:root}
  fetchSize: ${IOTDB_FETCH_SIZE:2048}
  connectionTimeoutMs: ${IOTDB_CONNECT_TIMEOUT:5000}

metrics:
  prometheus:
    url: ${IOTDB_PROM_URL:http://127.0.0.1:9091/metrics}

spring:
  jackson:
    serialization:
      WRITE_DATES_AS_TIMESTAMPS: false
```

前端：`frontend/.env` 示例

```
VITE_APP_TITLE=CED DB Loads
VITE_API_BASE=http://127.0.0.1:8080
VITE_PROM_HINT=http://127.0.0.1:9091/metrics
```

以上配置均可被环境变量覆盖。

## 运行步骤

1) 启动后端（自动检查 JDK）

```
./scripts/dev-backend.sh
```

2) 启动前端（自动选择 pnpm/yarn/npm）

```
./scripts/dev-frontend.sh
```

3) （可选）写入种子数据（root.demo.dev1 下 t1~t3 共 10k 行）

```
./scripts/seed-data.sh
```

> 方式 A：通过后端接口 `/api/write/records` 分批写入（脚本默认）。
>
> 方式 B：可直接运行 `com.example.ceddbloads.SeedDataMain` 通过 Session 直连写入。

4) 停止本地开发进程（前后端）

```
./scripts/stop.sh
```
可通过环境变量覆盖端口：`APP_PORT`（默认 8080）、`FRONT_PORT`（默认 5173）。

## 页面功能

- 概览：KPI 卡片（写入 TPS、查询 QPS、P95 延迟、堆内存、在线会话数），数据来自 `/api/metrics`（Prometheus 文本）。
- 时序查询：设备选择、时间区间、多指标折线图、导出 CSV。
- 实时流：SockJS/STOMP 连接 `/ws`，订阅 `/topic/realtime/{device}`，每 1s 拉取增量并推送。
- 监控：从 `/api/metrics` 读取并按关键字筛选展示。
- SQL 控制台：执行 IoTDB SQL，返回列式表格与耗时显示。

## 后端实现概要

- 主启动类：`com.example.ceddbloads.CedDbLoadsApplication`
- Session 管理：`config/SessionConfig.java` 创建 `SessionManager`，每次请求独占 `Session`（IoTDB Session 非线程安全）。
- 控制器：
  - `POST /api/query/sql`（`QueryController`）：入参 `{sql, timeoutMs?}`，返回列式数据与耗时。
  - `POST /api/write/records`（`WriteController`）：批量写入多设备/多测点记录。
  - `GET /api/metadata/devices`（`MetaController`）：设备分页/关键词过滤。
  - `GET /api/metrics`（`MetricsController`）：代理拉取 Prometheus `/metrics`，支持 `q` 关键字过滤。
  - `GET /api/health`（`HealthController`）：IoTDB ping + 自检。
- WebSocket：`ws/WebSocketConfig.java` 配置 STOMP 端点 `/ws`，主题 `/topic/realtime/{device}`。
- 服务：`service/*` 封装查询、写入、元数据与实时推送逻辑。
- 统一异常：`advice/GlobalExceptionHandler.java`。

## OpenAPI 契约

详见 `docs/openapi.yaml`，包含上述接口的请求/响应示例。

## 测试

- 后端：`@SpringBootTest` + `MockMvc` 的基础用例，覆盖 SQL 查询、Metrics 代理与 Session 封装。见 `backend/src/test/java`。
- 前端：基于 React Testing Library + Vitest 的冒烟用例，见 `frontend/src/__tests__`。

## 注意事项

- IoTDB Session 非线程安全：本项目采用每请求独占方式，确保不会在多线程间共享同一 `Session`。
- 时区/精度：IoTDB 时间戳以毫秒为例，页面展示亦按毫秒处理；实际使用中请根据时区/精度配置调整。
- 长查询与分页：建议合理设置 `fetchSize` 与 SQL 限制条件；前端导出 CSV 为简单客户端导出，如需大数据量导出建议后端流式实现。
- 常见问题：
  - 鉴权失败：检查 `IOTDB_USERNAME`/`IOTDB_PASSWORD` 环境变量。
  - 连接失败：检查 `IOTDB_HOST`/`IOTDB_THRIFT_PORT`，并确认 IoTDB 1.3.3 已启动。
  - 指标不可达：调整 `IOTDB_PROM_URL` 并确认本机 Prometheus/JMX 暴露端口可访问。

## 验收说明

按上述步骤启动后：
- 概览 KPI 正常展示；
- 时序查询可读取 `seed-data` 写入的数据并可导出 CSV；
- 实时流每 1s 刷新（若无新点将无增量）；
- 监控页可呈现关键指标（来自 `/api/metrics`）；
- SQL 控制台可执行查询并显示耗时；
- 所有命名统一为 `ced-db-loads` / `com.example.ceddbloads`，无其它遗留命名。
