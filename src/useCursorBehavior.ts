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
    (lineEl: HTMLDivElement, line: number, x: number, y: number): number | null => {
      const range = lineEl.ownerDocument.caretRangeFromPoint(x, y);
      if (!range || !lineEl.contains(range.startContainer)) return null;
      const displayCol = getDisplayOffset(getLineTextRoot(lineEl), range.startContainer, range.startOffset);
      const lineText = linesRef.current[line] ?? "";
      const prefixLen = getHiddenPrefixLength(lineText, true);
      return displayColToRawCol(lineText.slice(prefixLen), displayCol, true) + prefixLen;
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
    (direction: "up" | "down"): CursorPosition | null => {
      const geometry = getCursorGeometry(cursor.line);
      if (!geometry) return null;
      const { lineEl, cursorRect, lineRect, cursorMidY, lineHeight } = geometry;

      const targetY = direction === "up" ? cursorMidY - lineHeight : cursorMidY + lineHeight;
      if (targetY < lineRect.top || targetY > lineRect.bottom) return null;

      const col = rawColAtPoint(lineEl, cursor.line, cursorRect.left, targetY);
      return col === null ? null : { line: cursor.line, col };
    },
    [cursor.line, getCursorGeometry, rawColAtPoint]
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
        const newPos = navigateWrappedLine(direction);
        if (newPos) {
          e.preventDefault();
          approachDirectionRef.current = direction === "down" ? "down" : "other";
          handleCursorNavTo(newPos, e.shiftKey);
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
    [navigateWrappedLine, navigateWrappedLineEdge, handleCursorNavTo]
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
