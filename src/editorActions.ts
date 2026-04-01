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

export function moveCursorLeft(state: EditorState, isShift: boolean): EditorState {
  const { line, col } = state.cursor;
  let newPos: CursorPosition;

  if (col > 0) {
    newPos = { line, col: col - 1 };
  } else if (line > 0) {
    newPos = { line: line - 1, col: state.lines[line - 1].length };
  } else {
    newPos = state.cursor;
  }

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }

  if (hasSelection(state)) {
    const { start } = getSelectionBounds(state.selectionAnchor!, state.cursor);
    newPos = start;
  }

  return {
    ...state,
    cursor: newPos,
    selectionAnchor: null,
  };
}

export function moveCursorRight(state: EditorState, isShift: boolean): EditorState {
  const { line, col } = state.cursor;
  const currentLine = state.lines[line];
  let newPos: CursorPosition;

  if (col < currentLine.length) {
    newPos = { line, col: col + 1 };
  } else if (line < state.lines.length - 1) {
    newPos = { line: line + 1, col: 0 };
  } else {
    newPos = state.cursor;
  }

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }

  if (hasSelection(state)) {
    const { end } = getSelectionBounds(state.selectionAnchor!, state.cursor);
    newPos = end;
  }

  return {
    ...state,
    cursor: newPos,
    selectionAnchor: null,
  };
}

export function moveCursorUp(state: EditorState, isShift: boolean): EditorState {
  const { line, col } = state.cursor;
  let newPos: CursorPosition;

  if (line > 0) {
    const newCol = Math.min(col, state.lines[line - 1].length);
    newPos = { line: line - 1, col: newCol };
  } else {
    newPos = { line: 0, col: 0 };
  }

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }

  return {
    ...state,
    cursor: newPos,
    selectionAnchor: null,
  };
}

export function moveCursorDown(state: EditorState, isShift: boolean): EditorState {
  const { line, col } = state.cursor;
  const currentLine = state.lines[line];
  let newPos: CursorPosition;

  if (line < state.lines.length - 1) {
    const newCol = Math.min(col, state.lines[line + 1].length);
    newPos = { line: line + 1, col: newCol };
  } else {
    newPos = { line, col: currentLine.length };
  }

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }

  return {
    ...state,
    cursor: newPos,
    selectionAnchor: null,
  };
}

export function backspace(state: EditorState): EditorState {
  if (hasSelection(state)) {
    return deleteSelection(state);
  }

  const { line, col } = state.cursor;
  const currentLine = state.lines[line];

  const bulletInfo = getBulletInfo(currentLine);
  if (bulletInfo && col > 0 && col <= bulletInfo.prefixLength) {
    const newLine = currentLine.slice(bulletInfo.prefixLength);
    const newLines = [...state.lines];
    newLines[line] = newLine;
    return {
      lines: newLines,
      cursor: { line, col: 0 },
      selectionAnchor: null,
    };
  }

  if (col > 0) {
    const newLine = currentLine.slice(0, col - 1) + currentLine.slice(col);
    const newLines = [...state.lines];
    newLines[line] = newLine;
    return {
      lines: newLines,
      cursor: { line, col: col - 1 },
      selectionAnchor: null,
    };
  }

  if (line > 0) {
    const prevLine = state.lines[line - 1];
    const newCol = prevLine.length;
    const newLines = [...state.lines];
    newLines[line - 1] = prevLine + currentLine;
    newLines.splice(line, 1);
    return {
      lines: newLines,
      cursor: { line: line - 1, col: newCol },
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
    const newLine = currentLine.slice(0, col) + currentLine.slice(col + 1);
    const newLines = [...state.lines];
    newLines[line] = newLine;
    return {
      ...state,
      lines: newLines,
    };
  }

  if (line < state.lines.length - 1) {
    const newLines = [...state.lines];
    newLines[line] = currentLine + state.lines[line + 1];
    newLines.splice(line + 1, 1);
    return {
      ...state,
      lines: newLines,
    };
  }

  return state;
}

export function insertTab(state: EditorState): EditorState {
  let workingState = state;
  if (hasSelection(state)) {
    workingState = deleteSelection(state);
  }

  const { line, col } = workingState.cursor;
  const targetLine = workingState.lines[line];
  const newLines = [...workingState.lines];
  newLines[line] = targetLine.slice(0, col) + "\t" + targetLine.slice(col);

  return {
    lines: newLines,
    cursor: { line, col: col + 1 },
    selectionAnchor: null,
  };
}

export function insertNewline(state: EditorState): EditorState {
  let workingState = state;
  if (hasSelection(state)) {
    workingState = deleteSelection(state);
  }

  const { line, col } = workingState.cursor;
  const targetLine = workingState.lines[line];
  const before = targetLine.slice(0, col);
  const after = targetLine.slice(col);
  const newLines = [...workingState.lines];
  newLines[line] = before;
  newLines.splice(line + 1, 0, after);

  return {
    lines: newLines,
    cursor: { line: line + 1, col: 0 },
    selectionAnchor: null,
  };
}

export function insertCharacter(state: EditorState, char: string): EditorState {
  let workingState = state;
  if (hasSelection(state)) {
    workingState = deleteSelection(state);
  }

  const { line, col } = workingState.cursor;
  const targetLine = workingState.lines[line];
  const newLines = [...workingState.lines];
  newLines[line] = targetLine.slice(0, col) + char + targetLine.slice(col);

  return {
    lines: newLines,
    cursor: { line, col: col + 1 },
    selectionAnchor: null,
  };
}

export function insertText(state: EditorState, text: string): EditorState {
  let workingState = state;
  if (hasSelection(state)) {
    workingState = deleteSelection(state);
  }

  const { line, col } = workingState.cursor;
  const currentLine = workingState.lines[line];
  const before = currentLine.slice(0, col);
  const after = currentLine.slice(col);

  const textLines = text.split("\n");

  if (textLines.length === 1) {
    const newLines = [...workingState.lines];
    newLines[line] = before + text + after;
    return {
      lines: newLines,
      cursor: { line, col: col + text.length },
      selectionAnchor: null,
    };
  }

  const newLines = [...workingState.lines];
  newLines[line] = before + textLines[0];

  const middleLines = textLines.slice(1, -1);
  const lastTextLine = textLines[textLines.length - 1];

  newLines.splice(line + 1, 0, ...middleLines, lastTextLine + after);

  return {
    lines: newLines,
    cursor: { line: line + textLines.length - 1, col: lastTextLine.length },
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

export function swapLineUp(state: EditorState): EditorState {
  const { line, col } = state.cursor;

  if (line === 0) {
    return state;
  }

  const newLines = [...state.lines];
  [newLines[line - 1], newLines[line]] = [newLines[line], newLines[line - 1]];

  const newCol = Math.min(col, newLines[line - 1].length);

  return {
    lines: newLines,
    cursor: { line: line - 1, col: newCol },
    selectionAnchor: null,
  };
}

export function swapLineDown(state: EditorState): EditorState {
  const { line, col } = state.cursor;

  if (line >= state.lines.length - 1) {
    return state;
  }

  const newLines = [...state.lines];
  [newLines[line], newLines[line + 1]] = [newLines[line + 1], newLines[line]];

  const newCol = Math.min(col, newLines[line + 1].length);

  return {
    lines: newLines,
    cursor: { line: line + 1, col: newCol },
    selectionAnchor: null,
  };
}

export function moveCursorToLineStart(state: EditorState, isShift: boolean): EditorState {
  const newPos: CursorPosition = { line: state.cursor.line, col: 0 };

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }

  return {
    ...state,
    cursor: newPos,
    selectionAnchor: null,
  };
}

export function moveCursorToLineEnd(state: EditorState, isShift: boolean): EditorState {
  const { line } = state.cursor;
  const newPos: CursorPosition = { line, col: state.lines[line].length };

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }

  return {
    ...state,
    cursor: newPos,
    selectionAnchor: null,
  };
}

export function moveCursorToDocStart(state: EditorState, isShift: boolean): EditorState {
  const { col } = state.cursor;
  const newCol = Math.min(col, state.lines[0].length);
  const newPos: CursorPosition = { line: 0, col: newCol };

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }

  return {
    ...state,
    cursor: newPos,
    selectionAnchor: null,
  };
}

export function moveCursorToDocEnd(state: EditorState, isShift: boolean): EditorState {
  const { col } = state.cursor;
  const lastLine = state.lines.length - 1;
  const newCol = Math.min(col, state.lines[lastLine].length);
  const newPos: CursorPosition = { line: lastLine, col: newCol };

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }

  return {
    ...state,
    cursor: newPos,
    selectionAnchor: null,
  };
}

export function setCursor(state: EditorState, pos: CursorPosition): EditorState {
  const line = Math.max(0, Math.min(pos.line, state.lines.length - 1));
  const col = Math.max(0, Math.min(pos.col, state.lines[line].length));
  return {
    ...state,
    cursor: { line, col },
    selectionAnchor: null,
  };
}

export function setCursorWithAnchor(
  state: EditorState,
  cursorPos: CursorPosition,
  anchorPos: CursorPosition
): EditorState {
  const cursorLine = Math.max(0, Math.min(cursorPos.line, state.lines.length - 1));
  const cursorCol = Math.max(0, Math.min(cursorPos.col, state.lines[cursorLine].length));
  const anchorLine = Math.max(0, Math.min(anchorPos.line, state.lines.length - 1));
  const anchorCol = Math.max(0, Math.min(anchorPos.col, state.lines[anchorLine].length));
  return {
    ...state,
    cursor: { line: cursorLine, col: cursorCol },
    selectionAnchor: { line: anchorLine, col: anchorCol },
  };
}

export function selectAll(state: EditorState): EditorState {
  const lastLine = state.lines.length - 1;
  const lastCol = state.lines[lastLine].length;
  return {
    ...state,
    cursor: { line: lastLine, col: lastCol },
    selectionAnchor: { line: 0, col: 0 },
  };
}

const BULLET_REGEX = /^(\t+)- /;
const MAX_BULLET_INDENT = 5;

export function getBulletInfo(line: string): { indentLevel: number; prefixLength: number } | null {
  const match = line.match(BULLET_REGEX);
  if (match) {
    return {
      indentLevel: match[1].length,
      prefixLength: match[0].length,
    };
  }
  return null;
}

export function isBulletLine(line: string): boolean {
  return BULLET_REGEX.test(line);
}

export function insertCharacterWithBulletCheck(state: EditorState, char: string): EditorState {
  let workingState = state;
  if (hasSelection(state)) {
    workingState = deleteSelection(state);
  }

  const { line, col } = workingState.cursor;
  const currentLine = workingState.lines[line];

  if (char === " ") {
    const beforeCursor = currentLine.slice(0, col);
    const potentialBulletMatch = beforeCursor.match(/^(\t*)-$/);
    if (potentialBulletMatch) {
      const existingTabs = potentialBulletMatch[1].length;
      const indentLevel = Math.min(existingTabs + 1, MAX_BULLET_INDENT);
      const afterCursor = currentLine.slice(col);
      const newLineContent = "\t".repeat(indentLevel) + "- " + afterCursor;

      const newLines = [...workingState.lines];
      newLines[line] = newLineContent;

      return {
        lines: newLines,
        cursor: { line, col: indentLevel + 2 },
        selectionAnchor: null,
      };
    }
  }

  return insertCharacter(workingState, char);
}

export function insertNewlineWithBullet(state: EditorState): EditorState {
  let workingState = state;
  if (hasSelection(state)) {
    workingState = deleteSelection(state);
  }

  const { line, col } = workingState.cursor;
  const currentLine = workingState.lines[line];
  const bulletInfo = getBulletInfo(currentLine);

  if (!bulletInfo) {
    return insertNewline(workingState);
  }

  const contentAfterPrefix = currentLine.slice(bulletInfo.prefixLength);
  if (contentAfterPrefix.trim() === "" && col <= bulletInfo.prefixLength) {
    const newLines = [...workingState.lines];
    newLines[line] = "";
    return {
      lines: newLines,
      cursor: { line, col: 0 },
      selectionAnchor: null,
    };
  }

  const before = currentLine.slice(0, col);
  const after = currentLine.slice(col);
  const bulletPrefix = "\t".repeat(bulletInfo.indentLevel) + "- ";

  const newLines = [...workingState.lines];
  newLines[line] = before;
  newLines.splice(line + 1, 0, bulletPrefix + after);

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

  const newLines = [...state.lines];
  newLines[line] = "\t" + currentLine;

  return {
    lines: newLines,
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

  const newLines = [...state.lines];
  newLines[line] = currentLine.slice(1);

  return {
    lines: newLines,
    cursor: { line, col: Math.max(0, col - 1) },
    selectionAnchor: null,
  };
}

const HEADING_REGEX = /^(?:~S(\d+)~ )?(?:\^ )?(#{1,6}) /;

export function getHeadingLevel(line: string): number {
  const match = line.match(HEADING_REGEX);
  if (match) {
    return match[2].length;
  }
  return Infinity;
}

export function getScrollableLines(line: string): number | null {
  const match = line.match(HEADING_REGEX);
  if (match && match[1]) {
    return parseInt(match[1], 10);
  }
  return null;
}

export function isScrollableHeading(line: string): boolean {
  return /^~S\d+~ /.test(line);
}

export function removeScrollable(line: string): string {
  return line.replace(/^~S\d+~ /, "");
}

export function isHeadingLine(line: string): boolean {
  return HEADING_REGEX.test(line);
}

export function getTopLevelHeadingForLine(lines: string[], lineIndex: number): string | null {
  for (let i = lineIndex; i >= 0; i--) {
    if (getHeadingLevel(lines[i]) === 1) {
      const match = lines[i].match(/^(?:~S\d+~ )?(?:\^ )?# (.+)$/);
      return match ? match[1].trim() : null;
    }
  }
  return null;
}

export function isCollapsedHeading(line: string): boolean {
  return /^(?:~S\d+~ )?\^ #{1,6} /.test(line);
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
    const level = getHeadingLevel(lines[i]);
    if (level < smallestLevel) {
      smallestLevel = level;
    }
  }

  if (smallestLevel === Infinity) {
    return hidden;
  }

  for (let i = 0; i < lines.length; i++) {
    if (i >= rangeStart && i <= rangeEnd) continue;
    const level = getHeadingLevel(lines[i]);
    if (level > smallestLevel) {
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
    const headingLevel = getHeadingLevel(lines[headingLine]);
    if (headingLevel === Infinity) continue;

    for (let i = headingLine + 1; i < lines.length; i++) {
      const level = getHeadingLevel(lines[i]);
      if (level <= headingLevel) {
        break;
      }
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
    const level = getHeadingLevel(lines[i]);
    if (level <= headingLevel) {
      break;
    }
    end = i;
  }

  return { start: headingLine, end };
}

function findPreviousVisibleLine(
  fromLine: number,
  hiddenLines: Set<number>
): number {
  for (let i = fromLine - 1; i >= 0; i--) {
    if (!hiddenLines.has(i)) {
      return i;
    }
  }
  return -1;
}

function findNextVisibleLine(
  lineCount: number,
  fromLine: number,
  hiddenLines: Set<number>
): number {
  for (let i = fromLine + 1; i < lineCount; i++) {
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
  lines: string[],
  hiddenLines: Set<number>
): { start: number; end: number } {
  let { start, end } = range;

  for (let i = end + 1; i < lines.length; i++) {
    if (hiddenLines.has(i)) {
      end = i;
    } else {
      break;
    }
  }

  return { start, end };
}

export function swapHeadingSectionUp(
  state: EditorState,
  hiddenLines: Set<number>
): EditorState {
  const { line, col } = state.cursor;
  const lines = state.lines;

  const selectionRange = getSelectionLineRange(state);
  const hasSelection = selectionRange !== null;

  if (!hasSelection) {
    const cursorLevel = getHeadingLevel(lines[line]);
    if (cursorLevel === Infinity) {
      return swapLineUp(state);
    }
  }

  const baseRange = selectionRange ?? { start: line, end: line };
  const currentSection = hasSelection
    ? expandRangeToIncludeHidden(baseRange, lines, hiddenLines)
    : getHeadingSectionRange(lines, line);

  const prevVisible = findPreviousVisibleLine(currentSection.start, hiddenLines);
  if (prevVisible === -1) {
    return state;
  }

  const prevSection = getHeadingSectionRange(lines, prevVisible);

  const currentLines = lines.slice(currentSection.start, currentSection.end + 1);
  const prevLines = lines.slice(prevSection.start, prevSection.end + 1);

  const newLines = [...lines];

  newLines.splice(
    prevSection.start,
    currentSection.end - prevSection.start + 1,
    ...currentLines,
    ...prevLines
  );

  const lineOffset = prevSection.start - currentSection.start;
  const newCursorLine = line + lineOffset;
  const newCol = Math.min(col, newLines[newCursorLine].length);

  let newAnchor: CursorPosition | null = null;
  if (state.selectionAnchor) {
    const anchorLine = state.selectionAnchor.line + lineOffset;
    const anchorCol = Math.min(state.selectionAnchor.col, newLines[anchorLine].length);
    newAnchor = { line: anchorLine, col: anchorCol };
  }

  return {
    lines: newLines,
    cursor: { line: newCursorLine, col: newCol },
    selectionAnchor: newAnchor,
  };
}

export interface MarkdownLink {
  text: string;
  url: string;
  startCol: number;
  endCol: number;
}

const MARKDOWN_LINK_REGEX = /\[([^\]]*)\]\(([^)]*)\)/g;

export function parseMarkdownLinks(text: string): MarkdownLink[] {
  const links: MarkdownLink[] = [];
  MARKDOWN_LINK_REGEX.lastIndex = 0;
  let match;
  while ((match = MARKDOWN_LINK_REGEX.exec(text)) !== null) {
    links.push({
      text: match[1],
      url: match[2],
      startCol: match.index,
      endCol: match.index + match[0].length,
    });
  }
  return links;
}

export function toggleInlineFormat(state: EditorState, marker: string): EditorState {
  if (!hasSelection(state) || !state.selectionAnchor) {
    const { line, col } = state.cursor;
    const currentLine = state.lines[line];
    const newLines = [...state.lines];
    newLines[line] = currentLine.slice(0, col) + marker + marker + currentLine.slice(col);
    return {
      lines: newLines,
      cursor: { line, col: col + marker.length },
      selectionAnchor: null,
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

  const alreadyWrapped =
    beforeSel.endsWith(marker) && afterSel.startsWith(marker);

  const cursorIsAtStart = posEqual(state.cursor, start);

  const newLines = [...state.lines];
  if (alreadyWrapped) {
    newLines[line] =
      beforeSel.slice(0, beforeSel.length - marker.length) +
      selectedText +
      afterSel.slice(marker.length);
    const offset = marker.length;
    const newStart = { line, col: start.col - offset };
    const newEnd = { line, col: end.col - offset };
    return {
      lines: newLines,
      cursor: cursorIsAtStart ? newStart : newEnd,
      selectionAnchor: cursorIsAtStart ? newEnd : newStart,
    };
  }

  newLines[line] = beforeSel + marker + selectedText + marker + afterSel;
  const offset = marker.length;
  const newStart = { line, col: start.col + offset };
  const newEnd = { line, col: end.col + offset };
  return {
    lines: newLines,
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

export function tryFormatUrlBeforeSpace(state: EditorState): EditorState | null {
  const { line, col } = state.cursor;
  const currentLine = state.lines[line];

  if (col === 0 || currentLine[col - 1] !== " ") return null;

  const textBeforeSpace = currentLine.slice(0, col - 1);
  const lastBreakMatch = textBeforeSpace.match(/[\s](?=[^\s]*$)/);
  const wordStart = lastBreakMatch ? lastBreakMatch.index! + 1 : 0;
  const rawWord = textBeforeSpace.slice(wordStart);
  const word = stripTrailingPunctuation(rawWord);

  if (!word || !isUrlOrDomain(word)) return null;
  if (wordStart > 0 && currentLine[wordStart - 1] === "(") return null;

  const markdownLink = `[${word}](${word})`;
  const before = currentLine.slice(0, wordStart);
  const trailingPunct = rawWord.slice(word.length);
  const after = trailingPunct + currentLine.slice(col - 1);
  const newLines = [...state.lines];
  newLines[line] = before + markdownLink + after;

  return {
    ...state,
    lines: newLines,
    cursor: { line, col: before.length + markdownLink.length + trailingPunct.length + 1 },
  };
}

export function tryFormatUrlBeforeNewline(state: EditorState): EditorState | null {
  const { line } = state.cursor;
  if (line === 0) return null;

  const prevLine = state.lines[line - 1];
  const match = prevLine.match(/(\S+)$/);
  if (!match) return null;

  const rawWord = match[1];
  const wordStart = match.index!;
  const word = stripTrailingPunctuation(rawWord);

  if (!word || !isUrlOrDomain(word)) return null;
  if (wordStart > 0 && prevLine[wordStart - 1] === "(") return null;

  const markdownLink = `[${word}](${word})`;
  const trailingPunct = rawWord.slice(word.length);
  const newLines = [...state.lines];
  newLines[line - 1] = prevLine.slice(0, wordStart) + markdownLink + trailingPunct;

  return {
    ...state,
    lines: newLines,
  };
}

export function getVisualRow(col: number, lineWidth: number): number {
  return lineWidth > 0 ? Math.floor(col / lineWidth) : 0;
}

export function getVisualRowCount(lineLength: number, lineWidth: number): number {
  if (lineWidth <= 0) return 1;
  return Math.max(1, Math.ceil(lineLength / lineWidth));
}

export function moveCursorUpWrapped(
  state: EditorState,
  lineWidth: number,
  isShift: boolean
): EditorState {
  if (lineWidth <= 0) return moveCursorUp(state, isShift);

  const { line, col } = state.cursor;
  const visualRow = getVisualRow(col, lineWidth);
  const visualCol = col % lineWidth;

  let newPos: CursorPosition;

  if (visualRow > 0) {
    const newCol = Math.min((visualRow - 1) * lineWidth + visualCol, state.lines[line].length);
    newPos = { line, col: newCol };
  } else if (line > 0) {
    const prevLineLen = state.lines[line - 1].length;
    const prevVisualRows = getVisualRowCount(prevLineLen, lineWidth);
    const newCol = Math.min((prevVisualRows - 1) * lineWidth + visualCol, prevLineLen);
    newPos = { line: line - 1, col: newCol };
  } else {
    newPos = { line: 0, col: 0 };
  }

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }
  return { ...state, cursor: newPos, selectionAnchor: null };
}

export function moveCursorDownWrapped(
  state: EditorState,
  lineWidth: number,
  isShift: boolean
): EditorState {
  if (lineWidth <= 0) return moveCursorDown(state, isShift);

  const { line, col } = state.cursor;
  const lineLen = state.lines[line].length;
  const visualRow = getVisualRow(col, lineWidth);
  const visualCol = col % lineWidth;
  const totalVisualRows = getVisualRowCount(lineLen, lineWidth);

  let newPos: CursorPosition;

  if (visualRow < totalVisualRows - 1) {
    const newCol = Math.min((visualRow + 1) * lineWidth + visualCol, lineLen);
    newPos = { line, col: newCol };
  } else if (line < state.lines.length - 1) {
    const newCol = Math.min(visualCol, state.lines[line + 1].length);
    newPos = { line: line + 1, col: newCol };
  } else {
    newPos = { line, col: lineLen };
  }

  if (isShift) {
    return {
      ...state,
      cursor: newPos,
      selectionAnchor: state.selectionAnchor ?? state.cursor,
    };
  }
  return { ...state, cursor: newPos, selectionAnchor: null };
}

export function swapHeadingSectionDown(
  state: EditorState,
  hiddenLines: Set<number>
): EditorState {
  const { line, col } = state.cursor;
  const lines = state.lines;

  const selectionRange = getSelectionLineRange(state);
  const hasSelection = selectionRange !== null;

  if (!hasSelection) {
    const cursorLevel = getHeadingLevel(lines[line]);
    if (cursorLevel === Infinity) {
      return swapLineDown(state);
    }
  }

  const baseRange = selectionRange ?? { start: line, end: line };
  const currentSection = hasSelection
    ? expandRangeToIncludeHidden(baseRange, lines, hiddenLines)
    : getHeadingSectionRange(lines, line);

  const nextVisible = findNextVisibleLine(lines.length, currentSection.end, hiddenLines);
  if (nextVisible === -1) {
    return state;
  }

  const nextSection = getHeadingSectionRange(lines, nextVisible);

  const currentLines = lines.slice(currentSection.start, currentSection.end + 1);
  const nextLines = lines.slice(nextSection.start, nextSection.end + 1);

  const newLines = [...lines];

  newLines.splice(
    currentSection.start,
    nextSection.end - currentSection.start + 1,
    ...nextLines,
    ...currentLines
  );

  const lineOffset = nextSection.end - currentSection.end;
  const newCursorLine = line + lineOffset;
  const newCol = Math.min(col, newLines[newCursorLine].length);

  let newAnchor: CursorPosition | null = null;
  if (state.selectionAnchor) {
    const anchorLine = state.selectionAnchor.line + lineOffset;
    const anchorCol = Math.min(state.selectionAnchor.col, newLines[anchorLine].length);
    newAnchor = { line: anchorLine, col: anchorCol };
  }

  return {
    lines: newLines,
    cursor: { line: newCursorLine, col: newCol },
    selectionAnchor: newAnchor,
  };
}
