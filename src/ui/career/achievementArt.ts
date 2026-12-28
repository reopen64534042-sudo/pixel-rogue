import type { Achievement, AchievementId } from "../../game/meta/achievements";
import { WEAPON_ICON_ID, type IconId } from "../icons";

const icons = {
  "first-run": "compass", ruins: "castle", lava: "volcano", "first-clear": "crown",
  endless: "galaxy", night: "moon", stars: "star",
  vanguard: "bow", breakthrough: "sword", "elite-hunter": "armor", "beast-hunter": "skull",
  summit: "arrowUp", "heavy-hit": "starburst", legion: "meteor",
  "all-weapons": "shieldBadge", "ten-clears": "trophy", hard: "shield",
  inferno: "burn", desperate: "diamond", fate: "dice", "fate-reversed": "gem",
} satisfies Record<Exclude<AchievementId, `master-${string}`>, IconId>;

export function achievementIcon(goal: Achievement): IconId {
  return "weapon" in goal ? WEAPON_ICON_ID[goal.weapon] : icons[goal.id];
}
