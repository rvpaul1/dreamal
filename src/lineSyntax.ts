export interface HeadingInfo {
  level: number;
  prefixLength: number;
  collapsed: boolean;
  scrollableLines?: number;
}

export interface BulletInfo {
  indentLevel: number;
  prefixLength: number;
}

const HEADING_REGEX = /^(?:~S(\d+)~ )?(\^ )?(#{1,6}) /;
const SCROLLABLE_PREFIX_REGEX = /^~S\d+~ /;
const BULLET_REGEX = /^(\t+)- /;
const COLLAPSE_MARKER = "^ ";

export const MAX_BULLET_INDENT = 5;

export function getHeadingInfo(line: string): HeadingInfo | null {
  const match = line.match(HEADING_REGEX);
  if (!match) return null;
  return {
    level: match[3].length,
    prefixLength: match[0].length,
    collapsed: !!match[2],
    scrollableLines: match[1] ? parseInt(match[1], 10) : undefined,
  };
}

export function getHeadingLevel(line: string): number {
  return getHeadingInfo(line)?.level ?? Infinity;
}

export function isHeadingLine(line: string): boolean {
  return HEADING_REGEX.test(line);
}

export function isCollapsedHeading(line: string): boolean {
  return getHeadingInfo(line)?.collapsed ?? false;
}

export function getScrollableLines(line: string): number | null {
  return getHeadingInfo(line)?.scrollableLines ?? null;
}

export function isScrollableHeading(line: string): boolean {
  return SCROLLABLE_PREFIX_REGEX.test(line);
}

export function removeScrollable(line: string): string {
  return line.replace(SCROLLABLE_PREFIX_REGEX, "");
}

export function setScrollable(line: string, visibleLines: number): string {
  return `~S${visibleLines}~ ${removeScrollable(line)}`;
}

export function toggleCollapsed(line: string): string {
  const info = getHeadingInfo(line);
  if (!info) return line;
  const scrollablePrefix = line.match(SCROLLABLE_PREFIX_REGEX)?.[0] ?? "";
  const rest = line.slice(scrollablePrefix.length);
  return info.collapsed
    ? scrollablePrefix + rest.slice(COLLAPSE_MARKER.length)
    : scrollablePrefix + COLLAPSE_MARKER + rest;
}

export function getBulletInfo(line: string): BulletInfo | null {
  const match = line.match(BULLET_REGEX);
  if (!match) return null;
  return {
    indentLevel: match[1].length,
    prefixLength: match[0].length,
  };
}

export function isBulletLine(line: string): boolean {
  return BULLET_REGEX.test(line);
}

export function getTopLevelHeadingForLine(lines: string[], lineIndex: number): string | null {
  for (let i = Math.min(lineIndex, lines.length - 1); i >= 0; i--) {
    const info = getHeadingInfo(lines[i]);
    if (info?.level === 1) {
      return lines[i].slice(info.prefixLength).trim() || null;
    }
  }
  return null;
}

export function getHiddenPrefixLength(line: string, isCursorLine: boolean): number {
  const heading = getHeadingInfo(line);
  if (heading && !isCursorLine) return heading.prefixLength;
  return getBulletInfo(line)?.prefixLength ?? 0;
}
