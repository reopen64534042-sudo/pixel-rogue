import { LASER_TALENTS } from "./laser";
import { MISSILE_TALENTS } from "./missile";
import { DOMAIN_TALENTS } from "./domain";
import type { Talent } from "../../core/types";
import { MAGE_TALENTS } from "./mage";
import { SHOOTER_TALENTS } from "./shooter";
import { WARRIOR_TALENTS } from "./warrior";

/** 当前职业卡的统一入口。 */
export * from "./common";
/** 仅兼容历史 parity 与职业池测试。游戏不读取此空表。 */
export const LEGACY_UPGRADES: Talent[] = [];
export { SHOOTER_TALENTS } from "./shooter";
export { WARRIOR_TALENTS, LIGHTNING_FLASH } from "./warrior";
export { MAGE_TALENTS, MAGE_VARIANT_ESCAPE } from "./mage";

export const UPGRADES: Talent[] = [
  ...SHOOTER_TALENTS,
  ...MAGE_TALENTS,
  ...WARRIOR_TALENTS,
  ...LASER_TALENTS,
  ...MISSILE_TALENTS,
  ...DOMAIN_TALENTS,
];
