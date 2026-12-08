# 彩票模拟机选器（双色球 / 大乐透）

一个零第三方依赖的彩票机选工具：支持双色球与大乐透随机选号、真实开奖记录查询、中奖等级校验，以及基于历史统计的 AI 走势解读与策略化选号。前端为单文件 HTML，后端为 Node.js 原生 HTTP 服务。

> **重要声明**：彩票每次开奖均为独立随机事件，历史数据无法预测未来结果。本项目所有功能仅用于开奖信息查询、统计展示与娱乐化选号，**不提高中奖概率，不构成任何投注建议**。

## 界面预览

![彩票模拟机选器界面](docs/screenshot.png)

## 功能

- **双玩法机选**：双色球（6 红 + 1 蓝）、大乐透（5 前 + 2 后），支持一次生成 1–50 注，同注内号码去重
- **真实开奖记录**：接入福彩、体彩官方接口，启动时及每 60 分钟自动同步，主源失败自动切换备用源
- **中奖校验**：用机选号码对比最新一期，按官方规则计算奖级（双色球 6 级、大乐透 9 级）
- **AI 走势解读**：基于冷热号、遗漏值、奇偶比、和值、三区分布等统计特征生成分析报告（默认通义千问，可切换任意 OpenAI 兼容模型）
- **策略化选号**：冷热均衡 / 热号优先 / 冷号补遗 / 避开上期四种策略，号码由本地加权算法生成，AI 只负责解读文字，二者互不依赖
- **本地历史统计**：`localStorage` 保存最近 100 批机选记录，展示号码热度榜
- **优雅降级**：未启动后端或未配置 AI Key 时，核心机选功能与本地统计报告仍可用

## 快速开始

需要 Node.js 18+（推荐 22+），无需 `npm install`。

```bash
# 后台启动（推荐，附带健康检查与 PID 管理）
./start.sh

# 前台启动（Ctrl+C 停止）
./start.sh --foreground

# 停止服务
./stop.sh
```

启动后访问 <http://localhost:3000>。非脚本方式也可直接运行 `node server.js`（默认端口 3000）。

### 配置 AI 分析（可选）

复制配置样例并填入你的 API Key：

```bash
cp .env.example .env
# 编辑 .env，填入 AI_API_KEY=你的密钥
```

重启服务后即可在页面使用 AI 解读。默认使用通义千问 `qwen-plus` 的 OpenAI 兼容端点；切换到其他模型只需修改 `AI_BASE_URL` 与 `AI_MODEL`，例如 DeepSeek（`https://api.deepseek.com/v1` / `deepseek-chat`）或 OpenAI（`/v1` / `gpt-4o-mini`）。

未配置 Key 时，AI 面板会自动降级为本地统计模板报告，其他功能不受影响。`.env` 已加入 `.gitignore`，密钥不会进入版本库。

## API

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查 |
| GET | `/api/status` | 同步状态与最新期号 |
| GET | `/api/draws?type=ssq&limit=30` | 开奖记录（`type`: `ssq` / `dlt`，`limit` 1–100） |
| POST | `/api/check` | 中奖校验，body: `{type, tickets, issue}` |
| POST | `/api/sync` | 手动触发同步 |
| GET | `/api/ai/config` | AI 配置状态（不含密钥明文） |
| POST | `/api/ai/analyze` | AI 分析，body: `{type, strategy, count}` |

## 环境变量

见 `.env.example`，包括 `PORT`、`SYNC_INTERVAL_MINUTES`、`FETCH_TIMEOUT_MS`、`LOG_LEVEL`、`DATA_FILE`、`AI_PROVIDER`、`AI_BASE_URL`、`AI_MODEL`、`AI_API_KEY`、`AI_TIMEOUT_MS` 等。

## 数据源

- 双色球：福彩官网 `cwl.gov.cn`
- 大乐透：体彩官网 `webapi.sporttery.cn`
- 备用源：中彩网 JSONP 接口

数据仅作个人查询与统计用途，版权归原数据方所有。

## 项目结构

```
lottery-picker/
├── index.html          前端页面（机选 / 开奖 / 校验 / AI 面板）
├── server.js           入口、定时同步、优雅停机
├── start.sh / stop.sh  启停脚本
├── src/
│   ├── config.js       集中配置与启动校验
│   ├── env.js          .env 加载器（零依赖）
│   ├── logger.js       结构化 JSON 日志
│   ├── errors.js       类型化错误体系
│   ├── http-client.js  带超时的上游请求
│   ├── sources.js      数据源适配与降级
│   ├── prize.js        中奖等级计算
│   ├── insights.js     历史统计特征
│   ├── ai-client.js    OpenAI 兼容协议客户端
│   ├── ai-service.js   提示词组装与策略选号
│   ├── repository.js   原子写 JSON 缓存
│   ├── service.js      业务服务层
│   └── routes.js       REST 控制器
└── data/draws.json     本地缓存（自动生成，已忽略）
```

## 许可证

[MIT](LICENSE)
