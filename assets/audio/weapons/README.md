# 像素秘境 · 全武器音效工坊与批量候选工作流

覆盖游戏内**全部 7 把武器**（导弹、激光、强化弹、太刀、大剑、元素使、坍缩领域及领域 56 条独立音频）。
支持「一键开网页查看 → Agent 批量生成候选 → 网页自动热刷新对比 → 实战组合试听 → 一键采纳到游戏」的完整闭环，同时提供本地 stdio MCP 服务入口。

## 1. 一键启动音效工坊网页

```powershell
node scripts/sfx-studio.mjs
```

启动后会自动在浏览器打开 `http://127.0.0.1:4188/`（端口占用会自动顺延）。
常用选项：`--port 4188`、`--no-open`。

## 2. 批量生成候选（给 Agent 或终端使用）

候选音频统一存放在 `assets/audio/weapons/_candidates/<cue>/<candidateId>/`（不会污染游戏线上音库，网页每 1.8 秒自动热检测并刷新显示）：

```powershell
# 为导弹批量生成 12 组预设候选（主爆 / 蜂群微弹 / 电弧各 4 种风格）
node scripts/sfx-studio.mjs generate --weapon missile

# 为单个槽位生成预设候选
node scripts/sfx-studio.mjs generate --cue blast

# 为全部 7 把武器批量生成初始预设候选
node scripts/sfx-studio.mjs generate --all

# 按 Agent 编写的自定义参数配方 JSON 批量生成
node scripts/sfx-studio.mjs generate --spec path/to/batch-spec.json

# 查看所有武器、线上状态与候选数量
node scripts/sfx-studio.mjs list
```

## 3. 采纳生效与手动外部 WAV 覆盖

- **网页一键采纳**：在工坊里选中满意的候选，点「✓ 采纳到游戏」或顶部「批量采纳当前已选」，工坊会自动写入正式目录并重建 `public/assets/audio/weapons/attacks-v1.wav` 与 `src/game/data/weaponSound.ts`。
- **外部工具（REAPER / Audacity / ElevenLabs）素材**：既可在网页直接导入某个槽位的候选区对比，也可以直接放入 `assets/audio/weapons/<武器id>/<cue>-01.wav` 后执行 `node scripts/dev-task.mjs node scripts/build-weapon-sfx.mjs`（脚本自动重采样至 44.1kHz、0ms 去头静音、响度归一化并自动派生 `crowd / fast` 档）。
- 如需微调某个槽位外部 WAV 的增益或裁剪，可在 `assets/audio/weapons/overrides.json` 中按 cue 配置 `gainDb` / `targetRmsDb` / `maxPeak` / `hpHz` / `maxSec`。

## 4. 项目级 MCP + Skill 插件（开箱即用，无需改全局配置）

仓库已在 `.agents/plugins/pixel-rogue-sfx/` 内置了项目级插件，同时打包了：
- **项目级本地 stdio MCP**（`mcp_config.json` → `scripts/sfx-mcp.mjs`，暴露 12 个工具：`sfx_list_weapons`、`sfx_list_candidates`、`sfx_generate_preset_batch`、`sfx_generate_custom_batch`、`sfx_pedalboard_batch`、`sfx_ai_generate_batch`、`sfx_env_status`、`sfx_adopt_candidates`、`sfx_revert_cue`、`sfx_delete_candidate`、`sfx_rebuild_bank`、`sfx_open_studio`，不写死本机绝对路径）；
- **项目级 Skill**（`skills/pixel-rogue-sfx/SKILL.md`）。

## 5. 可商用本地音频引擎（Spotify Pedalboard + Stable Audio Open 1.0）

- **轻量 Python 隔离环境**：`<PIXEL_ROGUE_DATA_ROOT>/Toolchains/pixel-rogue-sfx-venv/`（`--system-site-packages` 复用本机 CUDA PyTorch，全部缓存与模型权重位于 `<PIXEL_ROGUE_DATA_ROOT>/Cache/`，不写 C 盘）。
- **检查环境与显卡状态**：`node scripts/sfx-studio.mjs env`
- **Pedalboard 录音棚混音 / 游戏化融合**（100% 商用无限制）：`node scripts/sfx-studio.mjs mix --spec <batch.json>`
- **Stable Audio Open 1.0 本地 GPU 文生音效**（Stability AI Community License，年营收 100 万美元以下团队免费商用，正式发布需保留 Stability AI 社区协议声明）：
  1. 在浏览器打开 `https://huggingface.co/stabilityai/stable-audio-open-1.0` 点 **Agree** 同意社区协议；
  2. 在本机 Git 忽略的 `.env.dev-data.local` 中添加一行 `HF_TOKEN=hf_你的只读Token`；
  3. 通过 Agent 调用 `sfx_ai_generate_batch` 或执行 `node scripts/sfx-studio.mjs ai-gen --spec <batch.json>` 即可在本地 RTX 显卡批量生成并自动裁切母带推入工坊。
