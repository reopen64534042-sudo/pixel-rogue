import { pickText } from "../i18n";
import { reachesDamageThreshold } from "../game/core/DamageMath";

type DamageMap = Readonly<Record<string, number>>;

export function reportValue(value: number): string {
  return value > 0 && value < 0.01 ? "＜0.01"
    : value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function percentage(value: number, total: number) {
  if (!total) return "";
  const percent = value / total * 100;
  return percent > 0 && percent < 0.1 ? "＜0.1%" : Number(percent.toFixed(1)) + "%";
}

function excess(settled: number, effective: number) {
  return reachesDamageThreshold(effective, settled) ? 0 : settled - effective;
}

/** 休整、结算与旧战绩共用。明细仅解释来源，不参与求和。旧档缺失有效扣血时保留原分母。 */
export function damageReport(settled: DamageMap, effective?: DamageMap | null, legacyTotal?: number) {
  const known = effective != null;
  const entries = Object.entries(settled).filter(([, value]) => value > 0);
  const settledTotal = !known && legacyTotal !== undefined ? legacyTotal
    : entries.reduce((sum, [, value]) => sum + value, 0);
  const total = known ? Object.values(effective).reduce((sum, value) => sum + value, 0) : settledTotal;
  const label = known ? pickText("有效扣血", "Damage Dealt") : pickText("旧档结算", "Legacy Damage");
  const detail = known
    ? `${pickText("结算（含溢出）", "Gross DMG")} ${reportValue(settledTotal)} · ${pickText("溢出", "Overkill")} ${reportValue(excess(settledTotal, total))}`
    : pickText("旧档仅有含溢出的结算量，缺少完整的有效扣血记录。", "Legacy totals include overkill. Effective damage unavailable.");
  const rows = entries.map(([key, amount]) => {
    const value = known ? effective[key] ?? 0 : amount;
    return {
      key, value, settled: amount,
      ratio: total > 0 ? Math.min(100, value / total * 100) : 0,
      percent: percentage(value, total),
      detail: known ? `${pickText("结算", "Total")} ${reportValue(amount)}（${percentage(amount, settledTotal)}） · ${pickText("溢出", "Overkill")} ${reportValue(excess(amount, value))}` : "",
    };
  }).sort((a, b) => b.value - a.value || b.settled - a.settled);
  return { label, total, detail, rows };
}
