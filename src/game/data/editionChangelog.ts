import type { Locale } from "../../i18n/types";
import { CHANGELOG, CURRENT_VERSION, type ChangelogEntry } from "./changelog";
import { DEMO_CURRENT_VERSION, getDemoChangelog } from "./demoChangelog";

export const EDITION_VERSION: string =
  import.meta.env.VITE_BUILD_EDITION === "demo" ? DEMO_CURRENT_VERSION : CURRENT_VERSION;

export function getEditionChangelog(locale: Locale): readonly ChangelogEntry[] {
  return import.meta.env.VITE_BUILD_EDITION === "demo" ? getDemoChangelog(locale) : CHANGELOG;
}
