# 像素秘境开发交接指南

## 接手一个分支

1. 阅读 [仓库规范](../AGENTS.md)，用 `git status -sb` 和 `git worktree list` 确认当前分支、工作目录和未提交文件。另有会话正在写入时，使用独立工作树。
2. 联网更新远端引用后，用 `git log --oneline HEAD..origin/main` 查看主线新增提交，用 `git diff --stat origin/main...HEAD` 确认本分支贡献。另查未跟踪的新源码和素材，避免遗漏。离线时说明远端状态尚未核实。
3. 对照任务看板和 [迁移记录](migration.md) 核对进度。若版本号与主线相撞，保留主线历史，顺延本批版本。历史报告中的端口、分支和验收状态须重新核对。

## 从反馈到试玩

- 将独立问题分开记录，注明复现步骤、已知原因、期望表现和验收方法。未复现时写明推测及证据。先确认设计取舍，再分批实施。
- 战斗相关改动先读 [战斗接入规范](../.agents/skills/pixel-rogue-combat/SKILL.md)。从配置和运行态追到结算、统计、显示、重置和续玩。执行 `node scripts/audit-combat-contracts.mjs`，覆盖位置变化时用 `--write` 刷新清单并复核差异。
- 用项目要求的 Node 环境运行 `npm run typecheck`、`npm run build` 和 `git diff --check`。自动化专项测试遵循仓库约定。UI 改动记录实机画面，玩法反馈说明自然试玩和受控模拟各自覆盖了什么。
- 本地试玩用 `npm run dev`。多个版本并行时使用不同端口并标明版本。浏览器按来源隔离本地存档，切换端口后应重新核实断点来源，避免覆盖玩家已有进度。

## 交付与发布

交付记录写明分支、版本、改动、验证结果、未验证场景、试玩步骤和下一步。开发批次报告保存在本地 `output/`。玩家可见改动同步 [更新日志](../CHANGELOG.md)、[游戏内日志](../src/game/data/changelog.ts) 和迁移记录。

按授权明确指定提交文件，用 `git diff --cached --check` 和 `git diff --cached --stat` 核对暂存区。PR 说明实际范围、验证证据、剩余风险及依赖。跨阶段开发可使用草稿 PR 跟踪待办。合并前重新确认主线、审批状态和用户授权，合入 main 会触发 Pages 部署。
