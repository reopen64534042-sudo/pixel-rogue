import { beforeEach, expect, it } from "vitest";
import { GameCore } from "../src/game/core/GameCore";
import { TECH_KEY } from "../src/game/meta/TechStore";
import { ACTIVE_RUN_KEY, LEGACY_RUN_BACKUP_KEY } from "../src/services/RunSaveService";
import { getSaveBackend, registerSaveBackend } from "../src/services/SaveBackend";
import { RECORD_KEY } from "../src/services/StorageService";
import { checkpointVictory } from "./fixtures/checkpointVictory";

const data = new Map<string, string>();
beforeEach(() => {
  const previous = getSaveBackend();
  data.clear();
  registerSaveBackend({
    kind: "memory",
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, value); },
    removeItem: key => { data.delete(key); },
  });
  return () => registerSaveBackend(previous);
});

function victory() {
  const core = new GameCore();
  core.audio.muted = true;
  core.startGame("shooter", "katana", "missile", "arcane", 1, false);
  core.pendingLevels = 0;
  core.startTalentPending = false;
  core.waveN = 30;
  core.triggerVictory();
  const [record] = core.storage.read();
  const snapshot = core.runSave.load();
  if (!snapshot?.runRecordTimestamp || !record?.runId) throw new Error("缺少通关断点或战绩");
  return { snapshot, record, conflict: JSON.stringify([{ ...record, difficulty: 3 }]) };
}

it("胜利页开启后只替换战绩，也不能清档或进入无尽", () => {
  const { conflict } = victory();
  const original = data.get(ACTIVE_RUN_KEY);
  const core = new GameCore();
  expect(core.resumeSavedRun()).toBe(true);
  data.set(RECORD_KEY, conflict);
  core.leaveVictory();
  expect(core.continueEndless()).toBe(false);
  expect(data.get(ACTIVE_RUN_KEY)).toBe(original);
  expect(data.get(RECORD_KEY)).toBe(conflict);
});

it("v1 备份期间战绩换成不同难度，拒绝原槽写回", () => {
  const { snapshot, record } = checkpointVictory(1);
  const conflict = JSON.stringify([{ ...record, difficulty: 3 }]);
  const original = JSON.stringify(snapshot);
  data.set(RECORD_KEY, JSON.stringify([record]));
  data.set(ACTIVE_RUN_KEY, original);
  const core = new GameCore();
  core.audio.muted = true;
  expect(core.resumeSavedRun()).toBe(true);
  const backend = getSaveBackend();
  registerSaveBackend({ ...backend, setItem(key, value) {
    backend.setItem(key, value);
    if (key === LEGACY_RUN_BACKUP_KEY) data.set(RECORD_KEY, conflict);
  } });
  core.continueEndless();
  expect(data.get(LEGACY_RUN_BACKUP_KEY)).toBe(original);
  expect(data.get(ACTIVE_RUN_KEY)).toBe(original);
});

it("同一局的阵亡凭据与战绩构筑冲突，两处残片都不发", () => {
  const { record } = checkpointVictory(2);
  const pendingShards = { waves: [3], fateTax: false };
  const defeat = { ...record, details: { ...record.details, endless: true }, settled: true, w: 34, pendingShards };
  const original = JSON.stringify({ v: 2, kind: "pending-defeat", record: defeat });
  data.set(ACTIVE_RUN_KEY, original);
  data.set(RECORD_KEY, JSON.stringify([{ ...record, difficulty: 3, pendingShards }]));
  const core = new GameCore();
  const result = core.recoverShardClaims(core.runSave.refreshMenuSummary());
  expect(result.conflict).toBe(true);
  expect(data.has(TECH_KEY)).toBe(false);
  expect(data.get(ACTIVE_RUN_KEY)).toBe(original);
});
