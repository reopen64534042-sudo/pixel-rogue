// Browser-side 60fps pixel-art combat stage synced to Pixel Rogue SFX Studio audio.
// Loads real Pixel Rogue character sprites, monsters, arena floor, and VFX strips
// from `/game-assets/...` so you can judge true hit-feel ("打击感") with eyes + ears together.

export function renderStageScript() {
  return `// Pixel Rogue SFX Studio — Synchronized Pixel Combat Stage
(function () {
  const LOGIC_W = 360;
  const LOGIC_H = 148;

  const ASSET_URLS = {
    floor: "/game-assets/expedition/field-1.png",
    shooter: "/game-assets/expedition/shooter.png",
    firearms: "/game-assets/expedition/firearms.png",
    katana: "/game-assets/expedition/katana.png",
    greatsword: "/game-assets/expedition/greatsword.png",
    mage: "/game-assets/expedition/mage.png",
    domain: "/game-assets/expedition/domain.png",
    mBruteElite: "/game-assets/sprites/brute_elite.png",
    mBrute: "/game-assets/sprites/brute.png",
    mBulwark: "/game-assets/sprites/bulwark.png",
    mSlime: "/game-assets/sprites/slime.png",
    vMissileBlast: "/game-assets/vfx/missile/blast.png",
    vMissileMicro: "/game-assets/vfx/missile/micro-blast.png",
    vMissileIon: "/game-assets/vfx/missile/ion-blast.png",
    vMissileBody: "/game-assets/vfx/missile/body.png",
    vMissileMicroBody: "/game-assets/vfx/missile/micro-body.png",
    vMissileIgnite: "/game-assets/vfx/missile/ignite.png",
    vMissileArc: "/game-assets/vfx/missile/arc.png",
    vLaserBeam: "/game-assets/vfx/laser/beam-flow.png",
    vLaserCollapse: "/game-assets/vfx/laser/collapse.png",
    vLaserMeltdown: "/game-assets/vfx/laser/meltdown.png",
    vKatanaSlash: "/game-assets/vfx/katana-slash-112x112-6f.png",
    vKatanaSpin: "/game-assets/vfx/katana-spin-112x112-6f.png",
    vGsSweep: "/game-assets/vfx/greatsword-sweep-96x96-10f.png",
    vGsHeavy: "/game-assets/vfx/greatsword-heavy-144x144-10f.png",
    vMageElem: "/game-assets/vfx/mage-elemental-48x48.png",
    vDomainField: "/game-assets/vfx/domain/field-128.png",
    vDomainHole: "/game-assets/vfx/domain/blackhole-128.png",
    vDomainImpact: "/game-assets/vfx/domain/impact-128.png",
  };

  class CombatStage {
    constructor(canvas) {
      this.canvas = canvas;
      this.canvas.width = LOGIC_W;
      this.canvas.height = LOGIC_H;
      this.ctx = canvas.getContext("2d");
      this.ctx.imageSmoothingEnabled = false;

      this.weapon = "missile";
      this.shakeEnabled = true;
      this.hitstopEnabled = true;

      this.images = {};
      this.loadAssets();

      this.time = 0;
      this.lastTs = performance.now();
      this.hitstop = 0;
      this.shake = 0;
      this.banner = { text: "", color: "#ff9a3d", t: 0, max: 0.9 };

      this.hero = { x: 64, y: 92, baseX: 64, baseY: 92, recoil: 0, lunge: 0, flash: 0 };
      this.dummies = this.makeDummies();
      this.projectiles = [];
      this.effects = [];
      this.particles = [];
      this.popups = [];
      this.beams = [];
      this.blackHole = null;
      this.scheduled = [];

      this.running = true;
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    }

    makeDummies() {
      return [
        { id: 0, sprite: "mBruteElite", baseX: 256, baseY: 88, x: 256, y: 88, scale: 2.4, flash: 0, kx: 0, ky: 0, phase: 0 },
        { id: 1, sprite: "mBrute", baseX: 294, baseY: 64, x: 294, y: 64, scale: 1.9, flash: 0, kx: 0, ky: 0, phase: 1.5 },
        { id: 2, sprite: "mBulwark", baseX: 300, baseY: 112, x: 300, y: 112, scale: 1.9, flash: 0, kx: 0, ky: 0, phase: 2.8 },
        { id: 3, sprite: "mSlime", baseX: 224, baseY: 110, x: 224, y: 110, scale: 1.8, flash: 0, kx: 0, ky: 0, phase: 4.1 },
      ];
    }

    loadAssets() {
      for (const [k, url] of Object.entries(ASSET_URLS)) {
        const img = new Image();
        img.src = url;
        this.images[k] = img;
      }
    }

    ready(key) {
      const img = this.images[key];
      return img && img.complete && img.naturalWidth > 0 ? img : null;
    }

    setWeapon(weaponId) {
      if (this.weapon === weaponId) return;
      this.weapon = weaponId;
      this.projectiles.length = 0;
      this.effects.length = 0;
      this.beams.length = 0;
      this.blackHole = null;
      this.clearScheduled();
      const melee = weaponId === "katana" || weaponId === "greatsword";
      this.hero.baseX = melee ? 186 : 64;
      this.hero.x = this.hero.baseX;
    }

    setBanner(text, color) {
      this.banner = { text, color: color || "#ff9a3d", t: 0, max: 1.1 };
    }

    clearScheduled() {
      for (const id of this.scheduled) clearTimeout(id);
      this.scheduled.length = 0;
    }

    schedule(delaySec, fn) {
      if (!delaySec || delaySec <= 0.001) {
        fn();
        return;
      }
      const id = setTimeout(() => {
        const idx = this.scheduled.indexOf(id);
        if (idx >= 0) this.scheduled.splice(idx, 1);
        fn();
      }, Math.round(delaySec * 1000));
      this.scheduled.push(id);
    }

    addShake(amount) {
      if (!this.shakeEnabled) return;
      this.shake = Math.min(9, Math.max(this.shake, amount));
    }

    addHitstop(sec) {
      if (!this.hitstopEnabled) return;
      this.hitstop = Math.max(this.hitstop, sec);
    }

    hitDummies(cx, cy, radius, opts = {}) {
      const { knock = 10, dmg = 120, color = "#ffd24a", crit = false } = opts;
      let any = false;
      for (const d of this.dummies) {
        const dist = Math.hypot(d.x - cx, d.y - cy);
        if (dist <= radius) {
          any = true;
          d.flash = 0.14;
          const ang = Math.atan2(d.y - cy, d.x - cx) || 0;
          d.kx += Math.cos(ang) * knock * (0.7 + Math.random() * 0.45);
          d.ky += Math.sin(ang) * knock * 0.5;
          const val = Math.round(dmg * (0.9 + Math.random() * 0.22));
          this.popups.push({
            x: d.x + (Math.random() - 0.5) * 10,
            y: d.y - 16,
            vy: -36,
            text: crit ? val + "!" : String(val),
            color,
            crit,
            t: 0,
            max: 0.62,
          });
        }
      }
      if (!any) {
        const d = this.dummies[0];
        d.flash = 0.14;
        d.kx += knock;
      }
    }

    spawnSparks(x, y, count, colors, speed = 95, life = 0.28) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = speed * (0.35 + Math.random() * 0.9);
        this.particles.push({
          x,
          y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 12,
          g: 150,
          size: Math.random() > 0.55 ? 2 : 1,
          color: colors[i % colors.length],
          t: 0,
          max: life * (0.65 + Math.random() * 0.6),
        });
      }
    }

    /**
     * Trigger visual animation for a single cue at the exact moment its audio plays!
     * @param {string} cueName
     * @param {{ delay?: number, label?: string, color?: string, targetIdx?: number, flightSec?: number, ion?: boolean }} opts
     */
    triggerCue(cueName, opts = {}) {
      const delay = opts.delay || 0;
      const target = this.dummies[(opts.targetIdx ?? 0) % this.dummies.length];
      const tx = target.baseX + (opts.jitterX || 0);
      const ty = target.baseY + (opts.jitterY || 0);

      // If a flight lead-in was requested (e.g. scenario knows launch->blast interval), launch missile right away
      if (opts.flightFromHero && opts.flightSec > 0.04) {
        const startAt = Math.max(0, delay - opts.flightSec);
        this.schedule(startAt, () => {
          this.projectiles.push({
            kind: cueName === "blastMicro" ? "micro" : cueName === "pierce" || cueName === "contact" ? "bolt" : "missile",
            sx: this.hero.x + 16,
            sy: this.hero.y - 6,
            tx,
            ty,
            t: 0,
            dur: opts.flightSec,
            arc: cueName === "blastMicro" ? (Math.random() - 0.5) * 34 : -14,
          });
        });
      }

      this.schedule(delay, () => {
        if (opts.label) this.setBanner(opts.label, opts.color);
        this.spawnCueVisual(cueName, tx, ty, opts);
      });
    }

    /** Schedule a full weapon scenario so projectiles visibly fly and impact right on beat! */
    triggerScenario(scenario, useCandidatesLabel) {
      this.clearScheduled();
      this.setBanner(scenario.label + " · " + useCandidatesLabel, useCandidatesLabel.includes("候选") ? "#ff9a3d" : "#5ce0ff");
      let microIdx = 0;
      const steps = scenario.steps || [];
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const isMicro = s.cue === "blastMicro";
        const targetIdx = isMicro ? (microIdx++ % this.dummies.length) : 0;
        const jitterX = isMicro ? (Math.random() - 0.5) * 26 : (Math.random() - 0.5) * 8;
        const jitterY = isMicro ? (Math.random() - 0.5) * 22 : (Math.random() - 0.5) * 6;
        const prevLaunch = s.cue === "blast" && steps.some((p) => p.cue === "launch" && p.delay < s.delay && s.delay - p.delay <= 0.45);
        const flightSec = s.cue === "blast" ? (prevLaunch ? Math.min(0.28, s.delay) : 0.2) : isMicro ? 0.18 : 0;
        this.triggerCue(s.cue, {
          delay: s.delay || 0,
          targetIdx,
          jitterX,
          jitterY,
          flightFromHero: s.cue === "blast" || isMicro,
          flightSec,
        });
      }
    }

    spawnCueVisual(cue, tx, ty, opts = {}) {
      const hx = this.hero.x;
      const hy = this.hero.y;

      switch (cue) {
        // ---- MISSILE ----
        case "launch":
          this.hero.recoil = 7;
          this.spawnSparks(hx + 18, hy - 7, 8, ["#fff7d6", "#ffbe55", "#ff7a2e"], 75, 0.2);
          this.effects.push({ kind: "strip", img: "vMissileIgnite", cols: 8, rows: 1, fw: 32, fh: 16, x: hx + 20, y: hy - 7, scale: 1.1, t: 0, dur: 0.18 });
          break;

        case "ignite":
          this.effects.push({ kind: "strip", img: "vMissileIgnite", cols: 8, rows: 1, fw: 32, fh: 16, x: hx + 72, y: hy - 12, scale: 1.35, t: 0, dur: 0.22 });
          this.spawnSparks(hx + 64, hy - 12, 10, ["#fff2b8", "#ffa940", "#ff6824"], 85, 0.24);
          break;

        case "blast":
          this.effects.push({ kind: "strip", img: "vMissileBlast", cols: 8, rows: 1, fw: 64, fh: 64, x: tx, y: ty, scale: 1.45, t: 0, dur: 0.36 });
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 6, r1: 54, color: "#ffba52", core: "#fff7dc", t: 0, dur: 0.28 });
          this.spawnSparks(tx, ty, 22, ["#fff9e0", "#ffd24a", "#ff842e", "#ff4a36"], 155, 0.36);
          this.addShake(6.5);
          this.addHitstop(0.032);
          this.hitDummies(tx, ty, 78, { knock: 15, dmg: 248, color: "#ffab42", crit: true });
          break;

        case "blastMicro":
          this.effects.push({ kind: "strip", img: "vMissileMicro", cols: 8, rows: 1, fw: 32, fh: 32, x: tx, y: ty, scale: 1.35, t: 0, dur: 0.24 });
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 3, r1: 24, color: "#ffd85e", core: "#ffffff", t: 0, dur: 0.18 });
          this.spawnSparks(tx, ty, 10, ["#fff8d6", "#ffd24a", "#ff9538"], 110, 0.22);
          this.addShake(2.4);
          this.hitDummies(tx, ty, 44, { knock: 6, dmg: 64, color: "#ffe066", crit: false });
          break;

        case "blastIon":
          this.effects.push({ kind: "strip", img: "vMissileIon", cols: 8, rows: 1, fw: 64, fh: 64, x: tx, y: ty, scale: 1.35, t: 0, dur: 0.3 });
          this.effects.push({ kind: "lightningArc", x1: tx, y1: ty, x2: this.dummies[1].x, y2: this.dummies[1].y, color: "#6ef3ff", t: 0, dur: 0.22 });
          this.effects.push({ kind: "lightningArc", x1: tx, y1: ty, x2: this.dummies[2].x, y2: this.dummies[2].y, color: "#a5f9ff", t: 0, dur: 0.2 });
          this.spawnSparks(tx, ty, 16, ["#ffffff", "#7ef7ff", "#3bc6ff"], 145, 0.26);
          this.addShake(3.8);
          this.hitDummies(tx, ty, 82, { knock: 8, dmg: 112, color: "#68eeff", crit: false });
          break;

        // ---- LASER ----
        case "beam":
        case "focused":
        case "laserStart":
          this.beams.push({ x1: hx + 18, y1: hy - 7, x2: 336, y2: ty, width: cue === "focused" ? 10 : 6, color: cue === "focused" ? "#ffd24a" : "#57e6ff", t: 0, dur: cue === "laserStart" ? 0.26 : 0.72 });
          this.spawnSparks(tx, ty, 12, ["#ffffff", "#63ecff", "#ffd24a"], 100, 0.24);
          this.hitDummies(tx, ty, 65, { knock: 4, dmg: 88, color: "#68eeff" });
          break;

        case "laserStop":
        case "focus":
        case "laserEcho":
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 26, r1: 5, color: "#63ecff", core: "#ffffff", t: 0, dur: 0.22 });
          this.spawnSparks(tx, ty, 8, ["#ffffff", "#63ecff"], 75, 0.2);
          break;

        case "laserCollapse":
          this.beams.push({ x1: hx + 18, y1: hy - 7, x2: 340, y2: ty, width: 12, color: "#57e6ff", t: 0, dur: 0.24 });
          this.effects.push({ kind: "strip", img: "vLaserCollapse", cols: 16, rows: 1, fw: 32, fh: 32, x: tx, y: ty, scale: 1.8, t: 0, dur: 0.28 });
          this.addShake(4.2);
          this.hitDummies(tx, ty, 78, { knock: 10, dmg: 175, color: "#63ecff", crit: true });
          break;

        case "laserMeltdown":
          this.beams.push({ x1: hx + 18, y1: hy - 7, x2: 348, y2: ty, width: 16, color: "#ffcf52", t: 0, dur: 0.34 });
          this.effects.push({ kind: "strip", img: "vLaserMeltdown", cols: 16, rows: 1, fw: 32, fh: 32, x: tx, y: ty, scale: 2.2, t: 0, dur: 0.38 });
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 8, r1: 60, color: "#ffd24a", core: "#ffffff", t: 0, dur: 0.32 });
          this.spawnSparks(tx, ty, 22, ["#ffffff", "#ffd24a", "#63ecff"], 165, 0.35);
          this.addShake(7);
          this.addHitstop(0.036);
          this.hitDummies(tx, ty, 92, { knock: 16, dmg: 320, color: "#ffd24a", crit: true });
          break;

        case "laserScatter":
          for (const dy of [-28, 0, 28]) {
            this.beams.push({ x1: hx + 18, y1: hy - 7, x2: 335, y2: ty + dy, width: 6, color: "#63ecff", t: 0, dur: 0.22 });
          }
          this.addShake(3.2);
          this.hitDummies(tx, ty, 95, { knock: 8, dmg: 120, color: "#63ecff" });
          break;

        // ---- CHARGED ----
        case "shot":
        case "charged":
          this.hero.recoil = cue === "charged" ? 6 : 3;
          this.projectiles.push({
            kind: cue === "charged" ? "chargedBolt" : "bolt",
            sx: hx + 18,
            sy: hy - 7,
            tx,
            ty,
            t: 0,
            dur: 0.11,
            arc: 0,
          });
          this.spawnSparks(hx + 20, hy - 7, cue === "charged" ? 10 : 5, cue === "charged" ? ["#fff9d6", "#ffd24a", "#ff8c2e"] : ["#ffffff", "#6befff"], 85, 0.16);
          break;

        case "contact":
        case "pierce":
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 3, r1: cue === "pierce" ? 28 : 16, color: cue === "pierce" ? "#ffd24a" : "#6befff", core: "#ffffff", t: 0, dur: 0.18 });
          this.spawnSparks(tx, ty, cue === "pierce" ? 14 : 7, cue === "pierce" ? ["#ffffff", "#ffd24a", "#ff842e"] : ["#ffffff", "#6befff"], 120, 0.22);
          if (cue === "pierce") {
            this.beams.push({ x1: tx - 26, y1: ty, x2: tx + 48, y2: ty, width: 4, color: "#ffd24a", t: 0, dur: 0.14 });
            this.addShake(3.2);
            this.hitDummies(tx + 12, ty, 65, { knock: 9, dmg: 145, color: "#ffd24a", crit: true });
          } else {
            this.addShake(1.6);
            this.hitDummies(tx, ty, 38, { knock: 5, dmg: 52, color: "#7ff4ff" });
          }
          break;

        // ---- KATANA ----
        case "katanaSwing":
        case "katanaHit":
          this.hero.lunge = 18;
          this.effects.push({ kind: "strip", img: "vKatanaSlash", cols: 6, rows: 1, fw: 112, fh: 112, x: tx - 14, y: ty - 4, scale: 1.05, t: 0, dur: 0.2 });
          if (cue === "katanaHit") {
            this.spawnSparks(tx, ty, 14, ["#ffffff", "#a8ecff", "#65c8ff"], 135, 0.22);
            this.addShake(3.4);
            this.addHitstop(0.02);
            this.hitDummies(tx, ty, 64, { knock: 9, dmg: 138, color: "#a8ecff", crit: false });
          }
          break;

        case "katanaIai":
          this.hero.lunge = 96;
          this.beams.push({ x1: hx - 10, y1: ty, x2: 332, y2: ty, width: 7, color: "#c9f4ff", t: 0, dur: 0.22 });
          this.effects.push({ kind: "strip", img: "vKatanaSlash", cols: 6, rows: 1, fw: 112, fh: 112, x: tx, y: ty - 4, scale: 1.25, t: 0, dur: 0.22 });
          this.spawnSparks(tx, ty, 22, ["#ffffff", "#c8f6ff", "#57d9ff"], 165, 0.28);
          this.addShake(6.2);
          this.addHitstop(0.038);
          this.hitDummies(tx, ty, 92, { knock: 14, dmg: 310, color: "#b8f3ff", crit: true });
          break;

        case "katanaGale":
          this.hero.lunge = 26;
          this.effects.push({ kind: "strip", img: "vKatanaSpin", cols: 6, rows: 1, fw: 112, fh: 112, x: tx - 16, y: ty, scale: 1.15, t: 0, dur: 0.24 });
          this.spawnSparks(tx, ty, 16, ["#ffffff", "#9ef3ff", "#4cc3ff"], 125, 0.26);
          this.addShake(4.2);
          this.hitDummies(tx, ty, 84, { knock: -8, dmg: 165, color: "#9ef3ff" });
          break;

        case "katanaShadow":
          this.effects.push({ kind: "lightningArc", x1: hx + 10, y1: hy - 6, x2: tx + 24, y2: ty - 14, color: "#7a9dff", t: 0, dur: 0.22 });
          this.effects.push({ kind: "strip", img: "vKatanaSlash", cols: 6, rows: 1, fw: 112, fh: 112, x: tx, y: ty, scale: 1.12, t: 0, dur: 0.24, alpha: 0.85 });
          this.spawnSparks(tx, ty, 16, ["#d5dcff", "#7b98ff", "#49e1ff"], 130, 0.26);
          this.addShake(4.5);
          this.hitDummies(tx, ty, 80, { knock: 10, dmg: 190, color: "#a5b8ff", crit: true });
          break;

        // ---- GREATSWORD ----
        case "swing":
        case "strike":
          this.hero.lunge = 16;
          this.effects.push({ kind: "strip", img: "vGsSweep", cols: 5, rows: 2, fw: 96, fh: 96, x: tx - 18, y: ty - 4, scale: 1.15, t: 0, dur: 0.24 });
          if (cue === "strike") {
            this.spawnSparks(tx, ty, 14, ["#fff7d6", "#ffd24a", "#ff9a3d"], 125, 0.25);
            this.addShake(4.2);
            this.addHitstop(0.024);
            this.hitDummies(tx, ty, 74, { knock: 12, dmg: 185, color: "#ffd24a" });
          }
          break;

        case "heavySwing":
        case "heavyStrike":
          this.hero.lunge = 26;
          this.effects.push({ kind: "strip", img: "vGsHeavy", cols: 5, rows: 2, fw: 144, fh: 144, x: tx - 16, y: ty - 4, scale: 1.15, t: 0, dur: 0.3 });
          if (cue === "heavyStrike") {
            this.effects.push({ kind: "ring", x: tx, y: ty + 6, r0: 8, r1: 58, color: "#ffb248", core: "#fff7db", t: 0, dur: 0.28 });
            this.spawnSparks(tx, ty, 24, ["#ffffff", "#ffd24a", "#ff822e", "#ff4f38"], 165, 0.34);
            this.addShake(7.5);
            this.addHitstop(0.044);
            this.hitDummies(tx, ty, 92, { knock: 18, dmg: 360, color: "#ffbd4a", crit: true });
          }
          break;

        // ---- ARCANE MAGE ----
        case "fireWind":
        case "frostWind":
        case "lightningWind": {
          const c = cue.startsWith("fire") ? "#ff8838" : cue.startsWith("frost") ? "#6deeff" : "#d08aff";
          this.effects.push({ kind: "ring", x: tx, y: ty + 6, r0: 34, r1: 12, color: c, core: "#ffffff", t: 0, dur: 0.42 });
          break;
        }
        case "fire":
          this.effects.push({ kind: "strip", img: "vMageElem", cols: 6, rows: 5, fw: 48, fh: 48, rowOffset: 0, frameCount: 6, x: tx, y: ty, scale: 1.75, t: 0, dur: 0.36 });
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 6, r1: 48, color: "#ff7e2e", core: "#fff5cc", t: 0, dur: 0.28 });
          this.spawnSparks(tx, ty, 20, ["#fff5cc", "#ffb842", "#ff5e2b"], 140, 0.34);
          this.addShake(5.4);
          this.addHitstop(0.025);
          this.hitDummies(tx, ty, 78, { knock: 11, dmg: 220, color: "#ff9240", crit: true });
          break;

        case "frost":
          this.effects.push({ kind: "strip", img: "vMageElem", cols: 6, rows: 5, fw: 48, fh: 48, rowOffset: 1, frameCount: 6, x: tx, y: ty, scale: 1.75, t: 0, dur: 0.32 });
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 4, r1: 44, color: "#6df2ff", core: "#ffffff", t: 0, dur: 0.25 });
          this.spawnSparks(tx, ty, 18, ["#ffffff", "#a3f8ff", "#49c9ff"], 130, 0.3);
          this.addShake(4.2);
          this.hitDummies(tx, ty, 75, { knock: 7, dmg: 195, color: "#79f4ff", crit: true });
          break;

        case "lightning":
          this.effects.push({ kind: "lightningArc", x1: tx + 4, y1: 4, x2: tx, y2: ty, color: "#e1a8ff", t: 0, dur: 0.24 });
          this.effects.push({ kind: "strip", img: "vMageElem", cols: 6, rows: 5, fw: 48, fh: 48, rowOffset: 2, frameCount: 6, x: tx, y: ty, scale: 1.75, t: 0, dur: 0.28 });
          this.spawnSparks(tx, ty, 20, ["#ffffff", "#e1a8ff", "#88cfff"], 165, 0.26);
          this.addShake(5.5);
          this.addHitstop(0.024);
          this.hitDummies(tx, ty, 82, { knock: 10, dmg: 235, color: "#dc9cff", crit: true });
          break;

        // ---- DOMAIN ----
        case "field":
        case "converge":
          this.effects.push({ kind: "spriteFade", img: "vDomainField", x: tx, y: ty, s0: cue === "converge" ? 1.0 : 0.45, s1: cue === "converge" ? 0.3 : 0.85, t: 0, dur: 0.34 });
          this.spawnSparks(tx, ty, 10, ["#e3c8ff", "#9b6eff"], 70, 0.26);
          break;

        case "collapse":
        case "gravity":
          this.blackHole = { x: tx, y: ty, t: 0, dur: cue === "gravity" ? 1.4 : 0.9 };
          this.effects.push({ kind: "spriteFade", img: "vDomainImpact", x: tx, y: ty, s0: 0.35, s1: 1.25, t: 0, dur: 0.38 });
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 10, r1: 62, color: "#c28cff", core: "#ffffff", t: 0, dur: 0.32 });
          this.spawnSparks(tx, ty, 24, ["#ffffff", "#d9b3ff", "#8f5bff"], 155, 0.35);
          this.addShake(6.8);
          this.addHitstop(0.035);
          this.hitDummies(tx, ty, 95, { knock: -12, dmg: 310, color: "#d4a8ff", crit: true });
          break;

        case "slash":
          this.effects.push({ kind: "lightningArc", x1: tx - 38, y1: ty - 24, x2: tx + 38, y2: ty + 24, color: "#dfbdff", t: 0, dur: 0.18 });
          this.spawnSparks(tx, ty, 10, ["#ffffff", "#d4a8ff"], 120, 0.2);
          this.addShake(2.6);
          this.hitDummies(tx, ty, 70, { knock: 5, dmg: 118, color: "#d4a8ff" });
          break;

        case "release":
          this.blackHole = null;
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 14, r1: 68, color: "#b68cff", core: "#ffffff", t: 0, dur: 0.3 });
          this.spawnSparks(tx, ty, 16, ["#ffffff", "#c8a3ff", "#7b52ff"], 145, 0.3);
          this.addShake(4.2);
          break;

        default:
          this.effects.push({ kind: "ring", x: tx, y: ty, r0: 6, r1: 36, color: "#ff9a3d", core: "#ffffff", t: 0, dur: 0.24 });
          this.hitDummies(tx, ty, 60, { knock: 8, dmg: 100, color: "#ffd24a" });
          break;
      }
    }

    update(dt) {
      this.time += dt;
      if (this.banner.t < this.banner.max) this.banner.t += dt;
      if (this.hitstop > 0) {
        this.hitstop = Math.max(0, this.hitstop - dt);
        this.shake = Math.max(0, this.shake - dt * 18);
        return;
      }

      this.shake = Math.max(0, this.shake - dt * 28);
      this.hero.recoil *= Math.exp(-dt * 20);
      this.hero.lunge *= Math.exp(-dt * 12);
      this.hero.x = this.hero.baseX - this.hero.recoil + this.hero.lunge;

      for (const d of this.dummies) {
        if (d.flash > 0) d.flash = Math.max(0, d.flash - dt);
        d.kx *= Math.exp(-dt * 14);
        d.ky *= Math.exp(-dt * 14);
        d.x = d.baseX + d.kx;
        d.y = d.baseY + d.ky + Math.sin(this.time * 3.5 + d.phase) * 1.6;
      }

      for (let i = this.projectiles.length - 1; i >= 0; i--) {
        const p = this.projectiles[i];
        p.t += dt;
        if (p.t >= p.dur) {
          this.projectiles.splice(i, 1);
          continue;
        }
        if (p.kind === "missile" || p.kind === "micro") {
          const u = p.t / p.dur;
          const x = p.sx + (p.tx - p.sx) * u;
          const y = p.sy + (p.ty - p.sy) * u + Math.sin(u * Math.PI) * p.arc;
          if (Math.random() < 0.75) {
            this.particles.push({
              x: x - 6, y, vx: -35 + (Math.random() - 0.5) * 14, vy: (Math.random() - 0.5) * 12,
              g: 0, size: p.kind === "micro" ? 1 : 2,
              color: Math.random() > 0.45 ? "#ffae42" : "#7e89a8", t: 0, max: 0.16,
            });
          }
        }
      }

      for (let i = this.effects.length - 1; i >= 0; i--) {
        this.effects[i].t += dt;
        if (this.effects[i].t >= this.effects[i].dur) this.effects.splice(i, 1);
      }
      for (let i = this.beams.length - 1; i >= 0; i--) {
        this.beams[i].t += dt;
        if (this.beams[i].t >= this.beams[i].dur) this.beams.splice(i, 1);
      }
      if (this.blackHole) {
        this.blackHole.t += dt;
        if (this.blackHole.t >= this.blackHole.dur) this.blackHole = null;
      }
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.t += dt;
        if (p.t >= p.max) { this.particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += p.g * dt;
      }
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const pop = this.popups[i];
        pop.t += dt;
        if (pop.t >= pop.max) { this.popups.splice(i, 1); continue; }
        pop.y += pop.vy * dt;
        pop.vy *= Math.exp(-dt * 4);
      }
    }

    drawHero(ctx) {
      const x = Math.round(this.hero.x);
      const y = Math.round(this.hero.y);
      ctx.fillStyle = "rgba(0,0,0,0.42)";
      ctx.beginPath();
      ctx.ellipse(x, y + 6, 13, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      const w = this.weapon;
      if (w === "missile" || w === "laser" || w === "charged") {
        const body = this.ready("shooter");
        const gun = this.ready("firearms");
        if (body) ctx.drawImage(body, 0, 0, 64, 64, x - 24, y - 40, 48, 48);
        if (gun) {
          const row = w === "charged" ? 0 : w === "laser" ? 1 : 2;
          ctx.drawImage(gun, 0, row * 24, 32, 24, x - 4, y - 22, 30, 22);
        }
      } else if (w === "katana") {
        const img = this.ready("katana");
        if (img) ctx.drawImage(img, 0, 0, 64, 64, x - 26, y - 42, 52, 52);
      } else if (w === "greatsword") {
        const img = this.ready("greatsword");
        if (img) ctx.drawImage(img, 0, 0, 96, 96, x - 36, y - 54, 72, 72);
      } else if (w === "arcane") {
        const img = this.ready("mage");
        if (img) ctx.drawImage(img, 0, 0, 64, 64, x - 24, y - 40, 48, 48);
      } else if (w === "domain") {
        const img = this.ready("domain");
        if (img) ctx.drawImage(img, 0, 0, 64, 64, x - 24, y - 40, 48, 48);
      }
    }

    draw() {
      const ctx = this.ctx;
      ctx.save();
      ctx.imageSmoothingEnabled = false;

      // Screen shake offset
      if (this.shake > 0.1) {
        const sx = Math.round((Math.random() - 0.5) * this.shake * 2);
        const sy = Math.round((Math.random() - 0.5) * this.shake * 2);
        ctx.translate(sx, sy);
      }

      // Arena floor
      const floor = this.ready("floor");
      if (floor) {
        ctx.drawImage(floor, 220, 260, LOGIC_W, LOGIC_H, 0, 0, LOGIC_W, LOGIC_H);
        ctx.fillStyle = "rgba(8, 12, 24, 0.42)";
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
      } else {
        ctx.fillStyle = "#121829";
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
      }

      // Ground black hole
      if (this.blackHole) {
        const bh = this.ready("vDomainHole");
        const p = this.blackHole.t / this.blackHole.dur;
        const sc = 0.62 * Math.sin(Math.min(1, p * 4) * Math.PI * 0.5) * (p > 0.8 ? (1 - p) * 5 : 1);
        if (bh && sc > 0.05) {
          ctx.save();
          ctx.translate(this.blackHole.x, this.blackHole.y);
          ctx.rotate(this.time * 4.5);
          const sz = Math.round(96 * sc);
          ctx.drawImage(bh, -sz / 2, -sz / 2, sz, sz);
          ctx.restore();
        }
      }

      // Hero
      this.drawHero(ctx);

      // Target dummies
      for (const d of this.dummies) {
        const x = Math.round(d.x);
        const y = Math.round(d.y);
        const sz = Math.round(16 * d.scale);
        ctx.fillStyle = "rgba(0,0,0,0.42)";
        ctx.beginPath();
        ctx.ellipse(x, y + sz * 0.38, sz * 0.36, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        const img = this.ready(d.sprite);
        if (img) {
          ctx.save();
          if (d.flash > 0) ctx.filter = "brightness(3.8) contrast(1.4)";
          ctx.drawImage(img, x - sz / 2, y - sz / 2, sz, sz);
          ctx.restore();
        }
      }

      // Beams
      for (const b of this.beams) {
        const a = Math.max(0, 1 - b.t / b.dur);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.strokeStyle = b.color;
        ctx.lineWidth = b.width * (0.5 + 0.5 * a);
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = Math.max(1.5, b.width * 0.35 * a);
        ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();
        ctx.restore();
      }

      // In-flight projectiles
      for (const p of this.projectiles) {
        const u = p.t / p.dur;
        const x = p.sx + (p.tx - p.sx) * u;
        const y = p.sy + (p.ty - p.sy) * u + Math.sin(u * Math.PI) * p.arc;
        if (p.kind === "missile" || p.kind === "micro") {
          const img = this.ready(p.kind === "micro" ? "vMissileMicroBody" : "vMissileBody");
          if (img) {
            const fw = p.kind === "micro" ? 16 : 32;
            const fh = p.kind === "micro" ? 12 : 16;
            const frame = Math.floor(u * 8) % 8;
            ctx.drawImage(img, frame * fw, 0, fw, fh, Math.round(x - fw / 2), Math.round(y - fh / 2), fw, fh);
          }
        } else {
          ctx.strokeStyle = p.kind === "chargedBolt" ? "#ffd24a" : "#6befff";
          ctx.lineWidth = p.kind === "chargedBolt" ? 3 : 2;
          ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x + 4, y); ctx.stroke();
        }
      }

      // VFX effects (real sprite strips + rings + lightning arcs)
      for (const e of this.effects) {
        const u = Math.min(0.999, e.t / e.dur);
        if (e.kind === "strip") {
          const img = this.ready(e.img);
          if (!img) continue;
          const total = e.frameCount || e.cols * e.rows;
          const idx = Math.floor(u * total);
          const col = idx % e.cols;
          const row = (e.rowOffset || 0) + Math.floor(idx / e.cols);
          const dw = Math.round(e.fw * (e.scale || 1));
          const dh = Math.round(e.fh * (e.scale || 1));
          ctx.save();
          if (e.alpha) ctx.globalAlpha = e.alpha * (1 - u * 0.4);
          ctx.drawImage(img, col * e.fw, row * e.fh, e.fw, e.fh, Math.round(e.x - dw / 2), Math.round(e.y - dh / 2), dw, dh);
          ctx.restore();
        } else if (e.kind === "spriteFade") {
          const img = this.ready(e.img);
          if (!img) continue;
          const sc = e.s0 + (e.s1 - e.s0) * u;
          const sz = Math.round(96 * sc);
          ctx.save();
          ctx.globalAlpha = 1 - u;
          ctx.drawImage(img, Math.round(e.x - sz / 2), Math.round(e.y - sz / 2), sz, sz);
          ctx.restore();
        } else if (e.kind === "ring") {
          const r = e.r0 + (e.r1 - e.r0) * (1 - (1 - u) * (1 - u));
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - u);
          ctx.strokeStyle = e.color;
          ctx.lineWidth = Math.max(1, 3 * (1 - u));
          ctx.beginPath(); ctx.arc(e.x, e.y, r, 0, Math.PI * 2); ctx.stroke();
          if (u < 0.22) {
            ctx.fillStyle = e.core || "#ffffff";
            ctx.globalAlpha = (0.22 - u) * 3.2;
            ctx.beginPath(); ctx.arc(e.x, e.y, r * 0.45, 0, Math.PI * 2); ctx.fill();
          }
          ctx.restore();
        } else if (e.kind === "lightningArc") {
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - u);
          ctx.strokeStyle = e.color || "#6ef3ff";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(e.x1, e.y1);
          for (let s = 1; s < 6; s++) {
            const f = s / 6;
            const jx = (Math.random() - 0.5) * 14;
            const jy = (Math.random() - 0.5) * 14;
            ctx.lineTo(e.x1 + (e.x2 - e.x1) * f + jx, e.y1 + (e.y2 - e.y1) * f + jy);
          }
          ctx.lineTo(e.x2, e.y2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Sparks
      for (const p of this.particles) {
        const a = Math.max(0, 1 - p.t / p.max);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = a;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // Floating pixel damage numbers
      ctx.font = "bold 9px monospace";
      ctx.textAlign = "center";
      for (const pop of this.popups) {
        const a = Math.max(0, 1 - pop.t / pop.max);
        ctx.globalAlpha = a;
        ctx.fillStyle = "#080b14";
        ctx.fillText(pop.text, Math.round(pop.x) + 1, Math.round(pop.y) + 1);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, Math.round(pop.x), Math.round(pop.y));
      }
      ctx.globalAlpha = 1;

      // Top-left live A/B indicator banner
      if (this.banner.text && this.banner.t < this.banner.max) {
        const a = Math.min(1, (this.banner.max - this.banner.t) * 3.5);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.font = "bold 10px sans-serif";
        ctx.textAlign = "left";
        const padX = 7;
        const tw = ctx.measureText(this.banner.text).width;
        ctx.fillStyle = "rgba(10, 14, 26, 0.86)";
        ctx.fillRect(6, 6, tw + padX * 2, 16);
        ctx.strokeStyle = this.banner.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(6.5, 6.5, tw + padX * 2 - 1, 15);
        ctx.fillStyle = this.banner.color;
        ctx.fillText(this.banner.text, 6 + padX, 17);
        ctx.restore();
      }

      // Subtle bottom-right click hint
      ctx.font = "9px sans-serif";
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(210, 224, 255, 0.5)";
      ctx.fillText("点击画布直接试射", LOGIC_W - 6, LOGIC_H - 5);

      ctx.restore();
    }

    loop(ts) {
      if (!this.running) return;
      const dt = Math.min(0.05, Math.max(0.001, (ts - this.lastTs) / 1000));
      this.lastTs = ts;
      this.update(dt);
      this.draw();
      this.rafId = requestAnimationFrame((next) => this.loop(next));
    }
  }

  window.PixelRogueStage = CombatStage;
})();
`;
}
