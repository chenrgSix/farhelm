# 项目协作约定

按用户目标与范围完成工作。审阅、阅读和分析请求默认只读；实现或修复包括必要的本地验证、修复本次引入的问题，并在完成一项独立改动后提交。只提交本次修改，保留用户已有改动，不使用 `git commit --no-verify`。不向聊天或仓库提交密码、私钥或令牌。

## 架构与安全约束

- 保持 `apps/server`（Fastify + TypeScript + `node:sqlite`）、`apps/web`（Vue 3）、`agent/`（Rust/Tokio）与 `tests/contracts` 单体架构，不擅自引入 MQ、Redis 或 Kubernetes。
- 遵循 ADR-006 单非 root Linux 账号执行模型，保留 `ExecutionBackend` 扩展点，不擅自新增双账号或特权启动器。
- 保持至少一次投递与两端持久化幂等：任务回执按任务保序且互不阻塞地独立重试，收到服务端 durable ACK 才清本地状态；外部副作用不声称 exactly-once，执行歧义标记为 `UNKNOWN`。
- 交互终端审计必须先持久化后转发，审计不可用时不得继续会话；不采集隐藏密码按键。
- 调整通信协议、事件结构或状态流时，同步核对 [PROTOCOL.md](PROTOCOL.md) 与 `tests/contracts`；架构决策详见 [docs/architecture.md](docs/architecture.md)。

## 验证门禁

- **常规门禁**：`npm run check`（依次执行 `apps/server` 与 `apps/web` 的 `typecheck` / `test`、`tests/contracts` 契约测试，以及 `cargo test --manifest-path agent/Cargo.toml --locked`）。
- **格式校验**：修改 TS / Vue / CSS / JSON 时按需运行 `npm run format:check`。
- **专项 E2E**：按影响范围运行对应脚本（如 `npm run test:e2e`、`npm run test:terminal`、`npm run test:ssh:target`、`npm run test:agent:upgrade`）。涉及 Linux Agent 真实行为（目录权限、PTY、信号、ARM64 构建）时，明确区分本地单测与 Linux 实机/容器验收。
