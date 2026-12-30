// Zero-dependency local stdio MCP server for Pixel Rogue Weapon SFX Studio.
// Lets any MCP-capable Agent list all 7 weapons & cues, batch-generate new audio candidates,
// open the Studio webpage, and adopt approved candidates directly into the game bank.
//
// Register in your MCP client config (example):
//   command: "node"
//   args: ["scripts/sfx-mcp.mjs"]
//   cwd: "<repo-root>"
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  adoptCandidates,
  deleteCandidate,
  generateCustomBatch,
  generatePresetBatch,
  getSfxEnvStatus,
  getStudioState,
  rebuildBank,
  revertCueToSynth,
  runPedalboardBatch,
  runStableAudioBatch,
  scanCandidates,
} from "./weapon-sfx/studio-core.mjs";

const STUDIO_SCRIPT = resolve(dirname(fileURLToPath(import.meta.url)), "sfx-studio.mjs");
const SERVER_INFO = { name: "pixel-rogue-sfx-studio", version: "1.0.0" };

const TOOLS = [
  {
    name: "sfx_list_weapons",
    description: "List all 7 Pixel Rogue weapons (missile, laser, charged, katana, greatsword, arcane, domain), their cues, live WAV/SYNTH status, metrics, and candidate counts.",
    inputSchema: {
      type: "object",
      properties: {
        weapon: { type: "string", description: "Optional weapon id filter (missile, laser, charged, katana, greatsword, arcane, domain)." },
      },
    },
  },
  {
    name: "sfx_list_candidates",
    description: "Inspect generated candidate SFX versions (titles, descriptions, acoustic recipes, metrics, take files) under assets/audio/weapons/_candidates/.",
    inputSchema: {
      type: "object",
      properties: {
        weapon: { type: "string", description: "Optional weapon id filter." },
        cue: { type: "string", description: "Optional cue name filter (e.g. blast, blastMicro, blastIon, katanaHit)." },
      },
    },
  },
  {
    name: "sfx_generate_preset_batch",
    description: "Batch-generate curated multi-style preset candidates for a weapon, a single cue, or all weapons. Newly generated candidates hot-appear in the open SFX Studio webpage automatically.",
    inputSchema: {
      type: "object",
      properties: {
        weapon: { type: "string", description: "Weapon id (missile, katana, greatsword, charged, laser, arcane, domain). Omit with cue omitted to generate all." },
        cue: { type: "string", description: "Optional single cue name filter." },
      },
    },
  },
  {
    name: "sfx_generate_custom_batch",
    description: "Batch-generate custom candidate SFX sets from acoustic synthesis recipes (crackFreq/crackGain, subStartHz/subEndHz/subGain, bloomDelayMs/bloomGain, metalGain/metalFreq, arcGain, debrisCount, hpHz/lpHz, duration, etc.). Each item writes WAV takes + meta.json into _candidates/ and immediately appears in SFX Studio.",
    inputSchema: {
      type: "object",
      required: ["candidates"],
      properties: {
        candidates: {
          type: "array",
          description: "Array of candidate specs to generate in one batch.",
          items: {
            type: "object",
            required: ["cue", "id", "title", "recipe"],
            properties: {
              cue: { type: "string" },
              id: { type: "string", description: "URL-safe id like '05-heavy-crack'" },
              title: { type: "string" },
              description: { type: "string" },
              tags: { type: "array", items: { type: "string" } },
              takes: { type: "integer", description: "Number of round-robin takes (1-6, default 3)." },
              recipe: { type: "object", description: "Acoustic synthesis parameters." },
            },
          },
        },
      },
    },
  },
  {
    name: "sfx_adopt_candidates",
    description: "Promote one or more approved candidate sets into formal assets/audio/weapons/<weapon>/ overrides and rebuild public/assets/audio/weapons/attacks-v1.wav + src/game/data/weaponSound.ts.",
    inputSchema: {
      type: "object",
      required: ["selections"],
      properties: {
        selections: {
          type: "array",
          items: {
            type: "object",
            required: ["cue", "candidateId"],
            properties: {
              cue: { type: "string" },
              candidateId: { type: "string" },
            },
          },
        },
      },
    },
  },
  {
    name: "sfx_revert_cue",
    description: "Remove formal WAV overrides for a cue and revert it back to built-in procedural synthesis, then rebuild attacks-v1.wav.",
    inputSchema: {
      type: "object",
      required: ["cue"],
      properties: { cue: { type: "string" } },
    },
  },
  {
    name: "sfx_delete_candidate",
    description: "Delete a rejected candidate folder from assets/audio/weapons/_candidates/<cue>/<candidateId>.",
    inputSchema: {
      type: "object",
      required: ["cue", "candidateId"],
      properties: {
        cue: { type: "string" },
        candidateId: { type: "string" },
      },
    },
  },
  {
    name: "sfx_rebuild_bank",
    description: "Rebuild public/assets/audio/weapons/attacks-v1.wav and src/game/data/weaponSound.ts from current formal overrides + built-in synths.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "sfx_env_status",
    description: "Inspect the local Python SFX virtualenv, RTX GPU/CUDA status, installed commercial-safe audio libraries (pedalboard, diffusers, soundfile), CC0 sample cache count, and whether HF_TOKEN is configured (boolean only, never reveals secrets).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "sfx_pedalboard_batch",
    description: "Run Spotify Pedalboard studio FX & layering in Python to batch-mix CC0 real recordings or polish existing candidates (EQ, Compressor, Distortion, Reverb, PitchShift, subtle Pixel Bitcrush/Downsample grit, transparent Limiter, optional VST3) directly into _candidates/<cue>/<id>/.",
    inputSchema: {
      type: "object",
      required: ["candidates"],
      properties: {
        candidates: {
          type: "array",
          description: "Array of Pedalboard candidate specs. Each item needs cue, id, title, and either fromCandidate ('cue/id'), layers ([{file, gain, delayMs, rate, fx}]), or takes ([{duration, layers, fx}]).",
          items: {
            type: "object",
            required: ["cue", "id", "title"],
            properties: {
              cue: { type: "string" },
              id: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
              tags: { type: "array", items: { type: "string" } },
              duration: { type: "number" },
              fromCandidate: { type: "string", description: "Optional existing candidate '<cue>/<id>' to polish." },
              fx: { type: "object", description: "Master Pedalboard FX chain params (hpHz, lpHz, lowShelfDb, peakDb, compThresholdDb, compRatio, driveDb, reverbWet, bitDepth, pixelGritHz, pixelGritWet, targetRmsDb, ceiling, vstPath)." },
              takes: { type: "array", items: { type: "object" } },
              layers: { type: "array", items: { type: "object" } },
            },
          },
        },
      },
    },
  },
  {
    name: "sfx_ai_generate_batch",
    description: "Generate commercial-safe real-sounding SFX batches locally on the RTX GPU using Stable Audio Open 1.0 (Stability AI Community License, free for teams < $1M revenue), automatically sliced to 0ms onset and mastered via Pedalboard straight into _candidates/<cue>/<id>/.",
    inputSchema: {
      type: "object",
      required: ["candidates"],
      properties: {
        modelId: { type: "string", description: "Optional HF model id (default 'stabilityai/stable-audio-open-1.0')." },
        candidates: {
          type: "array",
          items: {
            type: "object",
            required: ["cue", "id", "title", "prompt"],
            properties: {
              cue: { type: "string" },
              id: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
              tags: { type: "array", items: { type: "string" } },
              prompt: { type: "string", description: "Detailed English acoustic description (no music/vocals)." },
              negativePrompt: { type: "string" },
              takes: { type: "integer", description: "Number of seeded takes (1-6, default 3)." },
              duration: { type: "number", description: "Final trimmed combat duration in seconds (e.g. 0.4-0.8)." },
              generateSeconds: { type: "number", description: "Raw generation window in seconds (default 2.5)." },
              steps: { type: "integer", description: "Inference steps (default 50)." },
              seed: { type: "integer" },
            },
          },
        },
      },
    },
  },
  {
    name: "sfx_open_studio",
    description: "Launch the local Pixel Rogue SFX Studio web app in the background (if not already listening on the requested port) and optionally open it in the user's browser.",
    inputSchema: {
      type: "object",
      properties: {
        port: { type: "integer", description: "Port to listen on (default 4188)." },
        openBrowser: { type: "boolean", description: "Whether to open browser automatically (default true)." },
      },
    },
  },
];

async function isStudioRunning(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/state`);
    return res.ok;
  } catch {
    return false;
  }
}

async function handleToolCall(name, args = {}) {
  switch (name) {
    case "sfx_list_weapons": {
      const state = getStudioState();
      const weapons = args.weapon ? state.weapons.filter((w) => w.id === args.weapon) : state.weapons;
      return {
        revision: state.revision,
        bank: state.bank,
        weapons: weapons.map((w) => ({
          ...w,
          cueDetails: w.cues.map((cn) => {
            const c = state.cues[cn];
            return {
              cue: cn,
              label: c.label,
              source: c.source,
              lengthSec: c.live.length,
              takes: c.live.count,
              peak: c.live.peak,
              rmsDb: c.live.rmsDb,
              candidateCount: c.candidates.length,
            };
          }),
        })),
        domainClipCount: state.domainClips.length,
      };
    }
    case "sfx_list_candidates":
      return scanCandidates(args.weapon || null, args.cue || null);
    case "sfx_generate_preset_batch":
      return generatePresetBatch({ weapon: args.weapon || null, cue: args.cue || null });
    case "sfx_generate_custom_batch":
      return generateCustomBatch(args.candidates);
    case "sfx_adopt_candidates":
      return adoptCandidates(args.selections);
    case "sfx_revert_cue":
      return revertCueToSynth(args.cue);
    case "sfx_delete_candidate":
      return deleteCandidate(args.cue, args.candidateId);
    case "sfx_rebuild_bank":
      return rebuildBank();
    case "sfx_env_status":
      return getSfxEnvStatus();
    case "sfx_pedalboard_batch":
      return runPedalboardBatch(args.candidates);
    case "sfx_ai_generate_batch":
      return runStableAudioBatch(args.candidates, args.modelId || "stabilityai/stable-audio-open-1.0");
    case "sfx_open_studio": {
      const port = Number(args.port || 4188);
      const url = `http://127.0.0.1:${port}/`;
      if (await isStudioRunning(port)) {
        return { ok: true, alreadyRunning: true, url };
      }
      const cliArgs = [STUDIO_SCRIPT, "--port", String(port)];
      if (args.openBrowser === false) cliArgs.push("--no-open");
      spawn(process.execPath, cliArgs, { detached: true, stdio: "ignore" }).unref();
      return { ok: true, started: true, url };
    }
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", async (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req;
  try {
    req = JSON.parse(trimmed);
  } catch {
    return;
  }
  const { id, method, params } = req;
  if (id === undefined || id === null) {
    // Notification (e.g. notifications/initialized) — no response required
    return;
  }
  try {
    if (method === "initialize") {
      send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: params?.protocolVersion || "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
    } else if (method === "ping") {
      send({ jsonrpc: "2.0", id, result: {} });
    } else if (method === "tools/list") {
      send({ jsonrpc: "2.0", id, result: { tools: TOOLS } });
    } else if (method === "tools/call") {
      const data = await handleToolCall(params?.name, params?.arguments || {});
      send({
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
        },
      });
    } else {
      send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } });
    }
  } catch (err) {
    send({
      jsonrpc: "2.0",
      id,
      result: {
        isError: true,
        content: [{ type: "text", text: err instanceof Error ? err.message : String(err) }],
      },
    });
  }
});
