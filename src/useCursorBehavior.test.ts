import { describe, it, expect, vi, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useCursorBehavior } from "./useCursorBehavior";
import type { CursorPosition } from "./useEditorState";

const LINE_HEIGHT = 20;
const TEXT_LEFT = 30;
const TEXT_RIGHT = 400;
const CHAR_WIDTH = 10;

function rect(top: number, bottom: number, left = 0, right = TEXT_RIGHT): DOMRect {
  return { top, bottom, left, right, width: right - left, height: bottom - top, x: left, y: top } as DOMRect;
}

interface FakeLine {
  el: HTMLDivElement;
  textNode: Text;
  top: number;
  rowStarts: number[];
}

function makeLine(text: string, top: number, rowStarts: number[], cursorX?: number): FakeLine {
  const el = document.createElement("div");
  el.style.lineHeight = `${LINE_HEIGHT}px`;
  const textRoot = document.createElement("span");
  textRoot.className = "line-text";
  const textNode = document.createTextNode(text);
  textRoot.appendChild(textNode);
  el.appendChild(textRoot);
  const bottom = top + rowStarts.length * LINE_HEIGHT;
  if (cursorX !== undefined) {
    const cursor = document.createElement("span");
    cursor.className = "cursor";
    cursor.getBoundingClientRect = () => rect(top, top + LINE_HEIGHT, cursorX - 1, cursorX + 1);
    el.appendChild(cursor);
  }
  el.getBoundingClientRect = () => rect(top, bottom);
  textRoot.getBoundingClientRect = () => rect(top, bottom, TEXT_LEFT, TEXT_RIGHT);
  el.scrollIntoView = () => {};
  document.body.appendChild(el);
  return { el, textNode, top, rowStarts };
}

function installCaretRangeFromPoint(fakeLines: FakeLine[]) {
  (document as { caretRangeFromPoint?: unknown }).caretRangeFromPoint = (x: number, y: number) => {
    const line = fakeLines.find((l) => y >= l.top && y < l.top + l.rowStarts.length * LINE_HEIGHT);
    if (!line) return null;
    if (x < TEXT_LEFT) return { startContainer: line.el, startOffset: 0 } as unknown as Range;
    const row = Math.floor((y - line.top) / LINE_HEIGHT);
    const rowStart = line.rowStarts[row];
    const rowEnd = line.rowStarts[row + 1] ?? line.textNode.length;
    const offset = Math.min(rowStart + Math.round((x - TEXT_LEFT) / CHAR_WIDTH), rowEnd);
    return { startContainer: line.textNode, startOffset: offset } as unknown as Range;
  };
}

function keyEvent(key: string) {
  return { key, metaKey: false, shiftKey: false, altKey: false, ctrlKey: false, preventDefault: () => {} } as unknown as React.KeyboardEvent;
}

function renderCursorBehavior(lines: string[], cursor: CursorPosition, fakeLines: FakeLine[]) {
  const lineRefs = { current: new Map(fakeLines.map((l, i) => [i, l.el])) };
  const handleCursorNavTo = vi.fn<(pos: CursorPosition, isShift: boolean) => void>();
  const focusModeHiddenLines = new Set<number>();
  const applyNavigation = () => {};
  const { result, rerender } = renderHook(
    ({ cursor }: { cursor: CursorPosition }) =>
      useCursorBehavior({ lines, cursor, lineRefs, focusModeHiddenLines, applyNavigation, handleCursorNavTo }),
    { initialProps: { cursor } }
  );
  return { result, rerender, handleCursorNavTo };
}

function placeCursor(line: FakeLine, getRect: () => DOMRect) {
  let cursorEl = line.el.querySelector<HTMLElement>(".cursor");
  if (!cursorEl) {
    cursorEl = document.createElement("span");
    cursorEl.className = "cursor";
    line.el.appendChild(cursorEl);
  }
  cursorEl.getBoundingClientRect = getRect;
}

afterEach(() => {
  document.body.innerHTML = "";
  delete (document as { caretRangeFromPoint?: unknown }).caretRangeFromPoint;
});

describe("useCursorBehavior up/down across lines", () => {
  it("moving up from a blank line lands at the start of the last visual row of a wrapped line", () => {
    const wrapped = "first row text second row";
    const above = makeLine(wrapped, 0, [0, 15]);
    const blank = makeLine("", 2 * LINE_HEIGHT, [0], TEXT_LEFT);
    installCaretRangeFromPoint([above, blank]);

    const { result, handleCursorNavTo } = renderCursorBehavior([wrapped, ""], { line: 1, col: 0 }, [above, blank]);

    expect(result.current.handleKeyDown(keyEvent("ArrowUp"))).toBe(true);
    expect(handleCursorNavTo).toHaveBeenCalledWith({ line: 0, col: 15 }, false);
  });

  it("moving up keeps the horizontal position on the last visual row", () => {
    const wrapped = "first row text second row";
    const below = "abcdefgh";
    const above = makeLine(wrapped, 0, [0, 15]);
    const current = makeLine(below, 2 * LINE_HEIGHT, [0], TEXT_LEFT + 3 * CHAR_WIDTH);
    installCaretRangeFromPoint([above, current]);

    const { result, handleCursorNavTo } = renderCursorBehavior([wrapped, below], { line: 1, col: 3 }, [above, current]);

    expect(result.current.handleKeyDown(keyEvent("ArrowUp"))).toBe(true);
    expect(handleCursorNavTo).toHaveBeenCalledWith({ line: 0, col: 18 }, false);
  });

  it("moving down from the last row of a wrapped line lands on the first row of the next line", () => {
    const wrapped = "first row text second row";
    const next = "another wrapped line here";
    const top = makeLine(wrapped, 0, [0, 15], TEXT_LEFT + 5 * CHAR_WIDTH);
    top.el.querySelector(".cursor")!.getBoundingClientRect = () =>
      rect(LINE_HEIGHT, 2 * LINE_HEIGHT, TEXT_LEFT + 5 * CHAR_WIDTH - 1, TEXT_LEFT + 5 * CHAR_WIDTH + 1);
    const below = makeLine(next, 2 * LINE_HEIGHT, [0, 16]);
    installCaretRangeFromPoint([top, below]);

    const { result, handleCursorNavTo } = renderCursorBehavior([wrapped, next], { line: 0, col: 20 }, [top, below]);

    expect(result.current.handleKeyDown(keyEvent("ArrowDown"))).toBe(true);
    expect(handleCursorNavTo).toHaveBeenCalledWith({ line: 1, col: 5 }, false);
  });

  it("moving down from the start of the first row shows the cursor at the start of the wrapped row", () => {
    const wrapped = "first row text second row";
    const line = makeLine(wrapped, 0, [0, 15], TEXT_LEFT);
    installCaretRangeFromPoint([line]);

    const { result, rerender, handleCursorNavTo } = renderCursorBehavior([wrapped], { line: 0, col: 0 }, [line]);

    act(() => {
      result.current.handleKeyDown(keyEvent("ArrowDown"));
    });
    expect(handleCursorNavTo).toHaveBeenCalledWith({ line: 0, col: 15 }, false);

    placeCursor(line, () =>
      result.current.cursorAffinity === "forward"
        ? rect(LINE_HEIGHT, 2 * LINE_HEIGHT, TEXT_LEFT - 1, TEXT_LEFT + 1)
        : rect(0, LINE_HEIGHT, TEXT_LEFT + 15 * CHAR_WIDTH - 1, TEXT_LEFT + 15 * CHAR_WIDTH + 1)
    );
    rerender({ cursor: { line: 0, col: 15 } });

    expect(result.current.cursorAffinity).toBe("forward");
  });

  it("moving down onto the end of a wrapped row shows the cursor at the end of that row", () => {
    const longLine = "a line that is long enough";
    const wrapped = "first row text second row";
    const top = makeLine(longLine, 0, [0], TEXT_LEFT + 20 * CHAR_WIDTH);
    const below = makeLine(wrapped, LINE_HEIGHT, [0, 15]);
    installCaretRangeFromPoint([top, below]);

    const { result, rerender, handleCursorNavTo } = renderCursorBehavior([longLine, wrapped], { line: 0, col: 20 }, [top, below]);

    act(() => {
      result.current.handleKeyDown(keyEvent("ArrowDown"));
    });
    expect(handleCursorNavTo).toHaveBeenCalledWith({ line: 1, col: 15 }, false);

    top.el.querySelector(".cursor")!.remove();
    placeCursor(below, () =>
      result.current.cursorAffinity === "forward"
        ? rect(2 * LINE_HEIGHT, 3 * LINE_HEIGHT, TEXT_LEFT - 1, TEXT_LEFT + 1)
        : rect(LINE_HEIGHT, 2 * LINE_HEIGHT, TEXT_LEFT + 15 * CHAR_WIDTH - 1, TEXT_LEFT + 15 * CHAR_WIDTH + 1)
    );
    rerender({ cursor: { line: 1, col: 15 } });

    expect(result.current.cursorAffinity).toBe("backward");
  });
});
