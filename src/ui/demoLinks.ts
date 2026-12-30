import { getEnabledDemoLinks } from "../config/edition";
import { t } from "../i18n";

export function renderDemoLinks(host: HTMLElement): void {
  const links = getEnabledDemoLinks();
  host.classList.toggle("hidden", !links.length);
  host.replaceChildren(...links.map(link => {
    const anchor = document.createElement("a");
    anchor.href = link.href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    anchor.textContent = t(link.labelKey);
    return anchor;
  }));
}
