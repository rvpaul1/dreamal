export function getDisplayOffset(root: Node, container: Node, offset: number): number {
  const ownerDoc = root.ownerDocument ?? document;
  if (container.nodeType !== Node.TEXT_NODE && root.contains(container)) {
    const range = ownerDoc.createRange();
    range.setStart(root, 0);
    range.setEnd(container, offset);
    return range.toString().length;
  }
  const walker = ownerDoc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let displayCol = 0;
  let node: Node | null;
  while ((node = walker.nextNode())) {
    if (node === container) {
      return displayCol + offset;
    }
    displayCol += node.textContent?.length ?? 0;
  }
  return displayCol;
}

export function getLineHeight(el: Element): number {
  const style = getComputedStyle(el);
  const lineHeight = parseFloat(style.lineHeight);
  if (!Number.isNaN(lineHeight)) return lineHeight;
  return parseFloat(style.fontSize) * 1.5;
}

export function getLineTextRoot(lineEl: HTMLElement): Element {
  return lineEl.querySelector(".line-text") ?? lineEl;
}
