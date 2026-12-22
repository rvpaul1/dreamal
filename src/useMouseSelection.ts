import { useRef, useCallback } from "react";
import type { CursorPosition } from "./useEditorState";
import { parseLineSegments, splitTextWithFormats, type LineSegment } from "./jsxBlocks";
import { getHiddenPrefixLength } from "./lineSyntax";
import { getDisplayOffset, getLineTextRoot } from "./domPosition";

export function isWordChar(char: string): boolean {
  return /[a-zA-Z0-9]/.test(char);
}

export function getWordBoundsAt(line: string, col: number): { start: number; end: number } | null {
  if (col < 0 || col > line.length) return null;

  const charAtCol = line[col];
  const charBeforeCol = col > 0 ? line[col - 1] : undefined;

  const touchingWord = (charAtCol && isWordChar(charAtCol)) || (charBeforeCol && isWordChar(charBeforeCol));
  if (!touchingWord) return null;

  let start = col;
  let end = col;

  if (charAtCol && isWordChar(charAtCol)) {
    while (start > 0 && isWordChar(line[start - 1])) start--;
    while (end < line.length && isWordChar(line[end])) end++;
  } else {
    while (start > 0 && isWordChar(line[start - 1])) start--;
    end = col;
    while (end > start && !isWordChar(line[end - 1])) end--;
    end = start;
    while (end < line.length && isWordChar(line[end])) end++;
  }

  return { start, end };
}

export function displayColToRawCol(lineText: string, displayCol: number, isCursorLine: boolean): number {
  const segments = parseLineSegments(lineText);
  return displayColToRawColInSegments(segments, lineText.length, displayCol, isCursorLine);
}

function getFormatInnerSegments(seg: Extract<LineSegment, { type: "format" }>): LineSegment[] {
  const markerLen = seg.format.markerLength;
  return splitTextWithFormats({
    type: "text",
    content: seg.format.content,
    startCol: seg.startCol + markerLen,
    endCol: seg.endCol - markerLen,
  });
}

function getSegmentDisplayLen(seg: LineSegment, isCursorLine: boolean): number {
  if (seg.type === "link") return seg.link.text.length;
  if (seg.type === "jsx") return 0;
  if (seg.type === "format") {
    const contentLen = getFormatInnerSegments(seg).reduce(
      (sum, s) => sum + getSegmentDisplayLen(s, isCursorLine),
      0
    );
    return isCursorLine ? contentLen + 2 * seg.format.markerLength : contentLen;
  }
  return seg.content.length;
}

function displayColToRawColInSegments(
  segments: LineSegment[],
  lineLen: number,
  displayCol: number,
  isCursorLine: boolean
): number {
  let displayOffset = 0;

  for (const seg of segments) {
    const displayLen = getSegmentDisplayLen(seg, isCursorLine);
    if (seg.type !== "jsx" && displayCol <= displayOffset + displayLen) {
      const offsetInSeg = displayCol - displayOffset;
      if (seg.type === "link") {
        return offsetInSeg <= 0 ? seg.startCol : seg.endCol;
      }
      if (seg.type === "format" && !isCursorLine) {
        return displayColToRawColInSegments(
          getFormatInnerSegments(seg),
          seg.endCol - seg.format.markerLength,
          offsetInSeg,
          isCursorLine
        );
      }
      return seg.startCol + offsetInSeg;
    }
    displayOffset += displayLen;
  }

  return lineLen;
}

interface UseMouseSelectionOptions {
  lines: string[];
  lineRefs: React.RefObject<Map<number, HTMLDivElement>>;
  currentCursorLine: number;
  onClickAt: (pos: CursorPosition) => void;
  onDragTo: (pos: CursorPosition, anchor: CursorPosition) => void;
}

export function useMouseSelection({
  lines,
  lineRefs,
  currentCursorLine,
  onClickAt,
  onDragTo,
}: UseMouseSelectionOptions) {
  const dragAnchorRef = useRef<CursorPosition | null>(null);

  const getPositionFromPoint = useCallback(
    (clientX: number, clientY: number): CursorPosition | null => {
      const refs = lineRefs.current;
      if (!refs) return null;

      let targetLine = -1;

      const hitEl = document.elementFromPoint(clientX, clientY);
      if (hitEl) {
        for (const [lineIndex, el] of refs.entries()) {
          if (el === hitEl || el.contains(hitEl)) {
            targetLine = lineIndex;
            break;
          }
        }
      }

      if (targetLine === -1) {
        for (const [lineIndex, el] of refs.entries()) {
          const rect = el.getBoundingClientRect();
          if (clientY >= rect.top && clientY <= rect.bottom) {
            targetLine = lineIndex;
            break;
          }
        }
      }

      if (targetLine === -1) {
        let closestLine = 0;
        let closestDist = Infinity;
        for (const [lineIndex, el] of refs.entries()) {
          const rect = el.getBoundingClientRect();
          const dist = Math.min(
            Math.abs(clientY - rect.top),
            Math.abs(clientY - rect.bottom)
          );
          if (dist < closestDist) {
            closestDist = dist;
            closestLine = lineIndex;
          }
        }
        targetLine = closestLine;
      }

      const lineEl = refs.get(targetLine);
      if (!lineEl) {
        return { line: targetLine, col: 0 };
      }

      const lineText = lines[targetLine] ?? "";
      const isCursorLine = targetLine === currentCursorLine;
      const prefixLen = getHiddenPrefixLength(lineText, isCursorLine);

      const lineTextEl = lineEl.querySelector(".line-text");
      const ownerDoc = lineEl.ownerDocument;
      const range = ownerDoc.caretRangeFromPoint(clientX, clientY);

      if (!range || !lineEl.contains(range.startContainer)) {
        const rect = lineEl.getBoundingClientRect();
        if (clientX <= rect.left) {
          return { line: targetLine, col: 0 };
        }
        return { line: targetLine, col: lineText.length };
      }

      const rangeRect = range.getBoundingClientRect();
      if (clientX > rangeRect.right + 4) {
        return { line: targetLine, col: lineText.length };
      }

      if (lineTextEl && !lineTextEl.contains(range.startContainer)) {
        const lineTextRect = lineTextEl.getBoundingClientRect();
        if (clientX < lineTextRect.left) {
          return { line: targetLine, col: prefixLen };
        }
        return { line: targetLine, col: lineText.length };
      }

      const displayCol = getDisplayOffset(
        getLineTextRoot(lineEl),
        range.startContainer,
        range.startOffset
      );
      const col = displayColToRawCol(lineText.slice(prefixLen), displayCol, isCursorLine);

      return { line: targetLine, col: col + prefixLen };
    },
    [lines, lineRefs, currentCursorLine]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return;
      const pos = getPositionFromPoint(e.clientX, e.clientY);
      if (!pos) return;

      if (e.detail === 2) {
        const line = lines[pos.line];
        const bounds = getWordBoundsAt(line, pos.col);
        if (bounds) {
          const anchor = { line: pos.line, col: bounds.start };
          const cursor = { line: pos.line, col: bounds.end };
          dragAnchorRef.current = anchor;
          onDragTo(cursor, anchor);
          return;
        }
      }

      dragAnchorRef.current = pos;
      onClickAt(pos);
    },
    [getPositionFromPoint, onClickAt, onDragTo, lines]
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!dragAnchorRef.current || e.buttons !== 1) return;
      const pos = getPositionFromPoint(e.clientX, e.clientY);
      if (pos) {
        onDragTo(pos, dragAnchorRef.current);
      }
    },
    [getPositionFromPoint, onDragTo]
  );

  const handleMouseUp = useCallback(() => {
    dragAnchorRef.current = null;
  }, []);

  return {
    handleMouseDown,
    handleMouseMove,
    handleMouseUp,
  };
}
