# Dev Cockpit — Local Ops Dashboard

极客 / 开发向的本地自动化与资源监控面板：统一监控 **本地与远程服务状态**、**脚本 / 定时任务执行日志** 以及 **各家 API 的余额与消耗**。深色开发者面板风格，所有数据落在本机 SQLite，面板只监听回环地址 `127.0.0.1`。

## 功能一览

| 页面 | 路径 | 能力 |
| --- | --- | --- |
| 运行总览 | `/` | 4 张核心指标卡（在线服务、近 24h 失败任务、低余额 API、最近一次探活）；服务健康列表（可单条测速）；API 额度哨兵；最近任务日志 |
| 服务探活 | `/services` | 卡片展示状态灯 / URL / 延迟 / 上次检测；新增、编辑、删除；单条「立即测速」与「立即全部检测」 |
| 任务日志 | `/logs` | 实时日志流；按状态筛选、关键词搜索、点击展开完整输出、复制输出；右上角「接入示例」弹窗（cURL / Python / Shell，一键复制） |
| API 台账 | `/apis` | 剩余额度、本月预算消耗进度条、低余额标红预警；手动快速更新余额；新增 / 编辑 / 删除账户；剩余额度 vs 本月预算柱状图 |

### 核心规则

- **探活**：由服务端真实发起 HTTP 请求（`GET` / `HEAD`），**5 秒超时**；HTTP `2xx / 3xx` 判为 `up`，`4xx / 5xx`、网络错误、超时判为 `down`。任何 HTTP 响应都会记录 `latency_ms`，网络错误 / 超时记为 `null`。
- **定时调度**：内置 `node-cron`，默认表达式 `*/1 * * * *`（每分钟探测全部服务）；服务启动约 2 秒后还会先执行一轮启动探活，让首屏尽快显示真实结果。
- **低余额预警**：`remaining_balance < alert_threshold` 时触发（严格小于）。卡片、总览计数和预警横幅会同步标红 / 提示。
- **预算消耗**：`已用 = max(0, monthly_budget - remaining_balance)`，进度 = `已用 / monthly_budget`（限制在 0–100%）。
- **时区与存储**：时间统一以 UTC ISO 字符串写入 SQLite，界面按浏览器本地时区展示。
- **仅本机**：`dev` / `start` 均使用 `-H 127.0.0.1 -p 3000`，不会绑定 `0.0.0.0`；`/api/logs` 免鉴权，因此请勿将面板暴露到公网。

## 技术栈

- **Next.js 16**（App Router）+ **React 19** + **TypeScript 5.9**
- **Tailwind CSS 4**（自定义暗黑设计系统）+ `geist` 字体（本地打包，无外网字体请求）
- **recharts**（额度柱状图，自定义 Tooltip）+ **lucide-react**（图标）
- **better-sqlite3**（本地 SQLite，WAL 模式，无需额外数据库服务）
- **node-cron**（后台定时探活）

## 快速开始

环境要求：**Node.js ≥ 20.9**（开发与自检使用 Node 22.23 / npm 10.9）。

```bash
cd dev-cockpit
npm install
npm run dev
```

打开 <http://127.0.0.1:3000>。

生产模式：

```bash
npm run build
npm start
```

其他脚本：

```bash
npm run typecheck   # tsc --noEmit
```

首次启动会自动创建 `data/dev-cockpit.db`，建好三张表并写入演示数据（所有日志、余额、预算和历史状态均为虚构示例，不代表真实账户，也没有连接任何 API 供应商的账户）：

- **2 个监控服务**：`Local Ops API`（`http://127.0.0.1:3000/api/health`，GET）与 `Example.com Edge`（`https://example.com`，HEAD）
- **3 条任务日志**：`nightly-db-backup`（成功）、`sync-github-stars`（成功）、`cleanup-tmp-cache`（失败，位于 24 小时内）
- **3 个 API 账户**：OpenAI（USD，余额 18.42 / 预警线 20 → 默认触发 1 个预警）、Anthropic（USD）、DeepSeek（CNY）

> 重置数据：停止服务后删除 `data/dev-cockpit.db`、`data/dev-cockpit.db-wal`、`data/dev-cockpit.db-shm`，再次启动即重新初始化并写入演示数据。
>
> 如果 `Example.com Edge` 显示离线，说明当前网络访问 `https://example.com` 失败或超时 5 秒，这是真实探测结果。

## 测试 Webhook（Git Bash / macOS / Linux）

```bash
curl -sS -X POST http://127.0.0.1:3000/api/logs \
  -H 'Content-Type: application/json' \
  -d '{"job_name":"smoke-test","status":"success","duration_ms":421,"output_summary":"hello from curl"}'
```

预期返回 `HTTP 201`：

```json
{
  "ok": true,
  "log": {
    "id": 4,
    "job_name": "smoke-test",
    "status": "success",
    "duration_ms": 421,
    "output_summary": "hello from curl",
    "created_at": "2026-12-17T12:44:39.212Z"
  }
}
```

写入后 `/logs` 页面会在 5 秒内自动轮询到新记录，并弹出「收到 1 条新日志」提示；也可以点击「接入示例」查看 cURL / Python / Shell 三种可直接粘贴的代码。

## 目录结构

```text
dev-cockpit/
├─ data/                                # 运行时自动生成（已 gitignore）
│  └─ dev-cockpit.db
├─ src/
│  ├─ app/
│  │  ├─ layout.tsx                     # 字体、全局元信息、AppShell、ToastProvider
│  │  ├─ globals.css                    # 暗黑设计系统、组件类、状态灯与动效
│  │  ├─ icon.svg                       # 站点图标
│  │  ├─ page.tsx                       # 运行总览
│  │  ├─ services/page.tsx              # 服务探活
│  │  ├─ logs/page.tsx                  # 任务日志
│  │  ├─ apis/page.tsx                  # API 台账
│  │  └─ api/
│  │     ├─ health/route.ts             # GET  /api/health
│  │     ├─ overview/route.ts           # GET  /api/overview
│  │     ├─ services/route.ts           # GET/POST /api/services
│  │     ├─ services/[id]/route.ts      # PATCH/DELETE /api/services/:id
│  │     ├─ services/[id]/check/route.ts# POST /api/services/:id/check
│  │     ├─ services/check-all/route.ts # POST /api/services/check-all
│  │     ├─ logs/route.ts               # GET/POST /api/logs（Webhook）
│  │     ├─ apis/route.ts               # GET/POST /api/apis
│  │     └─ apis/[id]/route.ts          # PATCH/DELETE /api/apis/:id
│  ├─ components/
│  │  ├─ layout/app-shell.tsx           # 固定侧边栏 + 移动端顶部导航
│  │  ├─ layout/page-header.tsx
│  │  ├─ ui/                            # modal / confirm-dialog / toast / status / empty-state
│  │  ├─ overview/overview-client.tsx
│  │  ├─ services/services-client.tsx
│  │  ├─ logs/logs-client.tsx
│  │  ├─ logs/webhook-modal.tsx
│  │  ├─ apis/apis-client.tsx
│  │  └─ apis/quota-chart.tsx
│  ├─ hooks/use-polling.ts              # useNow / usePoll
│  ├─ lib/
│  │  ├─ db.ts                          # 单例连接、建表、首次种子数据
│  │  ├─ seed.ts                        # 演示数据
│  │  ├─ services.ts                    # 服务仓储 + 输入校验
│  │  ├─ probe.ts                       # 真实 HTTP 探测（5s 超时）
│  │  ├─ logs.ts                        # 日志仓储 + 查询
│  │  ├─ accounts.ts                    # API 账户仓储 + 金额校验
│  │  ├─ overview.ts                    # 总览聚合
│  │  ├─ scheduler.ts                   # node-cron 调度器
│  │  ├─ format.ts                      # 金额 / 延迟 / 相对时间 / 供应商配色
│  │  ├─ http.ts                        # ApiError、统一错误响应、校验助手
│  │  └─ client.ts                      # 客户端 fetch / 复制助手
│  ├─ instrumentation.ts                # Next.js 启动钩子 → startScheduler()
│  └─ types/index.ts                    # 共享类型
├─ .env.example
├─ .gitignore
├─ next.config.ts
├─ postcss.config.mjs
├─ tsconfig.json
├─ package.json
└─ README.md
```

## 数据库结构

SQLite 文件默认位于 `data/dev-cockpit.db`，仅包含三张业务表，字段名与 API JSON 一致（snake_case）。

```sql
CREATE TABLE services (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  url             TEXT    NOT NULL,
  method          TEXT    NOT NULL DEFAULT 'GET'     CHECK (method IN ('GET', 'HEAD')),
  status          TEXT    NOT NULL DEFAULT 'unknown' CHECK (status IN ('up', 'down', 'unknown')),
  latency_ms      INTEGER,
  last_checked_at TEXT,
  created_at      TEXT    NOT NULL
);

CREATE TABLE job_logs (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  job_name       TEXT    NOT NULL,
  status         TEXT    NOT NULL CHECK (status IN ('success', 'failed', 'running')),
  duration_ms    INTEGER,
  output_summary TEXT    NOT NULL DEFAULT '',
  created_at     TEXT    NOT NULL
);

CREATE TABLE api_accounts (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  provider          TEXT    NOT NULL,
  name              TEXT    NOT NULL,
  remaining_balance REAL    NOT NULL CHECK (remaining_balance >= 0),
  monthly_budget    REAL    NOT NULL CHECK (monthly_budget > 0),
  currency          TEXT    NOT NULL CHECK (currency IN ('USD', 'CNY')),
  alert_threshold   REAL    NOT NULL CHECK (alert_threshold >= 0),
  updated_at        TEXT    NOT NULL
);
```

## API 说明

所有接口均为 `runtime = "nodejs"`、`dynamic = "force-dynamic"`，响应带 `Cache-Control: no-store`。出错时返回 `{ "error": "可读的中文错误信息" }` 与对应 HTTP 状态码（400 / 404 / 500）。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/api/health` | 健康检查，同时是种子服务「Local Ops API」的探测目标 |
| `GET` | `/api/overview` | 总览聚合数据（指标、服务列表、最近日志、账户列表） |
| `GET` | `/api/services` | 服务列表 `{ services: Service[] }` |
| `POST` | `/api/services` | 新增服务，Body `{ name, url, method? }`；初始 `status = unknown` |
| `PATCH` | `/api/services/:id` | 修改 `name` / `url` / `method` 任意子集 |
| `DELETE` | `/api/services/:id` | 删除服务 |
| `POST` | `/api/services/:id/check` | 单条真实测速并写回，返回 `{ service, checked_at }` |
| `POST` | `/api/services/check-all` | 并发探测全部服务，返回 `{ results, summary, checked_at }` |
| `GET` | `/api/logs` | 日志列表；支持 `?status=success\|failed\|running`、`?q=关键词`、`?limit=1..1000`（默认 200） |
| `POST` | `/api/logs` | **免鉴权 Webhook**，写入一条任务日志，返回 201 `{ ok: true, log }` |
| `GET` | `/api/apis` | API 账户列表 `{ accounts, server_time }` |
| `POST` | `/api/apis` | 新增账户，Body `{ provider, name, remaining_balance, monthly_budget, currency, alert_threshold }` |
| `PATCH` | `/api/apis/:id` | 修改账户任意字段；只传 `{ "remaining_balance": 25 }` 即为快速更新余额 |
| `DELETE` | `/api/apis/:id` | 删除账户 |

### `POST /api/logs` 字段校验

| 字段 | 必填 | 规则 |
| --- | --- | --- |
| `job_name` | 是 | 字符串，去除首尾空白后 1–120 字符 |
| `status` | 是 | 仅 `success` / `failed` / `running` |
| `duration_ms` | 否 | 有限数字，`0 ≤ duration_ms ≤ 86400000`，写入时四舍五入为整数；缺省或 `null` 存为 `NULL` |
| `output_summary` | 否 | 字符串，最多 20000 字符；缺省或 `null` 存为空字符串；支持多行，用于展开查看完整输出 |

## 配置项

均为可选环境变量（可写入 `.env.local` 或启动前导出）：

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `OPS_DB_PATH` | `./data/dev-cockpit.db` | SQLite 文件路径（相对路径按启动目录解析） |
| `PROBE_CRON` | `*/1 * * * *` | 自动探活 cron 表达式（`node-cron` 语法，非法值会回退默认值） |
| `PORT` | `3000` | 仅在自定义端口时使用：需同时修改 `package.json` 中 `-p` 参数；种子数据里的本地健康检查 URL 会使用该端口 |

## 自检记录

本项目在交付前已实际执行：

- `npx tsc --noEmit`：0 报错
- `npm run build`：Next.js 16.5.3 生产构建成功，无警告；全部页面与 API 路由生成正常
- 生产模式 `npm start` 启动：自动建库并写入 3 条种子日志 / 2 个服务 / 3 个 API 账户
- 启动约 2 秒后的首轮真实探测：`2 up / 0 down / 0 unknown`；`node-cron` 每分钟持续执行并输出日志
- 接口实测：`POST /api/logs` 合法请求 201、非法状态 / 缺少字段 400；服务新增 → 404 地址测速为 `down`（记录 30ms 延迟）→ 改为健康地址后 `up` → 删除；`check-all` 正常；API 账户新增 / 仅更新余额 / 删除均正常
- 浏览器端到端（Chrome Headless，1440×1000 与 390×844）：无 console error、无页面异常、无横向溢出
  - 日志：展开完整输出、复制输出、状态筛选、大小写不敏感搜索、空结果清除筛选、接入示例三个 Tab 与复制、外部 POST 后 5 秒轮询到新日志并弹 Toast
  - 服务：必填校验、新增后自动首次测速、单条重测、编辑后自动重测、全部检测、删除确认
  - API：图表 Tooltip、快速更新余额（18.42 → 25.00 → 18.42 预警状态往返）、新增 CNY 账户、编辑后恢复健康、删除
- 监听范围确认：仅 `127.0.0.1:3000`（`netstat` 验证，无 `0.0.0.0` / `::` 监听）；`http://127.0.0.1:3000` 可正常访问

## 设计备注

- **只监听本机**：这是本地运维工具，`/api/logs` 与其余接口均无鉴权，设计前提是仅回环可访问。公开源码不会公开本地 SQLite 数据和日志；不要提交真实数据库、环境变量或包含敏感信息的日志。服务探活会由服务端向配置的 URL 发起请求，因此也不能将无鉴权接口暴露给不可信客户端。不要把启动参数改成 `0.0.0.0` 后暴露到公网或局域网。
- **币种不换算**：柱状图同时展示 USD 与 CNY 账户时，按各自币种原值绘制并提示，不做汇率折算，避免引入虚假的精确感。
- **延迟配色**：服务卡片延迟 `< 400ms` 绿色、`400–1200ms` 黄色、`> 1200ms` 或离线且有响应红色；网络错误 / 超时显示 `—`。
- **轮询周期**：总览 15 秒、服务页 20 秒、日志页 5 秒、API 台账 20 秒；后端探活由 `node-cron` 每分钟执行，前端轮询与后端探活解耦。
- **费用**：0 外部依赖服务、0 字体外网请求、0 遥测；唯一的外部网络请求是针对你配置的监控 URL 的探活。

## 许可证

本项目采用 [MIT License](LICENSE)。
