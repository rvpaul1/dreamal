import { MAX_BULLET_INDENT, getBulletInfo, getHeadingLevel } from "./lineSyntax";

export interface CursorPosition {
  line: number;
  col: number;
}

export interface EditorState {
  lines: string[];
  cursor: CursorPosition;
  selectionAnchor: CursorPosition | null;
}

export function posEqual(a: CursorPosition, b: CursorPosition): boolean {
  return a.line === b.line && a.col === b.col;
}

export function posBefore(a: CursorPosition, b: CursorPosition): boolean {
  return a.line < b.line || (a.line === b.line && a.col < b.col);
}

export function getSelectionBounds(
  anchor: CursorPosition,
  focus: CursorPosition
): { start: CursorPosition; end: CursorPosition } {
  if (posBefore(anchor, focus)) {
    return { start: anchor, end: focus };
  }
  return { start: focus, end: anchor };
}

export function hasSelection(state: EditorState): boolean {
  return state.selectionAnchor !== null && !posEqual(state.selectionAnchor, state.cursor);
}

export function getSelectedText(state: EditorState): string {
  if (!hasSelection(state) || !state.selectionAnchor) {
    return "";
  }
  const { start, end } = getSelectionBounds(state.selectionAnchor, state.cursor);

  if (start.line === end.line) {
    return state.lines[start.line].slice(start.col, end.col);
  }

  const lines: string[] = [];
  lines.push(state.lines[start.line].slice(start.col));
  for (let i = start.line + 1; i < end.line; i++) {
    lines.push(state.lines[i]);
  }
  lines.push(state.lines[end.line].slice(0, end.col));
  return lines.join("\n");
}

export function deleteSelection(state: EditorState): EditorState {
  if (!state.selectionAnchor) {
    return state;
  }
  const { start, end } = getSelectionBounds(state.selectionAnchor, state.cursor);
  const newLines = [...state.lines];
  const before = newLines[start.line].slice(0, start.col);
  const after = newLines[end.line].slice(end.col);
  newLines[start.line] = before + after;
  newLines.splice(start.line + 1, end.line - start.line);
  return {
    lines: newLines,
    cursor: start,
    selectionAnchor: null,
  };
}

function withoutSelection(state: EditorState): EditorState {
  return hasSelection(state) ? deleteSelection(state) : state;
}

function clampPosition(lines: string[], pos: CursorPosition): CursorPosition {
  const line = Math.max(0, Math.min(pos.line, lines.length - 1));
  const col = Math.max(0, Math.min(pos.col, lines[line].length));
  return { line, col };
}

export function moveCursorTo(
  state: EditorState,
  pos: CursorPosition,
  isShift: boolean
): EditorState {
  return {
    ...state,
    cursor: clampPosition(state.lines, pos),
    selectionAnchor: isShift ? state.selectionAnchor ?? state.cursor : null,
  };
}

export function setCursor(state: EditorState, pos: CursorPosition): EditorState {
  return moveCursorTo(state, pos, false);
}

export function setCursorWithAnchor(
  state: EditorState,
  cursorPos: CursorPosition,
  anchorPos: CursorPosition
): EditorState {
  return {
    ...state,
    cursor: clampPosition(state.lines, cursorPos),
    selectionAnchor: clampPosition(state.lines, anchorPos),
  };
}

export function selectAll(state: EditorState): EditorState {
  const lastLine = state.lines.length - 1;
  return {
    ...state,
    cursor: { line: lastLine, col: state.lines[lastLine].length },
    selectionAnchor: { line: 0, col: 0 },
  };
}

export function moveCursorLeft(state: EditorState, isShift: boolean): EditorState {
  if (!isShift && hasSelection(state)) {
    return moveCursorTo(state, getSelectionBounds(state.selectionAnchor!, state.cursor).start, false);
  }
  const { line, col } = state.cursor;
  if (col > 0) return moveCursorTo(state, { line, col: col - 1 }, isShift);
  if (line > 0) return moveCursorTo(state, { line: line - 1, col: state.lines[line - 1].length }, isShift);
  return moveCursorTo(state, state.cursor, isShift);
}

export function moveCursorRight(state: EditorState, isShift: boolean): EditorState {
  if (!isShift && hasSelection(state)) {
    return moveCursorTo(state, getSelectionBounds(state.selectionAnchor!, state.cursor).end, false);
  }
  const { line, col } = state.cursor;
  if (col < state.lines[line].length) return moveCursorTo(state, { line, col: col + 1 }, isShift);
  if (line < state.lines.length - 1) return moveCursorTo(state, { line: line + 1, col: 0 }, isShift);
  return moveCursorTo(state, state.cursor, isShift);
}

export function moveCursorUp(state: EditorState, isShift: boolean): EditorState {
  const { line, col } = state.cursor;
  const target = line > 0 ? { line: line - 1, col } : { line: 0, col: 0 };
  return moveCursorTo(state, target, isShift);
}

export function moveCursorDown(state: EditorState, isShift: boolean): EditorState {
  const { line, col } = state.cursor;
  const target =
    line < state.lines.length - 1
      ? { line: line + 1, col }
      : { line, col: state.lines[line].length };
  return moveCursorTo(state, target, isShift);
}

export function moveCursorToLineStart(state: EditorState, isShift: boolean): EditorState {
  return moveCursorTo(state, { line: state.cursor.line, col: 0 }, isShift);
}

export function moveCursorToLineEnd(state: EditorState, isShift: boolean): EditorState {
  const { line } = state.cursor;
  return moveCursorTo(state, { line, col: state.lines[line].length }, isShift);
}

export function moveCursorToDocStart(state: EditorState, isShift: boolean): EditorState {
  return moveCursorTo(state, { line: 0, col: state.cursor.col }, isShift);
}

export function moveCursorToDocEnd(state: EditorState, isShift: boolean): EditorState {
  return moveCursorTo(state, { line: state.lines.length - 1, col: state.cursor.col }, isShift);
}

export function replaceLine(state: EditorState, lineIndex: number, text: string): EditorState {
  if (state.lines[lineIndex] === undefined || state.lines[lineIndex] === text) {
    return state;
  }
  const newLines = [...state.lines];
  newLines[lineIndex] = text;
  return { ...state, lines: newLines };
}

export function replaceRange(
  state: EditorState,
  lineIndex: number,
  startCol: number,
  endCol: number,
  text: string
): EditorState {
  const lineText = state.lines[lineIndex];
  if (lineText === undefined) return state;
  const replaced = replaceLine(
    state,
    lineIndex,
    lineText.slice(0, startCol) + text + lineText.slice(endCol)
  );
  return {
    ...replaced,
    cursor: { line: lineIndex, col: startCol + text.length },
    selectionAnchor: null,
  };
}

export function replaceBeforeCursor(state: EditorState, length: number, text: string): EditorState {
  const { line, col } = state.cursor;
  return replaceRange(state, line, Math.max(0, col - length), col, text);
}

export function backspace(state: EditorState): EditorState {
  if (hasSelection(state)) {
    return deleteSelection(state);
  }

  const { line, col } = state.cursor;
  const currentLine = state.lines[line];

  const bulletInfo = getBulletInfo(currentLine);
  if (bulletInfo && col > 0 && col <= bulletInfo.prefixLength) {
    return replaceRange(state, line, 0, bulletInfo.prefixLength, "");
  }

  if (col > 0) {
    return replaceRange(state, line, col - 1, col, "");
  }

  if (line > 0) {
    const prevLine = state.lines[line - 1];
    const newLines = [...state.lines];
    newLines[line - 1] = prevLine + currentLine;
    newLines.splice(line, 1);
    return {
      lines: newLines,
      cursor: { line: line - 1, col: prevLine.length },
      selectionAnchor: null,
    };
  }

  return state;
}

export function deleteForward(state: EditorState): EditorState {
  if (hasSelection(state)) {
    return deleteSelection(state);
  }

  const { line, col } = state.cursor;
  const currentLine = state.lines[line];

  if (col < currentLine.length) {
    return replaceLine(state, line, currentLine.slice(0, col) + currentLine.slice(col + 1));
  }

  if (line < state.lines.length - 1) {
    const newLines = [...state.lines];
    newLines[line] = currentLine + state.lines[line + 1];
    newLines.splice(line + 1, 1);
    return { ...state, lines: newLines };
  }

  return state;
}

export function insertCharacter(state: EditorState, char: string): EditorState {
  const working = withoutSelection(state);
  const { line, col } = working.cursor;
  return replaceRange(working, line, col, col, char);
}

export function insertTab(state: EditorState): EditorState {
  return insertCharacter(state, "\t");
}

export function insertNewline(state: EditorState): EditorState {
  return insertText(state, "\n");
}

export function insertText(state: EditorState, text: string): EditorState {
  const working = withoutSelection(state);
  const { line, col } = working.cursor;
  const currentLine = working.lines[line];
  const before = currentLine.slice(0, col);
  const after = currentLine.slice(col);

  const textLines = text.split("\n");
  const lastTextLine = textLines[textLines.length - 1];

  const newLines = [...working.lines];
  if (textLines.length === 1) {
    newLines[line] = before + text + after;
  } else {
    newLines[line] = before + textLines[0];
    newLines.splice(line + 1, 0, ...textLines.slice(1, -1), lastTextLine + after);
  }

  return {
    lines: newLines,
    cursor: {
      line: line + textLines.length - 1,
      col: textLines.length === 1 ? col + text.length : lastTextLine.length,
    },
    selectionAnchor: null,
  };
}

export function createInitialState(): EditorState {
  return {
    lines: [""],
    cursor: { line: 0, col: 0 },
    selectionAnchor: null,
  };
}

function swapLines(state: EditorState, delta: -1 | 1): EditorState {
  const { line, col } = state.cursor;
  const target = line + delta;
  if (target < 0 || target >= state.lines.length) {
    return state;
  }

  const newLines = [...state.lines];
  [newLines[line], newLines[target]] = [newLines[target], newLines[line]];

  return {
    lines: newLines,
    cursor: { line: target, col: Math.min(col, newLines[target].length) },
    selectionAnchor: null,
  };
}

export function swapLineUp(state: EditorState): EditorState {
  return swapLines(state, -1);
}

export function swapLineDown(state: EditorState): EditorState {
  return swapLines(state, 1);
}

export function insertCharacterWithBulletCheck(state: EditorState, char: string): EditorState {
  const working = withoutSelection(state);

  if (char === " ") {
    const { line, col } = working.cursor;
    const currentLine = working.lines[line];
    const potentialBullet = currentLine.slice(0, col).match(/^(\t*)-$/);
    if (potentialBullet) {
      const indentLevel = Math.min(potentialBullet[1].length + 1, MAX_BULLET_INDENT);
      const prefix = "\t".repeat(indentLevel) + "- ";
      return {
        ...replaceLine(working, line, prefix + currentLine.slice(col)),
        cursor: { line, col: prefix.length },
        selectionAnchor: null,
      };
    }
  }

  return insertCharacter(working, char);
}

export function insertNewlineWithBullet(state: EditorState): EditorState {
  const working = withoutSelection(state);
  const { line, col } = working.cursor;
  const currentLine = working.lines[line];
  const bulletInfo = getBulletInfo(currentLine);

  if (!bulletInfo) {
    return insertNewline(working);
  }

  const contentAfterPrefix = currentLine.slice(bulletInfo.prefixLength);
  if (contentAfterPrefix.trim() === "" && col <= bulletInfo.prefixLength) {
    return {
      ...replaceLine(working, line, ""),
      cursor: { line, col: 0 },
      selectionAnchor: null,
    };
  }

  const bulletPrefix = "\t".repeat(bulletInfo.indentLevel) + "- ";
  const newLines = [...working.lines];
  newLines[line] = currentLine.slice(0, col);
  newLines.splice(line + 1, 0, bulletPrefix + currentLine.slice(col));

  return {
    lines: newLines,
    cursor: { line: line + 1, col: bulletPrefix.length },
    selectionAnchor: null,
  };
}

export function indentBullet(state: EditorState): EditorState {
  const { line, col } = state.cursor;
  const currentLine = state.lines[line];
  const bulletInfo = getBulletInfo(currentLine);

  if (!bulletInfo || bulletInfo.indentLevel >= MAX_BULLET_INDENT) {
    return insertTab(state);
  }

  return {
    ...replaceLine(state, line, "\t" + currentLine),
    cursor: { line, col: col + 1 },
    selectionAnchor: null,
  };
}

export function outdentBullet(state: EditorState): EditorState {
  const { line, col } = state.cursor;
  const currentLine = state.lines[line];
  const bulletInfo = getBulletInfo(currentLine);

  if (!bulletInfo || bulletInfo.indentLevel <= 1) {
    return state;
  }

  return {
    ...replaceLine(state, line, currentLine.slice(1)),
    cursor: { line, col: Math.max(0, col - 1) },
    selectionAnchor: null,
  };
}

export function getHiddenLines(
  state: EditorState,
  cursorLine: number,
  selectionRange?: { start: number; end: number }
): Set<number> {
  const hidden = new Set<number>();
  const lines = state.lines;

  const rangeStart = selectionRange?.start ?? cursorLine;
  const rangeEnd = selectionRange?.end ?? cursorLine;

  let smallestLevel = Infinity;
  for (let i = rangeStart; i <= rangeEnd; i++) {
    smallestLevel = Math.min(smallestLevel, getHeadingLevel(lines[i]));
  }

  if (smallestLevel === Infinity) {
    return hidden;
  }

  for (let i = 0; i < lines.length; i++) {
    if (i >= rangeStart && i <= rangeEnd) continue;
    if (getHeadingLevel(lines[i]) > smallestLevel) {
      hidden.add(i);
    }
  }

  return hidden;
}

export function getCollapsedHiddenLines(
  lines: string[],
  collapsedHeadings: Set<number>
): Set<number> {
  const hidden = new Set<number>();

  for (const headingLine of collapsedHeadings) {
    if (headingLine >= lines.length) continue;
    const { end } = getHeadingSectionRange(lines, headingLine);
    for (let i = headingLine + 1; i <= end; i++) {
      hidden.add(i);
    }
  }

  return hidden;
}

export function getHeadingSectionRange(
  lines: string[],
  headingLine: number
): { start: number; end: number } {
  const headingLevel = getHeadingLevel(lines[headingLine]);
  if (headingLevel === Infinity) {
    return { start: headingLine, end: headingLine };
  }

  let end = headingLine;
  for (let i = headingLine + 1; i < lines.length; i++) {
    if (getHeadingLevel(lines[i]) <= headingLevel) {
      break;
    }
    end = i;
  }

  return { start: headingLine, end };
}

function findVisibleLine(
  lineCount: number,
  fromLine: number,
  step: -1 | 1,
  hiddenLines: Set<number>
): number {
  for (let i = fromLine + step; i >= 0 && i < lineCount; i += step) {
    if (!hiddenLines.has(i)) {
      return i;
    }
  }
  return -1;
}

function getSelectionLineRange(state: EditorState): { start: number; end: number } | null {
  if (!state.selectionAnchor) return null;
  const { start, end } = getSelectionBounds(state.selectionAnchor, state.cursor);
  return { start: start.line, end: end.line };
}

function expandRangeToIncludeHidden(
  range: { start: number; end: number },
  lineCount: number,
  hiddenLines: Set<number>
): { start: number; end: number } {
  let end = range.end;
  while (end + 1 < lineCount && hiddenLines.has(end + 1)) {
    end++;
  }
  return { start: range.start, end };
}

function swapHeadingSection(
  state: EditorState,
  hiddenLines: Set<number>,
  direction: -1 | 1
): EditorState {
  const { line, col } = state.cursor;
  const lines = state.lines;
  const selectionRange = getSelectionLineRange(state);

  if (!selectionRange && getHeadingLevel(lines[line]) === Infinity) {
    return swapLines(state, direction);
  }

  const currentSection = selectionRange
    ? expandRangeToIncludeHidden(selectionRange, lines.length, hiddenLines)
    : getHeadingSectionRange(lines, line);

  const neighborLine = findVisibleLine(
    lines.length,
    direction === -1 ? currentSection.start : currentSection.end,
    direction,
    hiddenLines
  );
  if (neighborLine === -1) {
    return state;
  }

  const neighborSection = getHeadingSectionRange(lines, neighborLine);
  const [first, second] =
    direction === -1 ? [neighborSection, currentSection] : [currentSection, neighborSection];

  const newLines = [...lines];
  newLines.splice(
    first.start,
    second.end - first.start + 1,
    ...lines.slice(second.start, second.end + 1),
    ...lines.slice(first.start, first.end + 1)
  );

  const lineOffset =
    direction === -1
      ? neighborSection.start - currentSection.start
      : neighborSection.end - currentSection.end;

  const shift = (pos: CursorPosition): CursorPosition => {
    const shiftedLine = pos.line + lineOffset;
    return { line: shiftedLine, col: Math.min(pos.col, newLines[shiftedLine].length) };
  };

  return {
    lines: newLines,
    cursor: shift({ line, col }),
    selectionAnchor: state.selectionAnchor ? shift(state.selectionAnchor) : null,
  };
}

export function swapHeadingSectionUp(state: EditorState, hiddenLines: Set<number>): EditorState {
  return swapHeadingSection(state, hiddenLines, -1);
}

export function swapHeadingSectionDown(state: EditorState, hiddenLines: Set<number>): EditorState {
  return swapHeadingSection(state, hiddenLines, 1);
}

export function toggleInlineFormat(state: EditorState, marker: string): EditorState {
  if (!hasSelection(state) || !state.selectionAnchor) {
    const { line, col } = state.cursor;
    return {
      ...replaceRange(state, line, col, col, marker + marker),
      cursor: { line, col: col + marker.length },
    };
  }

  const { start, end } = getSelectionBounds(state.selectionAnchor, state.cursor);

  if (start.line !== end.line) {
    return state;
  }

  const line = start.line;
  const currentLine = state.lines[line];
  const selectedText = currentLine.slice(start.col, end.col);
  const beforeSel = currentLine.slice(0, start.col);
  const afterSel = currentLine.slice(end.col);

  const alreadyWrapped = beforeSel.endsWith(marker) && afterSel.startsWith(marker);
  const newLine = alreadyWrapped
    ? beforeSel.slice(0, beforeSel.length - marker.length) + selectedText + afterSel.slice(marker.length)
    : beforeSel + marker + selectedText + marker + afterSel;

  const offset = alreadyWrapped ? -marker.length : marker.length;
  const newStart = { line, col: start.col + offset };
  const newEnd = { line, col: end.col + offset };
  const cursorIsAtStart = posEqual(state.cursor, start);

  return {
    lines: replaceLine(state, line, newLine).lines,
    cursor: cursorIsAtStart ? newStart : newEnd,
    selectionAnchor: cursorIsAtStart ? newEnd : newStart,
  };
}

const URL_WITH_PROTOCOL_REGEX = /^(?:https?|ftp):\/\/(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}(?:[/?#][^\s]*)?$/i;
const URL_WITH_WWW_REGEX = /^www\.(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}(?:[/?#][^\s]*)?$/i;
const DOMAIN_WITH_KNOWN_TLD_REGEX = /^(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+(?:com|org|net|io|dev|app|ai|co|uk|edu|gov|me|us|info|biz|tv|xyz|tech|online|site|store|blog|news|cloud|digital|studio)(?:[/?#][^\s]*)?$/i;

function stripTrailingPunctuation(text: string): string {
  return text.replace(/[.,;:!?)\]}>'"]+$/, "");
}

export function isUrlOrDomain(text: string): boolean {
  if (!text || text.length < 4) return false;
  return (
    URL_WITH_PROTOCOL_REGEX.test(text) ||
    URL_WITH_WWW_REGEX.test(text) ||
    DOMAIN_WITH_KNOWN_TLD_REGEX.test(text)
  );
}

function linkifyTrailingWord(text: string): string | null {
  const match = text.match(/(\S+)$/);
  if (!match) return null;

  const rawWord = match[1];
  const wordStart = match.index!;
  const word = stripTrailingPunctuation(rawWord);

  if (!word || !isUrlOrDomain(word)) return null;
  if (wordStart > 0 && text[wordStart - 1] === "(") return null;

  return text.slice(0, wordStart) + `[${word}](${word})` + rawWord.slice(word.length);
}

export function tryFormatUrlBeforeSpace(state: EditorState): EditorState | null {
  const { line, col } = state.cursor;
  const currentLine = state.lines[line];

  if (col === 0 || currentLine[col - 1] !== " ") return null;

  const linkified = linkifyTrailingWord(currentLine.slice(0, col - 1));
  if (linkified === null) return null;

  return {
    ...replaceLine(state, line, linkified + currentLine.slice(col - 1)),
    cursor: { line, col: linkified.length + 1 },
  };
}

export function tryFormatUrlBeforeNewline(state: EditorState): EditorState | null {
  const { line } = state.cursor;
  if (line === 0) return null;

  const linkified = linkifyTrailingWord(state.lines[line - 1]);
  if (linkified === null) return null;

  return replaceLine(state, line - 1, linkified);
}
