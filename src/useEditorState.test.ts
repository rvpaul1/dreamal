import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useEditorState } from "./useEditorState";
import { insertText, moveCursorTo, replaceRange } from "./editorActions";
import { createDocument } from "./documentModel";
import { replaceAllInState } from "./useFindReplace";

function keyEvent(key: string, mods: Partial<Record<"metaKey" | "shiftKey" | "altKey" | "ctrlKey", boolean>> = {}) {
  return {
    key,
    metaKey: false,
    shiftKey: false,
    altKey: false,
    ctrlKey: false,
    ...mods,
    preventDefault: () => {},
  } as unknown as React.KeyboardEvent;
}

function undo(result: { current: ReturnType<typeof useEditorState> }) {
  act(() => result.current.handleKeyDown(keyEvent("z", { metaKey: true })));
}

describe("useEditorState history", () => {
  it("keeps undo history across cursor navigation", () => {
    const { result } = renderHook(() => useEditorState());

    act(() => result.current.applyEdit((s) => insertText(s, "hello")));
    act(() => result.current.applyNavigation((s) => moveCursorTo(s, { line: 0, col: 2 }, false)));
    undo(result);

    expect(result.current.lines).toEqual([""]);
  });

  it("makes replace-all undoable", () => {
    const { result } = renderHook(() => useEditorState());

    act(() => result.current.applyEdit((s) => insertText(s, "cat cat")));
    act(() => result.current.applyEdit((s) => replaceAllInState(s, "cat", "dog")));
    expect(result.current.lines).toEqual(["dog dog"]);

    undo(result);
    expect(result.current.lines).toEqual(["cat cat"]);
  });

  it("makes block edits undoable", () => {
    const { result } = renderHook(() => useEditorState());

    act(() => result.current.applyEdit((s) => insertText(s, "a{{{JSX:<Timer />}}}b")));
    act(() => result.current.applyEdit((s) => replaceRange(s, 0, 1, 20, "")));
    expect(result.current.lines).toEqual(["ab"]);

    undo(result);
    expect(result.current.lines).toEqual(["a{{{JSX:<Timer />}}}b"]);
  });

  it("applies consecutive edits made before a re-render", () => {
    const { result } = renderHook(() => useEditorState());

    act(() => {
      result.current.applyEdit((s) => insertText(s, "a"));
      result.current.applyEdit((s) => insertText(s, "b"));
    });

    expect(result.current.lines).toEqual(["ab"]);
  });

  it("clears history when a new document is loaded", () => {
    const { result } = renderHook(() => useEditorState());

    act(() => result.current.applyEdit((s) => insertText(s, "old")));
    const loaded = createDocument({
      lines: ["loaded"],
      cursor: { line: 0, col: 0 },
      selectionAnchor: null,
    });
    act(() => result.current.loadDocument(loaded));
    undo(result);

    expect(result.current.lines).toEqual(["loaded"]);
  });

  it("ignores metadata updates for a different document", () => {
    const { result } = renderHook(() => useEditorState());
    const original = result.current.document.metadata;

    act(() =>
      result.current.updateMetadata({ ...original, id: "other", filepath: "/x.md" })
    );
    expect(result.current.document.metadata.filepath).toBeUndefined();

    act(() => result.current.updateMetadata({ ...original, filepath: "/y.md" }));
    expect(result.current.document.metadata.filepath).toBe("/y.md");
  });
});
