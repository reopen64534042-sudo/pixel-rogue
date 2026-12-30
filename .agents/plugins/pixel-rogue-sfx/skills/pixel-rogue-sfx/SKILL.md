---
name: pixel-rogue-sfx
description: >-
  《像素秘境》全 7 把武器（导弹、激光、强化弹、太刀、大剑、元素使、坍缩领域）音效优化、
  批量生成候选版本、启动本地音效工坊网页试听与采纳重建音库的工作流技能。
  当用户要优化武器打击感、试听/对比武器音效、让 Agent 批量生成新音效候选或采纳生效时使用。
---

# Pixel Rogue 全武器音效工坊工作流

## 1. 优先使用项目级 MCP 工具（CLI 为等价回退）

本插件注册了项目级本地 MCP 服务 `pixel-rogue-sfx`，暴露以下 12 个工具（若当前宿主未加载 MCP，可用下方等价 CLI 命令执行同一套引擎）：

| 用途 | MCP 工具名 | 等价 CLI |
| :--- | :--- | :--- |
| 启动/打开工坊网页 | `sfx_open_studio` | `node scripts/sfx-studio.mjs` |
| 查看全部 7 武器与槽位状态 | `sfx_list_weapons` | `node scripts/sfx-studio.mjs list` |
| 查看候选区与参数配方 | `sfx_list_candidates` | 查 `assets/audio/weapons/_candidates/` |
| 批量生成内置预设候选 | `sfx_generate_preset_batch` | `node scripts/sfx-studio.mjs generate --weapon <id>` |
| 批量生成自定义配方候选 | `sfx_generate_custom_batch` | `node scripts/sfx-studio.mjs generate --spec <json>` |
| 采纳候选到游戏并重建音库 | `sfx_adopt_candidates` | `node scripts/sfx-studio.mjs adopt --cue <c> --candidate <id>` |
| 退回内置合成 | `sfx_revert_cue` | 工坊网页「退回内置合成」 |
| 删除淘汰候选 | `sfx_delete_candidate` | 工坊网页删除按钮 |
| 重建线上音库 | `sfx_rebuild_bank` | `node scripts/dev-task.mjs node scripts/build-weapon-sfx.mjs` |
| 检查 Python/GPU/AI 环境 | `sfx_env_status` | `node scripts/sfx-studio.mjs env` |
| Pedalboard 录音棚混音/游戏化精修 | `sfx_pedalboard_batch` | `node scripts/sfx-studio.mjs mix --spec <json>` |
| 本地 RTX GPU 文生音效（Stable Audio Open） | `sfx_ai_generate_batch` | `node scripts/sfx-studio.mjs ai-gen --spec <json>` |

覆盖全部 7 把武器：`missile`（导弹）、`laser`（激光）、`charged`（强化弹）、`katana`（太刀）、`greatsword`（大剑）、`arcane`（元素使）、`domain`（坍缩领域，含 56 条独立 OGG 资产）。

## 2. 标准「批量生成 → 网页听评 → 迭代 → 采纳」闭环

- **三条商用安全音源路线（按需组合，全部落在 `_candidates/` 自动热刷新进工坊）**：
  1. **CC0 真实实录 + Spotify `pedalboard` 游戏化融合（`sfx_pedalboard_batch`）**：从 `<DATA_ROOT>/Cache/pixel-rogue/cc0-sfx-raw/` 挑选真实录音或基于现有候选（`fromCandidate: "blast/01-real-cannon-rpg"`）挂接 EQ / 压缩 / 轻微像素颗粒（`pixelGritHz` + `pixelGritWet`）/ 空间 / 限幅 / 可选 VST3 精修，100% 免费商用。
  2. **本地 RTX GPU `Stable Audio Open 1.0` 文生底材（`sfx_ai_generate_batch`）**：需本机 `.env.dev-data.local` 配好只读 `HF_TOKEN` 且在 Hugging Face 页面同意社区商用协议（年营收 < 100 万美元团队免费商用，需保留 Stability AI 声明）；自动 0ms 起音裁切并过 Pedalboard 母带。
  3. **纯程序化合成（`sfx_generate_custom_batch` / `sfx_generate_preset_batch`）**：适合激光、护盾、科幻脉冲、太刀钢鸣等高控参数层。

1. **先查现状**：调用 `sfx_list_weapons` / `sfx_list_candidates` / `sfx_env_status` 了解目标武器槽位、已有候选及本地引擎状态。
2. **批量出差异化候选（永远先落候选区，不直接覆盖线上）**：
   - 使用 `sfx_generate_custom_batch` 一次生成 3–5 组有明确区分度的候选（每组默认 3 takes，带清晰中文标题、风格标签、一句话听感说明）。
   - 如果需要超出内置合成器能力的质感（如特殊物理模型、复杂滤波/分层），也可用任意 Node/Python 脚本直接输出 44.1kHz WAV 到 `assets/audio/weapons/_candidates/<cue>/<candidateId>/take-01..03.wav` 并写好 `meta.json`，工坊网页会在 1.8 秒内自动热刷新显示。
3. **确保工坊打开并提示试听**：按需调用 `sfx_open_studio` 返回 `http://127.0.0.1:<port>/`，提示用户在网页内：
   - 用 **A→B 对比线上** 单槽对比；
   - 勾选心仪候选后点顶部 **实战组合试听** 听连发与低频分离效果。
4. **按用户反馈精修**：如果用户说“基于某候选再调脆/再重/缩短尾音/减少刺耳”，先读取该候选的 `meta.json` 配方，围绕其参数做梯度批量微调并给出新一轮候选。
5. **采纳生效**：只有用户明确确认采纳某候选（或自己在网页点「采纳到游戏」）时，才调用 `sfx_adopt_candidates` 写入 `assets/audio/weapons/<武器>/` 并重建 `public/assets/audio/weapons/attacks-v1.wav` 与 `src/game/data/weaponSound.ts`。

## 3. 声学配方调参速查（`sfx_generate_custom_batch`）

- **命中瞬态（打击感核心）**：`crackGain` (0–0.8)、`crackFreq` (1800–4500Hz)、`combMs` (0.45–1.8ms)、`combFeedback` (0.4–0.85)
- **低频胸口重锤**：`subGain` (0–0.85)、`subStartHz` (180–450Hz)、`subEndHz` (36–160Hz)、`subDropRate` (16–40)、`subDur` (0.08–0.3s)
- **爆炸延迟扩张（预撞击→炸开分离感）**：`bloomDelayMs` (3–16ms)、`bloomGain`、`bloomStartHz`、`bloomEndHz`、`rumbleGain`
- **金属/晶体/刃鸣**：`metalGain`、`metalFreq`、`metalModes`、`metalDur`
- **高压电弧/等离子**：`arcGain`、`arcStartHz`、`arcEndHz`、`arcDur`、`arcCombMs`
- **破片/火花颗粒**：`debrisCount` (0–20)、`debrisGain`、`debrisLoHz`、`debrisHiHz`
- **清晰度与防糊**：主重击 `hpHz: 32–48`；高频微弹/连发 `hpHz: 140–220` + 较短 `duration` (0.18–0.28s)；`lpHz` (4600–8600Hz)；`masterCeiling` (0.58–0.76)

## 4. 边界约束

- 音效优化属于表现层，**禁止借调音效改动任何战斗伤害、碰撞盒、触发频率或战斗随机数序列**。
- 仅在用户明确认可候选后才采纳覆盖线上音库；若同时改动了 TypeScript 运行时代码，交付前须通过 `npm run typecheck` 与 `npm run build`。
