// Standalone HTML/CSS/JS frontend for Pixel Rogue Weapon SFX Studio.
// Visual-first, 3-step UX:
//   1. Pick weapon on the left (all 7 weapons)
//   2. Watch & hear synchronized pixel-art combat stage at top (click canvas or scenario buttons)
//   3. Switch cue tabs below -> click any card to preview in the arena -> A/B compare -> Adopt to game!

export function renderStudioHtml() {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>像素秘境 · 全武器音效试听工坊</title>
  <style>
    :root {
      --bg: #0b0f1a;
      --sidebar: #101524;
      --panel: #151c2f;
      --panel-2: #1c2540;
      --border: #283457;
      --text: #eef3ff;
      --muted: #93a3c9;
      --accent: #ff9a3d;
      --accent-soft: rgba(255, 154, 61, 0.14);
      --live: #58dfff;
      --live-soft: rgba(88, 223, 255, 0.12);
      --ok: #46e095;
      --danger: #ff667a;
    }
    * { box-sizing: border-box; }
    html, body {
      height: 100%; margin: 0; background: var(--bg); color: var(--text);
      font-family: "Segoe UI", "Microsoft YaHei", system-ui, -apple-system, sans-serif;
    }
    .app { display: grid; grid-template-columns: 224px 1fr; height: 100vh; overflow: hidden; }
    @media (max-width: 900px) { .app { grid-template-columns: 1fr; height: auto; overflow: auto; } }

    /* Left Weapon Sidebar */
    aside {
      background: var(--sidebar); border-right: 1px solid var(--border);
      display: flex; flex-direction: column; overflow-y: auto; padding: 14px 10px 16px;
    }
    .brand { padding: 4px 8px 12px; border-bottom: 1px solid var(--border); margin-bottom: 10px; }
    .brand h1 { margin: 0; font-size: 16px; letter-spacing: 0.4px; }
    .brand p { margin: 4px 0 0; font-size: 11px; color: var(--muted); }

    .prof-label {
      font-size: 11px; font-weight: 700; color: #6c7ea8; letter-spacing: 0.8px;
      margin: 10px 8px 5px;
    }
    .w-item {
      width: 100%; border: 1px solid transparent; background: transparent; color: var(--text);
      border-radius: 9px; padding: 9px 10px; margin-bottom: 3px; cursor: pointer;
      display: flex; align-items: center; justify-content: space-between; text-align: left;
      transition: background 0.12s, border-color 0.12s;
    }
    .w-item:hover { background: #172038; }
    .w-item.active { background: #1d2848; border-color: var(--accent); }
    .w-left { display: flex; align-items: center; gap: 9px; }
    .w-icon { font-size: 17px; width: 22px; text-align: center; }
    .w-name { font-size: 14px; font-weight: 600; }
    .w-pill {
      font-size: 11px; font-weight: 700; padding: 2px 7px; border-radius: 99px;
      background: #3a2614; color: #ffc17a; border: 1px solid #754920;
    }
    .w-pill.done { background: #123626; color: var(--ok); border-color: #276e4d; }

    .side-footer {
      margin-top: auto; padding: 12px 8px 2px; border-top: 1px solid var(--border);
      font-size: 11px; color: var(--muted); line-height: 1.5;
    }
    .dot {
      display: inline-block; width: 8px; height: 8px; border-radius: 50%;
      background: var(--ok); margin-right: 6px; vertical-align: middle;
    }
    .dot.err { background: var(--danger); }

    /* Main Workspace */
    main { display: flex; flex-direction: column; overflow: hidden; }
    .guide-bar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
      padding: 9px 18px; background: #131a2d; border-bottom: 1px solid var(--border);
    }
    .steps { display: flex; flex-wrap: wrap; gap: 14px; font-size: 12px; color: #c9d7f7; }
    .step-num {
      display: inline-flex; align-items: center; justify-content: center;
      width: 18px; height: 18px; border-radius: 50%; background: var(--accent); color: #131722;
      font-weight: 800; font-size: 11px; margin-right: 5px;
    }
    .top-actions { display: flex; align-items: center; gap: 8px; }

    .scroll-body { flex: 1; overflow-y: auto; padding: 14px 20px 44px; }

    /* Buttons */
    .btn {
      background: var(--panel-2); color: var(--text); border: 1px solid var(--border);
      border-radius: 8px; padding: 7px 13px; font-size: 13px; font-weight: 600; cursor: pointer;
      transition: background 0.12s, border-color 0.12s, transform 0.05s;
    }
    .btn:hover:not(:disabled) { border-color: var(--accent); background: #263357; }
    .btn:active:not(:disabled) { transform: translateY(1px); }
    .btn:disabled { opacity: 0.42; cursor: not-allowed; }
    .btn.primary { background: #422a16; border-color: var(--accent); color: #ffd9ad; }
    .btn.primary:hover:not(:disabled) { background: #56351a; }
    .btn.ok { background: #143d2a; border-color: #2fa66d; color: #b7fad7; }
    .btn.ok:hover:not(:disabled) { background: #1a5037; }
    .btn.info { background: #142f42; border-color: #3a94bd; color: #c7f3ff; }
    .btn.info:hover:not(:disabled) { background: #1a3f57; }
    .btn.ghost { background: transparent; border-color: #2c385c; color: var(--muted); }
    .btn.sm { padding: 5px 10px; font-size: 12px; border-radius: 6px; }

    /* Live Pixel Arena Stage */
    .stage-shell {
      background: var(--panel); border: 1px solid var(--border); border-radius: 12px;
      overflow: hidden; margin-bottom: 16px;
    }
    .stage-header {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px;
      padding: 10px 14px; background: #182138; border-bottom: 1px solid var(--border);
    }
    .stage-title { display: flex; align-items: center; gap: 8px; font-size: 16px; font-weight: 700; }
    .stage-toggles { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 12px; color: var(--muted); }
    .stage-toggles label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
    .seg { display: inline-flex; border: 1px solid var(--border); border-radius: 7px; overflow: hidden; background: #101628; }
    .seg button {
      border: 0; background: transparent; color: var(--muted); padding: 5px 10px;
      cursor: pointer; font-size: 12px; font-weight: 600;
    }
    .seg button.active { background: var(--accent); color: #121622; }
    .seg button.active.live-mode { background: var(--live); color: #0a1724; }

    .stage-canvas-wrap {
      position: relative; background: #090d17; display: flex; justify-content: center;
      padding: 8px 10px; border-bottom: 1px solid var(--border);
    }
    canvas#stageCanvas {
      width: 100%; max-width: 720px; aspect-ratio: 360 / 148;
      image-rendering: pixelated; image-rendering: crisp-edges;
      border-radius: 8px; border: 1px solid #2a375c; cursor: crosshair;
      background: #0d1220;
    }

    .scenario-strip {
      display: flex; flex-wrap: wrap; align-items: center; gap: 8px;
      padding: 10px 14px; background: #12182a;
    }
    .bgm-strip {
      display: none; flex-wrap: wrap; align-items: center; gap: 7px;
      padding: 8px 14px; background: #0f1627; border-bottom: 1px solid var(--border);
      font-size: 12px; color: #b9c8ef;
    }
    .bgm-strip.visible { display: flex; }
    .bgm-btn {
      border: 1px solid var(--border); background: #161f36; color: #b9c8ef;
      border-radius: 6px; padding: 4px 9px; font-size: 12px; font-weight: 600; cursor: pointer;
    }
    .bgm-btn:hover { border-color: #7d8fff; color: #eef3ff; }
    .bgm-btn.active { background: #2c2459; border-color: #9e8bff; color: #efeaff; }
    .bgm-vol-wrap { margin-left: auto; display: inline-flex; align-items: center; gap: 6px; font-size: 11px; color: var(--muted); }
    .strip-label { font-size: 12px; font-weight: 700; color: #b9c8ef; margin-right: 4px; }

    /* Cue Slot Tabs */
    .slot-bar {
      display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between;
      gap: 10px; margin-bottom: 12px;
    }
    .slot-tabs { display: flex; flex-wrap: wrap; gap: 6px; }
    .slot-tab {
      border: 1px solid var(--border); background: var(--panel); color: #c7d5f7;
      border-radius: 99px; padding: 7px 14px; font-size: 13px; font-weight: 600;
      cursor: pointer; display: inline-flex; align-items: center; gap: 6px;
      transition: background 0.12s, border-color 0.12s;
    }
    .slot-tab:hover { border-color: var(--accent); background: #1c2542; }
    .slot-tab.active { background: var(--accent); color: #121622; border-color: var(--accent); }
    .slot-tab .cnt {
      font-size: 11px; padding: 1px 6px; border-radius: 99px;
      background: rgba(0, 0, 0, 0.28); color: inherit;
    }

    /* Candidate Card Grid */
    .cards-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 12px;
    }
    .sfx-card {
      background: var(--panel); border: 1.5px solid var(--border); border-radius: 11px;
      padding: 13px 14px; display: flex; flex-direction: column; gap: 9px;
      cursor: pointer; transition: border-color 0.14s, background 0.14s, transform 0.08s;
      position: relative;
    }
    .sfx-card:hover { border-color: #5b72b0; background: #19223b; }
    .sfx-card.is-live { background: #131c30; border-color: #294c69; }
    .sfx-card.is-live.selected { border-color: var(--live); background: #132538; box-shadow: 0 0 0 1px var(--live); }
    .sfx-card.selected:not(.is-live) { border-color: var(--accent); background: #231d28; box-shadow: 0 0 0 1px var(--accent); }

    .card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; }
    .card-title { font-size: 15px; font-weight: 700; color: #fff; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .card-status {
      font-size: 11px; font-weight: 700; padding: 2px 8px; border-radius: 99px; white-space: nowrap;
    }
    .card-status.live { background: var(--live-soft); color: var(--live); border: 1px solid #2b6f8a; }
    .card-status.picked { background: var(--accent-soft); color: #ffc585; border: 1px solid #8a5422; }
    .card-desc { font-size: 12.5px; color: #b4c3e6; line-height: 1.45; min-height: 34px; }
    .card-tags { display: flex; flex-wrap: wrap; gap: 5px; }
    .tag {
      font-size: 11px; padding: 2px 7px; border-radius: 5px;
      background: #202a46; color: #b5c6ee; border: 1px solid #32416a;
    }
    .card-foot {
      display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: auto; padding-top: 4px;
    }
    .card-foot .spacer { flex: 1; }
    .icon-btn {
      border: 1px solid #2c385c; background: transparent; color: #8c9dc7;
      border-radius: 6px; padding: 4px 7px; font-size: 12px; cursor: pointer;
    }
    .icon-btn:hover { border-color: var(--accent); color: #fff; }
    .icon-btn.del:hover { border-color: var(--danger); color: var(--danger); }

    .empty-box {
      grid-column: 1 / -1; background: #131a2d; border: 1px dashed #344470; border-radius: 10px;
      padding: 18px; text-align: center; color: var(--muted); font-size: 13px;
    }

    /* Collapsible Advanced Drawer */
    details.adv-panel {
      margin-top: 18px; background: var(--panel); border: 1px solid var(--border);
      border-radius: 10px; padding: 10px 14px;
    }
    details.adv-panel summary {
      cursor: pointer; font-size: 13px; font-weight: 600; color: #b7c7ec; user-select: none;
    }
    .adv-grid {
      display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 12px;
    }
    @media (max-width: 900px) { .adv-grid { grid-template-columns: 1fr; } }
    .adv-box { background: #101628; border: 1px solid #243052; border-radius: 8px; padding: 10px 12px; }
    .adv-box h4 { margin: 0 0 8px; font-size: 12px; color: #c7d6f7; }
    .ctrl-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 12px; color: var(--muted); margin-bottom: 8px; }
    input[type="range"] { accent-color: var(--accent); width: 96px; }
    canvas#wave {
      width: 100%; height: 64px; display: block; background: #090d17;
      border: 1px solid #232e4f; border-radius: 6px;
    }
    .wave-meta { font-size: 11px; color: var(--muted); margin-top: 5px; font-family: ui-monospace, Consolas, monospace; }

    .domain-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 6px; margin-top: 10px; }
    .domain-chip {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      background: #101628; border: 1px solid #263254; border-radius: 6px; padding: 6px 8px; font-size: 11px;
    }

    .toast {
      position: fixed; right: 20px; bottom: 20px; max-width: 420px;
      background: #1b2745; border: 1px solid var(--accent); color: #fff;
      padding: 10px 15px; border-radius: 9px; font-size: 13px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.45); opacity: 0; transform: translateY(8px);
      pointer-events: none; transition: opacity 0.18s, transform 0.18s; z-index: 99;
    }
    .toast.show { opacity: 1; transform: translateY(0); }
  </style>
</head>
<body>
  <div class="app">
    <aside>
      <div class="brand">
        <h1>像素秘境 · 音效工坊</h1>
        <p>全 7 把武器 · 实机画面 + 音效同步</p>
      </div>
      <div id="weaponNav"></div>
      <div class="side-footer">
        <div><span class="dot" id="syncDot"></span><span id="syncText">自动同步中</span></div>
        <div style="margin-top:4px;">对话里让 Agent 批量出新声音，这里会自动出现。</div>
      </div>
    </aside>

    <main>
      <div class="guide-bar">
        <div class="steps">
          <span><span class="step-num">1</span>左侧选武器</span>
          <span><span class="step-num">2</span>点下方方案卡，看靶场画面听打击感</span>
          <span><span class="step-num">3</span>满意就点「采用此版」直接进游戏</span>
        </div>
        <div class="top-actions">
          <button class="btn ok sm" id="batchAdoptBtn" disabled>保存已选方案到游戏 (0)</button>
        </div>
      </div>

      <div class="scroll-body">
        <!-- Persistent 60fps Pixel Combat Stage (never destroyed on tab/state refresh) -->
        <section class="stage-shell">
          <div class="stage-header">
            <div class="stage-title" id="stageWeaponTitle">🚀 导弹 · 实机打击感靶场</div>
            <div class="stage-toggles">
              <span>演示音源:</span>
              <div class="seg" id="stageModeSeg">
                <button data-mode="candidate" class="active">🟠 我选中的新方案</button>
                <button data-mode="live" class="live-mode">🔵 游戏当前原版</button>
              </div>
              <label><input type="checkbox" id="chkShake" checked /> 震屏</label>
              <label><input type="checkbox" id="chkHitstop" checked /> 顿帧</label>
            </div>
          </div>

          <div class="stage-canvas-wrap">
            <canvas id="stageCanvas" title="点击画布直接试射当前音效"></canvas>
          </div>

          <div class="bgm-strip" id="bgmStrip"></div>

          <div class="scenario-strip" id="scenarioBar"></div>
        </section>

        <!-- Cue Slot Tabs + Focused Candidate Cards -->
        <div class="slot-bar">
          <div class="slot-tabs" id="slotTabs"></div>
          <div style="display:flex;gap:8px;align-items:center;" id="slotActions"></div>
        </div>

        <div class="cards-grid" id="cardsGrid"></div>

        <!-- Collapsible Advanced Tools (waveform, density mix, local WAV import, domain standalone clips) -->
        <details class="adv-panel" id="advPanel">
          <summary>更多工具与参数（波形 / 战斗密度档 / 音量音高 / 导入本地 WAV / 重建音库）</summary>
          <div class="adv-grid">
            <div class="adv-box">
              <h4>试听参数与战斗密度</h4>
              <div class="ctrl-row">
                <span>密度档位:</span>
                <div class="seg" id="mixSeg">
                  <button data-mix="normal" class="active">常规 normal</button>
                  <button data-mix="crowd">群怪 crowd</button>
                  <button data-mix="fast">高攻速 fast</button>
                </div>
              </div>
              <div class="ctrl-row">
                <span>音量</span>
                <input id="vol" type="range" min="0.1" max="1.6" step="0.05" value="1" />
                <span id="volVal">100%</span>
                <span style="margin-left:8px;">音高</span>
                <input id="rate" type="range" min="0.75" max="1.25" step="0.02" value="1" />
                <span id="rateVal">1.00x</span>
              </div>
              <div class="ctrl-row" style="margin-bottom:0;">
                <button class="btn sm ghost" id="rebuildBtn">手动重建线上音库</button>
                <span id="bankMeta" style="font-size:11px;"></span>
              </div>
            </div>

            <div class="adv-box">
              <h4>实时波形与导入外部 WAV 到当前槽位</h4>
              <canvas id="wave" width="460" height="64"></canvas>
              <div class="wave-meta" id="waveInfo">试听任意音效后显示波形与响度</div>
              <div class="ctrl-row" style="margin-top:8px;margin-bottom:0;">
                <span>导入 .wav 到 <strong id="importCueName">blast</strong>:</span>
                <input id="importWavInput" type="file" accept=".wav,audio/wav" style="font-size:11px;" />
              </div>
            </div>
          </div>
          <div id="domainExtraWrap"></div>
        </details>
      </div>
    </main>
  </div>

  <div class="toast" id="toast"></div>
  <script src="/stage.js"></script>
  <script>
    const PROF_ORDER = ["射手", "战士", "法师"];
    const DEFAULT_CUE = {
      missile: "blast",
      laser: "laserMeltdown",
      charged: "pierce",
      katana: "katanaHit",
      greatsword: "heavyStrike",
      arcane: "fire",
      domain: "collapse",
    };

    let state = null;
    let selectedWeapon = "missile";
    let selectedCue = "blast";
    let currentMix = "normal";
    let scenarioUseCandidates = true;
    const picked = new Map(); // Map<cueName, candidateId>

    let ac = null;
    let master = null;
    let bgmBus = null;
    let bgmTracks = [];
    let activeBgmId = "";
    let activeBgmNode = null;
    let activeBgmGain = null;
    let activeBgmBaseVol = 0.65;
    let bgmUserVol = 0.7;
    let bgmReqSeq = 0;
    let bankBuf = null;
    let bankUrlLoaded = "";
    const audioCache = new Map();
    const rr = new Map();
    let toastTimer = null;

    const $ = (id) => document.getElementById(id);
    const stage = new window.PixelRogueStage($("stageCanvas"));

    function showToast(msg, ms = 2600) {
      const el = $("toast");
      el.textContent = msg;
      el.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => el.classList.remove("show"), ms);
    }

    function ensureAudio() {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain();
        master.gain.value = Number($("vol").value) * 0.45;
        master.connect(ac.destination);
        bgmBus = ac.createGain();
        bgmBus.gain.value = Number($("vol").value) * 0.45 * bgmUserVol;
        bgmBus.connect(ac.destination);
      }
      if (ac.state === "suspended") ac.resume();
    }

    function stopBgm(fadeSec = 0.25) {
      bgmReqSeq++;
      activeBgmId = "";
      if (activeBgmNode && activeBgmGain && ac) {
        const node = activeBgmNode;
        const g = activeBgmGain;
        const now = ac.currentTime;
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(g.gain.value, now);
        g.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        setTimeout(() => { try { node.stop(); } catch {} }, Math.round((fadeSec + 0.05) * 1000));
      }
      activeBgmNode = null;
      activeBgmGain = null;
      renderBgmStrip();
    }

    async function selectBgm(trackId) {
      if (!trackId) {
        stopBgm();
        return;
      }
      const track = bgmTracks.find((t) => t.id === trackId);
      if (!track) return;
      const seq = ++bgmReqSeq;
      activeBgmId = track.id;
      activeBgmBaseVol = Number(track.defaultVol ?? 0.65);
      renderBgmStrip();
      try {
        const buf = await fetchAudioBuffer(track.url);
        if (seq !== bgmReqSeq) return;
        ensureAudio();
        const prevNode = activeBgmNode;
        const prevGain = activeBgmGain;
        const now = ac.currentTime;
        if (prevNode && prevGain) {
          prevGain.gain.cancelScheduledValues(now);
          prevGain.gain.setValueAtTime(prevGain.gain.value, now);
          prevGain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
          setTimeout(() => { try { prevNode.stop(); } catch {} }, 420);
        }
        const src = ac.createBufferSource();
        const g = ac.createGain();
        src.buffer = buf;
        src.loop = true;
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(activeBgmBaseVol, now + 0.35);
        src.connect(g).connect(bgmBus);
        src.start(now);
        activeBgmNode = src;
        activeBgmGain = g;
      } catch (err) {
        showToast("加载 BGM 失败: " + err.message, 3200);
        if (seq === bgmReqSeq) stopBgm(0.05);
      }
    }

    function renderBgmStrip() {
      const strip = $("bgmStrip");
      if (!strip) return;
      if (!bgmTracks.length) {
        strip.classList.remove("visible");
        return;
      }
      strip.classList.add("visible");
      strip.innerHTML = '<span class="strip-label">🎵 路线 B 实机 BGM 伴奏:</span>';
      const offBtn = document.createElement("button");
      offBtn.className = "bgm-btn" + (!activeBgmId ? " active" : "");
      offBtn.textContent = "🔇 关";
      offBtn.onclick = () => stopBgm();
      strip.appendChild(offBtn);

      for (const t of bgmTracks) {
        const b = document.createElement("button");
        b.className = "bgm-btn" + (activeBgmId === t.id ? " active" : "");
        b.textContent = t.label;
        b.title = (t.trackTitle || t.label) + (t.author ? " · " + t.author : "");
        b.onclick = () => {
          if (activeBgmId === t.id) stopBgm();
          else void selectBgm(t.id);
        };
        strip.appendChild(b);
      }

      const volWrap = document.createElement("span");
      volWrap.className = "bgm-vol-wrap";
      volWrap.innerHTML = '<span>BGM 音量</span><input id="bgmVolRange" type="range" min="0.1" max="1.2" step="0.05" value="' + bgmUserVol.toFixed(2) + '" style="width:76px;" /><span id="bgmVolText">' + Math.round(bgmUserVol * 100) + '%</span>';
      strip.appendChild(volWrap);
      const slider = volWrap.querySelector("#bgmVolRange");
      const label = volWrap.querySelector("#bgmVolText");
      slider.oninput = () => {
        bgmUserVol = Number(slider.value);
        label.textContent = Math.round(bgmUserVol * 100) + "%";
        if (bgmBus) bgmBus.gain.value = Number($("vol").value) * 0.45 * bgmUserVol;
      };
    }

    async function loadBgmTracks() {
      try {
        const res = await fetch("/api/bgm-tracks");
        if (!res.ok) return;
        const data = await res.json();
        bgmTracks = Array.isArray(data.tracks) ? data.tracks : [];
        renderBgmStrip();
      } catch {}
    }

    async function loadBankIfNeeded(url) {
      if (!url || url === bankUrlLoaded) return;
      ensureAudio();
      const res = await fetch(url);
      if (!res.ok) throw new Error("加载音库失败 HTTP " + res.status);
      bankBuf = await ac.decodeAudioData(await res.arrayBuffer());
      bankUrlLoaded = url;
    }

    async function fetchAudioBuffer(url) {
      if (audioCache.has(url)) return audioCache.get(url);
      ensureAudio();
      const res = await fetch(url);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const buf = await ac.decodeAudioData(await res.arrayBuffer());
      audioCache.set(url, buf);
      return buf;
    }

    function drawWave(buf, startSec, durSec, label, color) {
      const cvs = $("wave");
      if (!cvs || !buf) return;
      const ctx = cvs.getContext("2d");
      const w = cvs.width, h = cvs.height;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "#1f2a47";
      ctx.beginPath(); ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2); ctx.stroke();
      const ch = buf.getChannelData(0);
      const s0 = Math.max(0, Math.floor(startSec * buf.sampleRate));
      const len = Math.min(ch.length - s0, Math.max(1, Math.floor(durSec * buf.sampleRate)));
      let peak = 0;
      ctx.fillStyle = color || "#ff9a3d";
      for (let x = 0; x < w; x++) {
        const i0 = s0 + Math.floor((x / w) * len);
        const i1 = s0 + Math.max(i0 - s0 + 1, Math.floor(((x + 1) / w) * len));
        let lo = 1, hi = -1;
        for (let i = i0; i < i1 && i < ch.length; i++) {
          const v = ch[i];
          if (v < lo) lo = v;
          if (v > hi) hi = v;
          if (Math.abs(v) > peak) peak = Math.abs(v);
        }
        const y1 = (0.5 - hi * 0.45) * h;
        const y2 = (0.5 - lo * 0.45) * h;
        ctx.fillRect(x, y1, 1, Math.max(1, y2 - y1));
      }
      $("waveInfo").textContent = label + " · " + Math.round(durSec * 1000) + "ms · peak " + peak.toFixed(2);
    }

    async function playLiveCue(cueName, opts = {}) {
      if (!state) return 0;
      await loadBankIfNeeded(state.bank.url);
      const cue = state.cues[cueName];
      if (!cue || !bankBuf) return 0;
      ensureAudio();
      const idx = opts.take !== undefined ? opts.take : (rr.get("live:" + cueName) || 0);
      if (opts.take === undefined) rr.set("live:" + cueName, (idx + 1) % cue.live.count);

      const mix = opts.mix || currentMix;
      const start = cue.live[mix] + idx * (cue.live.length + 0.01);
      const src = ac.createBufferSource();
      const g = ac.createGain();
      src.buffer = bankBuf;
      src.playbackRate.value = (opts.rate || 1) * Number($("rate").value);
      g.gain.value = opts.level ?? 1;
      src.connect(g).connect(master);
      src.start(ac.currentTime + (opts.delay || 0), start, cue.live.length);

      if (!opts.skipVisual) {
        stage.triggerCue(cueName, {
          delay: opts.delay || 0,
          label: opts.banner || ("🔵 游戏原版 · " + cue.label),
          color: "#58dfff",
        });
      }
      if (!opts.silentWave) {
        setTimeout(() => drawWave(bankBuf, start, cue.live.length, "线上原版 " + cueName, "#58dfff"), Math.round((opts.delay || 0) * 1000));
      }
      return cue.live.length;
    }

    async function playCandidateCue(cueName, candId, opts = {}) {
      if (!state) return 0;
      const cue = state.cues[cueName];
      const cand = cue?.candidates.find((c) => c.id === candId);
      if (!cand) return playLiveCue(cueName, opts);
      const key = "cand:" + cueName + ":" + candId;
      const idx = opts.take !== undefined ? opts.take : (rr.get(key) || 0);
      if (opts.take === undefined) rr.set(key, (idx + 1) % cand.takes.length);

      const file = cand.takes[idx % cand.takes.length];
      const url = "/media/candidates/" + encodeURIComponent(cueName) + "/" + encodeURIComponent(candId) + "/" + encodeURIComponent(file) + "?v=" + cand.mtimeMs;
      const buf = await fetchAudioBuffer(url);
      ensureAudio();
      const src = ac.createBufferSource();
      const g = ac.createGain();
      src.buffer = buf;
      src.playbackRate.value = (opts.rate || 1) * Number($("rate").value);
      g.gain.value = opts.level ?? 1;
      src.connect(g).connect(master);
      src.start(ac.currentTime + (opts.delay || 0));

      if (!opts.skipVisual) {
        stage.triggerCue(cueName, {
          delay: opts.delay || 0,
          label: opts.banner || ("🟠 候选 · " + cand.title),
          color: "#ff9a3d",
        });
      }
      if (!opts.silentWave) {
        setTimeout(() => drawWave(buf, 0, buf.duration, "候选 " + cand.title, "#ff9a3d"), Math.round((opts.delay || 0) * 1000));
      }
      return buf.duration;
    }

    async function playAB(cueName, candId) {
      const cand = state.cues[cueName]?.candidates.find((c) => c.id === candId);
      stage.clearScheduled();
      const liveLen = (await playLiveCue(cueName, { delay: 0, banner: "[A] 游戏当前原版" })) || 0.4;
      const gap = Math.max(0.55, liveLen + 0.22);
      await playCandidateCue(cueName, candId, { delay: gap, banner: "[B] 候选 · " + (cand ? cand.title : candId) });
    }

    async function runScenario(scenario) {
      if (!state) return;
      await loadBankIfNeeded(state.bank.url);
      const preloads = new Set();
      for (const step of scenario.steps) {
        const candId = scenarioUseCandidates ? picked.get(step.cue) : null;
        if (candId) {
          const cand = state.cues[step.cue]?.candidates.find((c) => c.id === candId);
          if (cand) {
            for (const f of cand.takes) {
              preloads.add("/media/candidates/" + encodeURIComponent(step.cue) + "/" + encodeURIComponent(candId) + "/" + encodeURIComponent(f) + "?v=" + cand.mtimeMs);
            }
          }
        }
      }
      await Promise.all([...preloads].map((u) => fetchAudioBuffer(u)));

      stage.triggerScenario(scenario, scenarioUseCandidates ? "🟠 使用已选新方案" : "🔵 使用游戏原版");
      const lastIdx = scenario.steps.length - 1;
      for (let i = 0; i < scenario.steps.length; i++) {
        const step = scenario.steps[i];
        const candId = scenarioUseCandidates ? picked.get(step.cue) : null;
        const opts = { delay: step.delay, level: step.level ?? 1, rate: step.rate ?? 1, skipVisual: true, silentWave: i !== lastIdx };
        if (candId) {
          void playCandidateCue(step.cue, candId, opts);
        } else {
          void playLiveCue(step.cue, opts);
        }
      }
    }

    function playCurrentSlotQuick() {
      const candId = scenarioUseCandidates ? picked.get(selectedCue) : null;
      if (candId) {
        void playCandidateCue(selectedCue, candId);
      } else {
        void playLiveCue(selectedCue);
      }
    }

    async function apiPost(path, body) {
      const res = await fetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || data.error) throw new Error(data.error || "请求失败 HTTP " + res.status);
      return data;
    }

    function syncStageHeader(w) {
      stage.setWeapon(w.id);
      $("stageWeaponTitle").textContent = w.icon + " " + w.name + " · 实机打击感靶场";
      $("bankMeta").textContent = "音库 " + (state.bank.size / 1024).toFixed(0) + " KB";
      $("importCueName").textContent = selectedCue;

      const bar = $("scenarioBar");
      bar.innerHTML = '<span class="strip-label">实机连招演示:</span>';
      for (const sc of w.scenarios) {
        const b = document.createElement("button");
        b.className = "btn info sm";
        b.textContent = "▶ " + sc.label;
        b.onclick = () => runScenario(sc).catch((e) => showToast("播放失败: " + e.message));
        bar.appendChild(b);
      }
      const fireCur = document.createElement("button");
      fireCur.className = "btn primary sm";
      fireCur.textContent = "🎯 单发试射当前槽位";
      fireCur.onclick = () => playCurrentSlotQuick();
      bar.appendChild(fireCur);
    }

    function renderSidebar() {
      const nav = $("weaponNav");
      nav.innerHTML = "";
      for (const prof of PROF_ORDER) {
        const list = state.weapons.filter((w) => w.prof === prof);
        if (!list.length) continue;
        const lbl = document.createElement("div");
        lbl.className = "prof-label";
        lbl.textContent = prof;
        nav.appendChild(lbl);

        for (const w of list) {
          const btn = document.createElement("button");
          btn.className = "w-item" + (w.id === selectedWeapon ? " active" : "");
          let badge = "";
          if (w.candidateCount > 0) badge = '<span class="w-pill">' + w.candidateCount + ' 候选</span>';
          else if (w.wavCount > 0) badge = '<span class="w-pill done">已定制</span>';
          btn.innerHTML =
            '<span class="w-left"><span class="w-icon">' + w.icon + '</span><span class="w-name">' + w.name + '</span></span>' +
            badge;
          btn.onclick = () => {
            selectedWeapon = w.id;
            const preferred = DEFAULT_CUE[w.id];
            selectedCue = w.cues.includes(preferred) ? preferred : w.cues[0];
            renderAll();
          };
          nav.appendChild(btn);
        }
      }
    }

    function renderSlotTabs(w) {
      if (!w.cues.includes(selectedCue)) {
        selectedCue = w.cues.includes(DEFAULT_CUE[w.id]) ? DEFAULT_CUE[w.id] : w.cues[0];
      }
      const tabs = $("slotTabs");
      tabs.innerHTML = "";
      for (const cn of w.cues) {
        const c = state.cues[cn];
        const b = document.createElement("button");
        b.className = "slot-tab" + (cn === selectedCue ? " active" : "");
        const countBadge = c.candidates.length > 0 ? '<span class="cnt">' + c.candidates.length + '</span>' : "";
        const pickDot = picked.has(cn) ? "● " : "";
        b.innerHTML = pickDot + c.label + countBadge;
        b.onclick = () => { selectedCue = cn; renderWeaponSection(); };
        tabs.appendChild(b);
      }

      const act = $("slotActions");
      act.innerHTML = "";
      if (w.hasPresets) {
        const gen = document.createElement("button");
        gen.className = "btn primary sm";
        gen.textContent = "⚡ 批量生成本武器预设";
        gen.onclick = async () => {
          gen.disabled = true;
          try {
            const r = await apiPost("/api/generate-preset", { weapon: w.id });
            showToast("已批量生成 " + r.generated.length + " 组候选！");
            await refreshState(true);
          } catch (err) { showToast("生成失败: " + err.message, 3800); }
          finally { gen.disabled = false; }
        };
        act.appendChild(gen);
      }
    }

    function renderCards(w) {
      const grid = $("cardsGrid");
      grid.innerHTML = "";
      const cue = state.cues[selectedCue];
      if (!cue) return;

      // Card 1: Current Live Game Version
      const liveCard = document.createElement("div");
      const liveSelected = !picked.has(cue.name);
      liveCard.className = "sfx-card is-live" + (liveSelected ? " selected" : "");
      liveCard.onclick = (e) => {
        if (e.target.closest("button")) return;
        picked.delete(cue.name);
        updateBatchAdoptButton();
        renderWeaponSection();
        void playLiveCue(cue.name);
      };
      liveCard.innerHTML =
        '<div class="card-top">' +
          '<div class="card-title">🔵 当前游戏原版</div>' +
          '<span class="card-status live">' + (cue.source === "wav" ? "已采纳定制版" : "内置默认版") + '</span>' +
        '</div>' +
        '<div class="card-desc">游戏里现在实际播放的声音（' + Math.round(cue.live.length * 1000) + 'ms · ' + cue.live.count + ' 个变体）。点卡片立刻在上方靶场播放。</div>';

      const liveFoot = document.createElement("div");
      liveFoot.className = "card-foot";
      const playLiveBtn = document.createElement("button");
      playLiveBtn.className = "btn info sm";
      playLiveBtn.textContent = "▶ 试听原版";
      playLiveBtn.onclick = () => {
        picked.delete(cue.name);
        updateBatchAdoptButton();
        renderWeaponSection();
        void playLiveCue(cue.name);
      };
      liveFoot.appendChild(playLiveBtn);

      if (cue.source === "wav") {
        const revBtn = document.createElement("button");
        revBtn.className = "btn ghost sm";
        revBtn.textContent = "还原内置默认";
        revBtn.onclick = async () => {
          try {
            await apiPost("/api/revert", { cue: cue.name });
            showToast(cue.label + " 已还原为内置默认合成");
            await refreshState(true);
          } catch (err) { showToast("还原失败: " + err.message, 3800); }
        };
        liveFoot.appendChild(revBtn);
      }
      liveCard.appendChild(liveFoot);
      grid.appendChild(liveCard);

      // Candidate Cards
      if (!cue.candidates.length) {
        const empty = document.createElement("div");
        empty.className = "empty-box";
        empty.innerHTML =
          '「' + cue.label + '」目前还没有新候选。<br/>' +
          '可以直接在聊天框对我说：<strong>“帮我给 ' + w.name + ' 的 ' + cue.label + ' (' + cue.name + ') 批量生成 4 版新音效”</strong>，生成后会自动出现在这里。';
        grid.appendChild(empty);
        return;
      }

      for (const cand of cue.candidates) {
        const isPicked = picked.get(cue.name) === cand.id;
        const card = document.createElement("div");
        card.className = "sfx-card" + (isPicked ? " selected" : "");
        card.onclick = (e) => {
          if (e.target.closest("button")) return;
          picked.set(cue.name, cand.id);
          scenarioUseCandidates = true;
          syncStageModeToggle();
          updateBatchAdoptButton();
          renderWeaponSection();
          void playCandidateCue(cue.name, cand.id);
        };

        const tagsHtml = (cand.tags || []).map((t) => '<span class="tag">' + t + '</span>').join("");
        card.innerHTML =
          '<div class="card-top">' +
            '<div class="card-title">' + cand.title + '</div>' +
            (isPicked ? '<span class="card-status picked">当前试听中</span>' : '<span style="font-size:11px;color:#7f90ba;">' + Math.round(cand.duration * 1000) + 'ms</span>') +
          '</div>' +
          '<div class="card-desc">' + (cand.description || "点卡片即可在上方靶场同步试听效果") + '</div>' +
          (tagsHtml ? '<div class="card-tags">' + tagsHtml + '</div>' : '');

        const foot = document.createElement("div");
        foot.className = "card-foot";

        const listenBtn = document.createElement("button");
        listenBtn.className = "btn primary sm";
        listenBtn.textContent = "▶ 试听";
        listenBtn.onclick = () => {
          picked.set(cue.name, cand.id);
          scenarioUseCandidates = true;
          syncStageModeToggle();
          updateBatchAdoptButton();
          renderWeaponSection();
          void playCandidateCue(cue.name, cand.id);
        };
        foot.appendChild(listenBtn);

        const abBtn = document.createElement("button");
        abBtn.className = "btn info sm";
        abBtn.textContent = "A/B 对比原版";
        abBtn.onclick = () => {
          picked.set(cue.name, cand.id);
          updateBatchAdoptButton();
          renderWeaponSection();
          void playAB(cue.name, cand.id);
        };
        foot.appendChild(abBtn);

        const adoptBtn = document.createElement("button");
        adoptBtn.className = "btn ok sm";
        adoptBtn.textContent = "✓ 采用此版";
        adoptBtn.onclick = async () => {
          adoptBtn.disabled = true;
          try {
            await apiPost("/api/adopt", { selections: [{ cue: cue.name, candidateId: cand.id }] });
            showToast("已采用「" + cand.title + "」并写入游戏音库！");
            await refreshState(true);
          } catch (err) { showToast("采纳失败: " + err.message, 4000); }
          finally { adoptBtn.disabled = false; }
        };
        foot.appendChild(adoptBtn);

        const sp = document.createElement("span");
        sp.className = "spacer";
        foot.appendChild(sp);

        const fbBtn = document.createElement("button");
        fbBtn.className = "icon-btn";
        fbBtn.textContent = "💬";
        fbBtn.title = "复制修改反馈发给 Agent";
        fbBtn.onclick = () => {
          const msg = "针对【" + w.name + " / " + cue.label + " (" + cue.name + ")】，候选 " + cand.id + "（" + cand.title + "）最接近我想要的手感，请基于它再批量出 4 版，我希望：";
          navigator.clipboard?.writeText(msg).then(() => showToast("已复制反馈模板，粘贴到聊天框接着说想怎么调就行！"));
        };
        foot.appendChild(fbBtn);

        const delBtn = document.createElement("button");
        delBtn.className = "icon-btn del";
        delBtn.textContent = "✕";
        delBtn.title = "删除该候选";
        delBtn.onclick = async () => {
          try {
            await apiPost("/api/delete-candidate", { cue: cue.name, candidateId: cand.id });
            if (picked.get(cue.name) === cand.id) picked.delete(cue.name);
            showToast("已删除候选「" + cand.title + "」");
            await refreshState(true);
          } catch (err) { showToast("删除失败: " + err.message, 3800); }
        };
        foot.appendChild(delBtn);

        card.appendChild(foot);
        grid.appendChild(card);
      }
    }

    function renderDomainExtra(w) {
      const wrap = $("domainExtraWrap");
      wrap.innerHTML = "";
      if (!w.hasDomainClips || !state.domainClips.length) return;
      const box = document.createElement("div");
      box.style.marginTop = "14px";
      box.innerHTML = '<h4 style="margin:0 0 8px;font-size:12px;color:#c7d6f7;">坍缩领域独立音频资产（' + state.domainClips.length + ' 条 OGG/WAV）</h4>';
      const grid = document.createElement("div");
      grid.className = "domain-grid";
      for (const clip of state.domainClips) {
        const chip = document.createElement("div");
        chip.className = "domain-chip";
        chip.innerHTML = '<span style="font-family:ui-monospace,Consolas,monospace">' + clip.id + '</span>';
        const b = document.createElement("button");
        b.className = "btn sm";
        b.textContent = "▶ " + Math.round(clip.duration * 1000) + "ms";
        b.disabled = !clip.available;
        b.onclick = async () => {
          try {
            const buf = await fetchAudioBuffer(clip.url);
            ensureAudio();
            const src = ac.createBufferSource();
            const g = ac.createGain();
            src.buffer = buf;
            g.gain.value = 1;
            src.connect(g).connect(master);
            src.start();
            stage.triggerCue("collapse", { label: "领域独立音 · " + clip.id, color: "#c07bff" });
            drawWave(buf, 0, buf.duration, "领域独立音 " + clip.id, "#c07bff");
          } catch (err) { showToast("播放失败: " + err.message); }
        };
        chip.appendChild(b);
        grid.appendChild(chip);
      }
      box.appendChild(grid);
      wrap.appendChild(box);
    }

    function updateBatchAdoptButton() {
      if (state) {
        for (const [cue, cid] of [...picked.entries()]) {
          if (!state.cues[cue]?.candidates.some((c) => c.id === cid)) picked.delete(cue);
        }
      }
      const btn = $("batchAdoptBtn");
      btn.textContent = "保存已选方案到游戏 (" + picked.size + ")";
      btn.disabled = picked.size === 0;
    }

    function syncStageModeToggle() {
      for (const b of $("stageModeSeg").querySelectorAll("button")) {
        const isCand = b.dataset.mode === "candidate";
        b.classList.toggle("active", isCand ? scenarioUseCandidates : !scenarioUseCandidates);
      }
    }

    function renderWeaponSection() {
      const w = state.weapons.find((x) => x.id === selectedWeapon) || state.weapons[0];
      if (!w) return;
      renderSlotTabs(w);
      syncStageHeader(w);
      renderCards(w);
      renderDomainExtra(w);
    }

    function renderAll() {
      updateBatchAdoptButton();
      renderSidebar();
      renderWeaponSection();
    }

    async function refreshState(forceRender = false) {
      try {
        const res = await fetch("/api/state");
        if (!res.ok) throw new Error("HTTP " + res.status);
        const next = await res.json();
        const changed = !state || next.revision !== state.revision;
        const first = !state;
        state = next;
        $("syncDot").className = "dot";
        $("syncText").textContent = "已实时同步";
        if (first) {
          // On first load, auto-select the first available candidate for missile/other cues if user hasn't chosen yet?
          // Keep live default, or let clicking any card immediately preview & pick it!
          renderAll();
        } else if (changed || forceRender) {
          if (changed && !forceRender) showToast("检测到 Agent 新生成的候选音效，已自动刷新！");
          if (state.bank.url !== bankUrlLoaded) bankUrlLoaded = "";
          renderAll();
        }
      } catch (err) {
        $("syncDot").className = "dot err";
        $("syncText").textContent = "未连接服务";
      }
    }

    // Event bindings
    $("stageCanvas").addEventListener("click", () => playCurrentSlotQuick());
    $("stageModeSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-mode]");
      if (!b) return;
      scenarioUseCandidates = b.dataset.mode === "candidate";
      syncStageModeToggle();
    });
    $("chkShake").onchange = () => { stage.shakeEnabled = $("chkShake").checked; };
    $("chkHitstop").onchange = () => { stage.hitstopEnabled = $("chkHitstop").checked; };

    $("mixSeg").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-mix]");
      if (!b) return;
      currentMix = b.dataset.mix;
      for (const x of $("mixSeg").querySelectorAll("button")) x.classList.toggle("active", x === b);
    });
    $("vol").addEventListener("input", () => {
      const v = Number($("vol").value);
      $("volVal").textContent = Math.round(v * 100) + "%";
      if (master) master.gain.value = v * 0.45;
      if (bgmBus) bgmBus.gain.value = v * 0.45 * bgmUserVol;
    });
    $("rate").addEventListener("input", () => {
      $("rateVal").textContent = Number($("rate").value).toFixed(2) + "x";
    });
    $("rebuildBtn").onclick = async () => {
      const btn = $("rebuildBtn");
      btn.disabled = true;
      try {
        await apiPost("/api/rebuild", {});
        showToast("线上音库 attacks-v1.wav 已重建！");
        await refreshState(true);
      } catch (err) { showToast("重建失败: " + err.message, 3800); }
      finally { btn.disabled = false; }
    };
    $("batchAdoptBtn").onclick = async () => {
      if (!picked.size) return;
      const btn = $("batchAdoptBtn");
      btn.disabled = true;
      try {
        const selections = [...picked.entries()].map(([cue, candidateId]) => ({ cue, candidateId }));
        await apiPost("/api/adopt", { selections });
        showToast("已将 " + selections.length + " 项新音效写入游戏并更新音库！");
        await refreshState(true);
      } catch (err) { showToast("保存失败: " + err.message, 4000); }
      finally { updateBatchAdoptButton(); }
    };
    $("importWavInput").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        let bin = "";
        for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
        const safeId = ("import-" + f.name.replace(/\.wav$/i, "").replace(/[^a-zA-Z0-9_-]+/g, "-")).slice(0, 48);
        await apiPost("/api/import-wav", {
          cue: selectedCue,
          id: safeId,
          title: f.name.replace(/\.wav$/i, ""),
          wavBase64: btoa(bin),
        });
        showToast("已导入「" + f.name + "」到当前槽位候选区！");
        e.target.value = "";
        await refreshState(true);
      } catch (err) { showToast("导入失败: " + err.message, 4000); }
    };

    loadBgmTracks();
    refreshState(true);
    setInterval(() => refreshState(false), 1800);
  </script>
</body>
</html>
`;
}
