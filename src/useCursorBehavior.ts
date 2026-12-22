import { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { getAtomicRanges } from "./jsxBlocks";
import type { CursorPosition, EditorUpdater } from "./useEditorState";
import { getHiddenPrefixLength } from "./lineSyntax";
import { displayColToRawCol } from "./useMouseSelection";
import { getDisplayOffset, getLineHeight, getLineTextRoot } from "./domPosition";

type ApproachDirection = "right" | "down" | "other";

interface UseCursorBehaviorProps {
  lines: string[];
  cursor: CursorPosition;
  lineRefs: React.RefObject<Map<number, HTMLDivElement>>;
  focusModeHiddenLines: Set<number>;
  applyNavigation: (updater: EditorUpdater) => void;
  handleCursorNavTo: (pos: CursorPosition, isShift: boolean) => void;
}

interface CursorGeometry {
  lineEl: HTMLDivElement;
  cursorRect: DOMRect;
  lineRect: DOMRect;
  cursorMidY: number;
  lineHeight: number;
}

const CURSOR_BLINK_MS = 530;

export function useCursorBehavior({
  lines,
  cursor,
  lineRefs,
  focusModeHiddenLines,
  applyNavigation,
  handleCursorNavTo,
}: UseCursorBehaviorProps) {
  const [cursorVisible, setCursorVisible] = useState(true);
  const [cursorAffinity, setCursorAffinity] = useState<"forward" | "backward">("forward");
  const pendingBackwardAffinityRef = useRef(false);
  const approachDirectionRef = useRef<ApproachDirection>("other");
  const pendingRowOffsetRef = useRef<number | null>(null);
  const prevCursorRef = useRef(cursor);
  const lastInputWasClickRef = useRef(false);
  const linesRef = useRef(lines);
  linesRef.current = lines;

  const getCursorGeometry = useCallback(
    (line: number): CursorGeometry | null => {
      const lineEl = lineRefs.current?.get(line);
      const cursorEl = lineEl?.querySelector(".cursor");
      if (!lineEl || !cursorEl) return null;
      const cursorRect = cursorEl.getBoundingClientRect();
      return {
        lineEl,
        cursorRect,
        lineRect: lineEl.getBoundingClientRect(),
        cursorMidY: (cursorRect.top + cursorRect.bottom) / 2,
        lineHeight: getLineHeight(lineEl),
      };
    },
    [lineRefs]
  );

  const rawColAtPoint = useCallback(
    (lineEl: HTMLDivElement, line: number, x: number, y: number, isCursorLine = true): number | null => {
      const textRoot = getLineTextRoot(lineEl);
      const textRect = textRoot.getBoundingClientRect();
      const lineText = linesRef.current[line] ?? "";
      const prefixLen = getHiddenPrefixLength(lineText, isCursorLine);
      const clampedX = textRect.width > 0 ? Math.min(Math.max(x, textRect.left + 1), textRect.right - 1) : x;
      const range = lineEl.ownerDocument.caretRangeFromPoint(clampedX, y);
      if (!range || !lineEl.contains(range.startContainer)) return null;
      if (!textRoot.contains(range.startContainer)) {
        return clampedX <= textRect.left + 1 ? prefixLen : lineText.length;
      }
      const displayCol = getDisplayOffset(textRoot, range.startContainer, range.startOffset);
      return displayColToRawCol(lineText.slice(prefixLen), displayCol, isCursorLine) + prefixLen;
    },
    []
  );

  useEffect(() => {
    const interval = setInterval(() => setCursorVisible((v) => !v), CURSOR_BLINK_MS);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    setCursorVisible(true);
  }, [cursor, lines]);

  useLayoutEffect(() => {
    if (pendingBackwardAffinityRef.current) {
      pendingBackwardAffinityRef.current = false;
      setCursorAffinity("backward");
      return;
    }

    const rowOffset = pendingRowOffsetRef.current;
    if (rowOffset !== null) {
      pendingRowOffsetRef.current = null;
      const geometry = getCursorGeometry(cursor.line);
      if (geometry && Math.abs(geometry.cursorMidY - geometry.lineRect.top - rowOffset) > geometry.lineHeight / 2) {
        setCursorAffinity((a) => (a === "forward" ? "backward" : "forward"));
      }
      return;
    }

    const dir = approachDirectionRef.current;
    if (dir === "right" || dir === "down") {
      const geometry = getCursorGeometry(cursor.line);
      if (geometry && geometry.cursorMidY - geometry.lineHeight >= geometry.lineRect.top) {
        setCursorAffinity("backward");
        return;
      }
    }

    setCursorAffinity("forward");
  }, [cursor.line, cursor.col, getCursorGeometry]);

  useEffect(() => {
    lineRefs.current?.get(cursor.line)?.scrollIntoView({ block: "nearest" });
  }, [cursor.line, lineRefs]);

  const prevFocusHiddenRef = useRef<Set<number>>(new Set());
  useEffect(() => {
    const wasCollapsed = prevFocusHiddenRef.current.size > 0;
    if (wasCollapsed && focusModeHiddenLines.size === 0) {
      lineRefs.current?.get(cursor.line)?.scrollIntoView({ block: "center" });
    }
    prevFocusHiddenRef.current = focusModeHiddenLines;
  }, [focusModeHiddenLines, cursor.line, lineRefs]);

  useEffect(() => {
    const { line, col } = cursor;
    const prev = prevCursorRef.current;
    prevCursorRef.current = { line, col };

    const lineText = linesRef.current[line] ?? "";
    const block = getAtomicRanges(lineText).find((r) => col > r.startCol && col < r.endCol);
    if (!block) return;

    const movingRight = line > prev.line || (line === prev.line && col > prev.col);
    const newCol = !lastInputWasClickRef.current && movingRight ? block.endCol : block.startCol;

    applyNavigation((s) => ({ ...s, cursor: { line, col: newCol } }));
  }, [cursor.line, cursor.col, applyNavigation]);

  const navigateWrappedLine = useCallback(
    (direction: "up" | "down"): { pos: CursorPosition; rowOffset: number } | null => {
      const geometry = getCursorGeometry(cursor.line);
      if (!geometry) return null;
      const { lineEl, cursorRect, lineRect, cursorMidY, lineHeight } = geometry;

      const cursorX = (cursorRect.left + cursorRect.right) / 2;
      const targetY = direction === "up" ? cursorMidY - lineHeight : cursorMidY + lineHeight;
      if (targetY >= lineRect.top && targetY <= lineRect.bottom) {
        const col = rawColAtPoint(lineEl, cursor.line, cursorX, targetY);
        return col === null ? null : { pos: { line: cursor.line, col }, rowOffset: targetY - lineRect.top };
      }

      const targetLine = direction === "up" ? cursor.line - 1 : cursor.line + 1;
      const targetEl = lineRefs.current?.get(targetLine);
      if (!targetEl) return null;
      const targetRect = targetEl.getBoundingClientRect();
      if (targetRect.height === 0) return null;
      const targetLineHeight = getLineHeight(targetEl);
      const y =
        direction === "up"
          ? Math.max(targetRect.top, targetRect.bottom - targetLineHeight / 2)
          : Math.min(targetRect.bottom, targetRect.top + targetLineHeight / 2);
      const col = rawColAtPoint(targetEl, targetLine, cursorX, y, false);
      return col === null ? null : { pos: { line: targetLine, col }, rowOffset: y - targetRect.top };
    },
    [cursor.line, lineRefs, getCursorGeometry, rawColAtPoint]
  );

  const navigateWrappedLineEdge = useCallback(
    (edge: "start" | "end"): CursorPosition | null => {
      const geometry = getCursorGeometry(cursor.line);
      if (!geometry) return null;
      const { lineEl, lineRect, cursorMidY, lineHeight } = geometry;

      const isFirstVisualRow = cursorMidY - lineHeight < lineRect.top;
      const isLastVisualRow = cursorMidY + lineHeight > lineRect.bottom;
      if (edge === "start" && isFirstVisualRow) return null;
      if (edge === "end" && isLastVisualRow) return null;

      const x = edge === "start" ? getLineTextRoot(lineEl).getBoundingClientRect().left : lineRect.right;
      let col = rawColAtPoint(lineEl, cursor.line, x, cursorMidY);
      if (col === null) return null;

      if (edge === "end") {
        const lineText = linesRef.current[cursor.line] ?? "";
        if (col > 0 && lineText[col - 1] === " ") {
          col -= 1;
        } else {
          pendingBackwardAffinityRef.current = true;
        }
      }

      return { line: cursor.line, col };
    },
    [cursor.line, getCursorGeometry, rawColAtPoint]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent): boolean => {
      const plain = !e.metaKey && !e.altKey && !e.ctrlKey;

      if ((e.key === "ArrowUp" || e.key === "ArrowDown") && !e.metaKey && !e.altKey) {
        const direction = e.key === "ArrowUp" ? "up" : "down";
        const target = navigateWrappedLine(direction);
        if (target) {
          e.preventDefault();
          approachDirectionRef.current = "other";
          const moved = target.pos.line !== cursor.line || target.pos.col !== cursor.col;
          pendingRowOffsetRef.current = moved ? target.rowOffset : null;
          handleCursorNavTo(target.pos, e.shiftKey);
          return true;
        }
      }

      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && e.metaKey && !e.altKey && !e.ctrlKey) {
        const newPos = navigateWrappedLineEdge(e.key === "ArrowLeft" ? "start" : "end");
        if (newPos) {
          e.preventDefault();
          handleCursorNavTo(newPos, e.shiftKey);
          return true;
        }
      }

      approachDirectionRef.current =
        plain && e.key === "ArrowRight" ? "right" : plain && e.key === "ArrowDown" ? "down" : "other";
      return false;
    },
    [cursor.line, cursor.col, navigateWrappedLine, navigateWrappedLineEdge, handleCursorNavTo]
  );

  const markClickInput = useCallback(() => {
    lastInputWasClickRef.current = true;
  }, []);

  const markKeyInput = useCallback(() => {
    lastInputWasClickRef.current = false;
  }, []);

  return {
    cursorVisible,
    cursorAffinity,
    handleKeyDown,
    markClickInput,
    markKeyInput,
  };
}
