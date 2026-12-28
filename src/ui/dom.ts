export function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`缺少 UI 节点 #${id}`);
  return found;
}
export function elementWithin(
  parent: HTMLElement,
  selector: string,
): HTMLElement {
  const found = parent.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`缺少 UI 节点 ${selector}`);
  return found;
}

/** 鼠标切到手柄时，浏览器可能仍按指针输入判断 :focus-visible。 */
export function hasNavigationFocus(node: Element): boolean {
  return node.matches(":focus-visible") ||
    node.matches("#stage[data-input]:not([data-input=keyboard],[data-input=touch]) :focus");
}

/** 保留原生控件和属性面板中可聚焦的卷动区、折叠项。 */
export function trapTabFocus(event: KeyboardEvent, root: HTMLElement): void {
  if (event.key !== "Tab") return;
  const controls = Array.from(root.querySelectorAll<HTMLElement>(
    "button, input, select, textarea, summary, [href], [tabindex]",
  )).filter(node => node.tabIndex >= 0 && !node.matches(":disabled") &&
    !node.closest("[inert]") && node.getClientRects().length > 0);
  const first = controls[0], last = controls[controls.length - 1];
  if (!root.contains(document.activeElement) || (event.shiftKey && document.activeElement === first)) {
    event.preventDefault();
    (event.shiftKey ? last : first)?.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first?.focus();
  }
}
