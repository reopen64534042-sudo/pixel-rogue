// One-command standalone Weapon SFX Studio + CLI batch generator.
//
// Usage:
//   node scripts/sfx-studio.mjs                            # Start local web Studio & auto-open browser
//   node scripts/sfx-studio.mjs --port 4188 --no-open      # Start without opening browser
//   node scripts/sfx-studio.mjs generate --weapon missile  # Batch-generate presets for a weapon
//   node scripts/sfx-studio.mjs generate --cue blast       # Batch-generate presets for one cue
//   node scripts/sfx-studio.mjs generate --all             # Batch-generate presets for all 7 weapons
//   node scripts/sfx-studio.mjs generate --spec file.json  # Batch-generate from Agent JSON recipe
//   node scripts/sfx-studio.mjs adopt --cue blast --candidate 01-armor-crack
//   node scripts/sfx-studio.mjs list [--weapon missile]
//   node scripts/sfx-studio.mjs rebuild
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  BANK_WAV_PATH,
  DOMAIN_PUBLIC_DIR,
  DOMAIN_SRC_DIR,
  REPO_ROOT,
  adoptCandidates,
  deleteCandidate,
  generateCustomBatch,
  generatePresetBatch,
  getSfxEnvStatus,
  getStudioState,
  importCandidateWav,
  listBgmAuditionTracks,
  rebuildBank,
  resolveBgmAuditionPath,
  resolveCandidateAudioPath,
  revertCueToSynth,
  runPedalboardBatch,
  runStableAudioBatch,
} from "./weapon-sfx/studio-core.mjs";
import { loadBatchSpecFile } from "./weapon-sfx/batch-generator.mjs";
import { renderStudioHtml } from "./weapon-sfx/studio-ui.mjs";
import { renderStageScript } from "./weapon-sfx/studio-stage.mjs";

const PUBLIC_ASSETS_DIR = resolve(REPO_ROOT, "public/assets");

function parseArgs(argv) {
  const args = { cmd: "serve", flags: {} };
  let i = 0;
  if (argv[0] && !argv[0].startsWith("-")) {
    args.cmd = argv[0];
    i = 1;
  }
  for (; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      args.flags[key] = true;
    } else {
      args.flags[key] = next;
      i++;
    }
  }
  return args;
}

function openBrowser(url) {
  if (process.platform === "win32") {
    spawn("cmd", ["/c", "start", "", url], { detached: true, stdio: "ignore" }).unref();
  } else if (process.platform === "darwin") {
    spawn("open", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("xdg-open", [url], { detached: true, stdio: "ignore" }).unref();
  }
}

function readJsonBody(req, maxBytes = 24 * 1024 * 1024) {
  return new Promise((resolvePromise, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error("Request payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolvePromise(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(body);
}

function sendFile(res, filePath, contentType) {
  if (!existsSync(filePath) || !statSync(filePath).isFile()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const data = readFileSync(filePath);
  res.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": data.length,
    "Cache-Control": "no-store",
  });
  res.end(data);
}

function createStudioServer() {
  const html = renderStudioHtml();
  const stageJs = renderStageScript();
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", "http://127.0.0.1");
      const path = url.pathname;

      if (req.method === "GET" && (path === "/" || path === "/index.html")) {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
        res.end(html);
        return;
      }

      if (req.method === "GET" && path === "/stage.js") {
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store" });
        res.end(stageJs);
        return;
      }

      if (req.method === "GET" && path.startsWith("/game-assets/")) {
        const relPath = decodeURIComponent(path.slice("/game-assets/".length));
        if (!relPath || !/\.png$/i.test(relPath) || relPath.includes("..")) {
          res.writeHead(400);
          res.end("Invalid game asset path");
          return;
        }
        const full = resolve(PUBLIC_ASSETS_DIR, relPath);
        const rel = relative(PUBLIC_ASSETS_DIR, full);
        if (!rel || rel.startsWith("..") || rel.includes("..")) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
        sendFile(res, full, "image/png");
        return;
      }

      if (req.method === "GET" && path === "/api/state") {
        sendJson(res, 200, getStudioState());
        return;
      }

      if (req.method === "GET" && path === "/api/bgm-tracks") {
        sendJson(res, 200, { tracks: listBgmAuditionTracks() });
        return;
      }

      if (req.method === "GET" && path.startsWith("/media/bgm/")) {
        const file = decodeURIComponent(path.slice("/media/bgm/".length));
        const filePath = resolveBgmAuditionPath(file);
        const ct = /\.ogg$/i.test(file) ? "audio/ogg" : /\.wav$/i.test(file) ? "audio/wav" : "audio/mpeg";
        sendFile(res, filePath, ct);
        return;
      }

      if (req.method === "GET" && path === "/media/attacks-v1.wav") {
        sendFile(res, BANK_WAV_PATH, "audio/wav");
        return;
      }

      if (req.method === "GET" && path.startsWith("/media/candidates/")) {
        const parts = path.slice("/media/candidates/".length).split("/").map(decodeURIComponent);
        if (parts.length !== 3) {
          res.writeHead(400);
          res.end("Bad candidate path");
          return;
        }
        const filePath = resolveCandidateAudioPath(parts[0], parts[1], parts[2]);
        sendFile(res, filePath, "audio/wav");
        return;
      }

      if (req.method === "GET" && path.startsWith("/media/domain/")) {
        const file = decodeURIComponent(path.slice("/media/domain/".length));
        if (!/^[a-zA-Z0-9._-]+\.ogg$/i.test(file)) {
          res.writeHead(400);
          res.end("Invalid domain filename");
          return;
        }
        sendFile(res, join(DOMAIN_PUBLIC_DIR, file), "audio/ogg");
        return;
      }

      if (req.method === "GET" && path.startsWith("/media/domain-src/")) {
        const file = decodeURIComponent(path.slice("/media/domain-src/".length));
        if (!/^[a-zA-Z0-9._-]+\.wav$/i.test(file)) {
          res.writeHead(400);
          res.end("Invalid domain filename");
          return;
        }
        sendFile(res, join(DOMAIN_SRC_DIR, file), "audio/wav");
        return;
      }

      if (req.method === "POST" && path === "/api/generate-preset") {
        const body = await readJsonBody(req);
        sendJson(res, 200, generatePresetBatch({ weapon: body.weapon || null, cue: body.cue || null }));
        return;
      }

      if (req.method === "POST" && path === "/api/generate-custom") {
        const body = await readJsonBody(req);
        sendJson(res, 200, generateCustomBatch(body.candidates || body));
        return;
      }

      if (req.method === "POST" && path === "/api/adopt") {
        const body = await readJsonBody(req);
        sendJson(res, 200, adoptCandidates(body.selections));
        return;
      }

      if (req.method === "POST" && path === "/api/revert") {
        const body = await readJsonBody(req);
        sendJson(res, 200, revertCueToSynth(body.cue));
        return;
      }

      if (req.method === "POST" && path === "/api/delete-candidate") {
        const body = await readJsonBody(req);
        sendJson(res, 200, deleteCandidate(body.cue, body.candidateId));
        return;
      }

      if (req.method === "POST" && path === "/api/import-wav") {
        const body = await readJsonBody(req);
        if (!body.wavBase64) throw new Error("Missing wavBase64");
        const wavBuffer = Buffer.from(body.wavBase64, "base64");
        sendJson(
          res,
          200,
          importCandidateWav({
            cue: body.cue,
            id: body.id,
            title: body.title,
            description: body.description,
            wavBuffer,
          }),
        );
        return;
      }

      if (req.method === "POST" && path === "/api/rebuild") {
        sendJson(res, 200, rebuildBank());
        return;
      }

      res.writeHead(404);
      res.end("Not found");
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : String(err) });
    }
  });
}

function listenWithFallback(server, startPort) {
  return new Promise((resolvePromise, reject) => {
    let port = startPort;
    const tryListen = () => {
      server.once("error", (err) => {
        if (err && err.code === "EADDRINUSE" && port < startPort + 20) {
          port++;
          tryListen();
        } else {
          reject(err);
        }
      });
      server.listen(port, "127.0.0.1", () => resolvePromise(port));
    };
    tryListen();
  });
}

async function main() {
  const { cmd, flags } = parseArgs(process.argv.slice(2));

  if (cmd === "generate") {
    let res;
    if (flags.spec) {
      const items = loadBatchSpecFile(resolve(process.cwd(), String(flags.spec)));
      res = generateCustomBatch(items);
    } else if (flags.all) {
      res = generatePresetBatch({});
    } else {
      res = generatePresetBatch({
        weapon: flags.weapon ? String(flags.weapon) : null,
        cue: flags.cue ? String(flags.cue) : null,
      });
    }
    console.log(`Generated ${res.generated.length} candidate set(s):`);
    for (const c of res.generated) {
      console.log(`  - ${c.cue}/${c.id} (${c.title})  ${Math.round(c.duration * 1000)}ms x${c.takes.length}  peak ${c.peak}  rms ${c.rmsDb} dB`);
    }
    return;
  }

  if (cmd === "adopt") {
    const res = adoptCandidates([{ cue: String(flags.cue || ""), candidateId: String(flags.candidate || "") }]);
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === "rebuild") {
    const res = rebuildBank();
    console.log(res.output);
    return;
  }

  if (cmd === "env") {
    console.log(JSON.stringify(getSfxEnvStatus(), null, 2));
    return;
  }

  if (cmd === "mix") {
    const items = loadBatchSpecFile(resolve(process.cwd(), String(flags.spec || "")));
    const res = runPedalboardBatch(items);
    console.log(`Pedalboard generated ${res.generated.length} candidate set(s):`);
    for (const c of res.generated) {
      console.log(`  - ${c.cue}/${c.id} (${c.title})  ${Math.round(c.duration * 1000)}ms x${c.takes.length}  peak ${c.peak}  rms ${c.rmsDb} dB`);
    }
    return;
  }

  if (cmd === "ai-gen") {
    const items = loadBatchSpecFile(resolve(process.cwd(), String(flags.spec || "")));
    const res = runStableAudioBatch(items, flags.model ? String(flags.model) : undefined);
    console.log(`Stable Audio Open generated ${res.generated.length} candidate set(s):`);
    for (const c of res.generated) {
      console.log(`  - ${c.cue}/${c.id} (${c.title})  ${Math.round(c.duration * 1000)}ms x${c.takes.length}  peak ${c.peak}  rms ${c.rmsDb} dB`);
    }
    return;
  }

  if (cmd === "list") {
    const st = getStudioState();
    const filter = flags.weapon ? String(flags.weapon) : null;
    for (const w of st.weapons) {
      if (filter && w.id !== filter) continue;
      console.log(`${w.icon} ${w.name} (${w.id} · ${w.prof}) — ${w.cues.length} cues, ${w.wavCount} WAV overrides, ${w.candidateCount} candidates`);
      for (const cn of w.cues) {
        const c = st.cues[cn];
        console.log(`    [${c.source.toUpperCase().padEnd(5)}] ${cn.padEnd(14)} ${c.label}  (${c.candidates.length} 候选)`);
      }
    }
    return;
  }

  // Default: serve interactive web Studio
  const startPort = Number(flags.port || 4188);
  const server = createStudioServer();
  const port = await listenWithFallback(server, startPort);
  const url = `http://127.0.0.1:${port}/`;
  console.log(`\n[Pixel Rogue SFX Studio] 已启动: ${url}`);
  console.log(`  - 覆盖全部 7 把武器（含太刀、坍缩领域独立音）`);
  console.log(`  - Agent 批量生成新候选后网页会自动刷新，按 Ctrl+C 退出\n`);
  if (!flags["no-open"]) openBrowser(url);
}

main().catch((err) => {
  console.error("[SFX Studio Error]", err instanceof Error ? err.message : err);
  process.exit(1);
});
