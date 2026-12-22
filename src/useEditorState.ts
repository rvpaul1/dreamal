import { useState, useCallback, useRef, useEffect, useMemo } from "react";
import {
  type EditorState,
  type CursorPosition,
  hasSelection as checkHasSelection,
  getSelectedText,
  moveCursorLeft,
  moveCursorRight,
  moveCursorUp,
  moveCursorDown,
  moveCursorToLineStart,
  moveCursorToLineEnd,
  moveCursorToDocStart,
  moveCursorToDocEnd,
  moveCursorTo,
  backspace,
  deleteForward,
  insertTab,
  insertText,
  createInitialState,
  swapHeadingSectionUp,
  swapHeadingSectionDown,
  getHiddenLines,
  getCollapsedHiddenLines,
  replaceLine,
  setCursorWithAnchor,
  selectAll,
  insertCharacterWithBulletCheck,
  insertNewlineWithBullet,
  indentBullet,
  outdentBullet,
  toggleInlineFormat,
  tryFormatUrlBeforeSpace,
  tryFormatUrlBeforeNewline,
} from "./editorActions";
import {
  getScrollableLines,
  isBulletLine,
  isCollapsedHeading,
  isHeadingLine,
  removeScrollable as removeScrollablePrefix,
  toggleCollapsed,
} from "./lineSyntax";
import { type Document, createDocument } from "./documentModel";
import { useUndoRedo } from "./useUndoRedo";

export { posEqual, posBefore, getSelectionBounds } from "./editorActions";
export type { CursorPosition, EditorState } from "./editorActions";
export type { Document, DocumentMetadata } from "./documentModel";

export type EditorUpdater = (state: EditorState) => EditorState;

function useFocusModeHiddenLines(editor: EditorState, isOptionHeld: boolean): Set<number> {
  const [hiddenLines, setHiddenLines] = useState<Set<number>>(new Set());
  const wasOptionHeldRef = useRef(false);

  useEffect(() => {
    const wasOptionHeld = wasOptionHeldRef.current;
    wasOptionHeldRef.current = isOptionHeld;

    if (!isOptionHeld) {
      if (wasOptionHeld) setHiddenLines(new Set());
      return;
    }
    if (wasOptionHeld) return;

    const { cursor, selectionAnchor, lines } = editor;
    const selectionRange = selectionAnchor
      ? {
          start: Math.min(cursor.line, selectionAnchor.line),
          end: Math.max(cursor.line, selectionAnchor.line),
        }
      : undefined;

    const rangeStart = selectionRange?.start ?? cursor.line;
    const rangeEnd = selectionRange?.end ?? cursor.line;
    const hasHeadingInRange = lines
      .slice(rangeStart, rangeEnd + 1)
      .some((line) => isHeadingLine(line));

    setHiddenLines(
      hasHeadingInRange ? getHiddenLines(editor, cursor.line, selectionRange) : new Set()
    );
  }, [isOptionHeld, editor]);

  return hiddenLines;
}

export function useEditorState() {
  const [document, setDocument] = useState<Document>(() =>
    createDocument(createInitialState())
  );
  const documentRef = useRef(document);
  const [isOptionHeld, setIsOptionHeld] = useState(false);
  const { pushState, undo, redo, clear: clearHistory } = useUndoRedo();
  const { lines } = document.editor;

  const focusModeHiddenLines = useFocusModeHiddenLines(document.editor, isOptionHeld);

  const collapsedHeadings = useMemo(() => {
    const collapsed = new Set<number>();
    lines.forEach((line, i) => {
      if (isCollapsedHeading(line)) collapsed.add(i);
    });
    return collapsed;
  }, [lines]);

  const scrollableHeadings = useMemo(() => {
    const map = new Map<number, number>();
    lines.forEach((line, i) => {
      const scrollLines = getScrollableLines(line);
      if (scrollLines != null) map.set(i, scrollLines);
    });
    return map;
  }, [lines]);

  const allHiddenLines = useMemo(() => {
    const merged = getCollapsedHiddenLines(lines, collapsedHeadings);
    for (const line of focusModeHiddenLines) merged.add(line);
    return merged;
  }, [lines, collapsedHeadings, focusModeHiddenLines]);

  const commit = useCallback((doc: Document) => {
    documentRef.current = doc;
    setDocument(doc);
  }, []);

  const applyEdit = useCallback(
    (updater: EditorUpdater) => {
      const doc = documentRef.current;
      const next = updater(doc.editor);
      if (next === doc.editor) return;
      pushState(doc.editor);
      commit({ ...doc, editor: next });
    },
    [commit, pushState]
  );

  const applyNavigation = useCallback(
    (updater: EditorUpdater) => {
      const doc = documentRef.current;
      const next = updater(doc.editor);
      if (next === doc.editor) return;
      commit({ ...doc, editor: next });
    },
    [commit]
  );

  const applyEditWithUrlCheck = useCallback(
    (edit: EditorUpdater, urlCheck: (state: EditorState) => EditorState | null) => {
      applyEdit(edit);
      const formatted = urlCheck(documentRef.current.editor);
      if (formatted) applyEdit(() => formatted);
    },
    [applyEdit]
  );

  const loadDocument = useCallback(
    (doc: Document) => {
      clearHistory();
      commit(doc);
    },
    [clearHistory, commit]
  );

  const updateMetadata = useCallback(
    (metadata: Document["metadata"]) => {
      const doc = documentRef.current;
      if (doc.metadata.id !== metadata.id) return;
      commit({ ...doc, metadata });
    },
    [commit]
  );

  const handleUndo = useCallback(() => {
    const doc = documentRef.current;
    const previous = undo(doc.editor);
    if (previous) commit({ ...doc, editor: previous });
  }, [undo, commit]);

  const handleRedo = useCallback(() => {
    const doc = documentRef.current;
    const next = redo(doc.editor);
    if (next) commit({ ...doc, editor: next });
  }, [redo, commit]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Alt") {
        setIsOptionHeld(true);
      }

      const isShift = e.shiftKey;

      if (e.altKey && !e.shiftKey && !e.metaKey) {
        if (e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault();
          const swap = e.key === "ArrowUp" ? swapHeadingSectionUp : swapHeadingSectionDown;
          applyEdit((s) => swap(s, focusModeHiddenLines));
        }
        return;
      }

      if (e.metaKey && !e.altKey && !e.ctrlKey) {
        const commands: Record<string, () => void> = {
          z: isShift ? handleRedo : handleUndo,
          x: () => applyEdit((s) => toggleInlineFormat(s, "~~")),
          a: () => applyNavigation(selectAll),
          b: () => applyEdit((s) => toggleInlineFormat(s, "**")),
          i: () => applyEdit((s) => toggleInlineFormat(s, "*")),
          u: () => applyEdit((s) => toggleInlineFormat(s, "__")),
          ArrowLeft: () => applyNavigation((s) => moveCursorToLineStart(s, isShift)),
          ArrowRight: () => applyNavigation((s) => moveCursorToLineEnd(s, isShift)),
          ArrowUp: () => applyNavigation((s) => moveCursorToDocStart(s, isShift)),
          ArrowDown: () => applyNavigation((s) => moveCursorToDocEnd(s, isShift)),
        };
        const command = commands[e.key];
        if (command && (e.key !== "x" || isShift)) {
          e.preventDefault();
          command();
        }
        return;
      }

      if (e.ctrlKey || e.altKey) {
        return;
      }

      switch (e.key) {
        case "ArrowLeft":
          e.preventDefault();
          applyNavigation((s) => moveCursorLeft(s, isShift));
          break;
        case "ArrowRight":
          e.preventDefault();
          applyNavigation((s) => moveCursorRight(s, isShift));
          break;
        case "ArrowUp":
          e.preventDefault();
          applyNavigation((s) => moveCursorUp(s, isShift));
          break;
        case "ArrowDown":
          e.preventDefault();
          applyNavigation((s) => moveCursorDown(s, isShift));
          break;
        case "Backspace":
          e.preventDefault();
          applyEdit(backspace);
          break;
        case "Delete":
          e.preventDefault();
          applyEdit(deleteForward);
          break;
        case "Tab":
          e.preventDefault();
          applyEdit((s) => {
            const onBullet = isBulletLine(s.lines[s.cursor.line]);
            if (isShift) return onBullet ? outdentBullet(s) : s;
            return onBullet ? indentBullet(s) : insertTab(s);
          });
          break;
        case " ":
          e.preventDefault();
          applyEditWithUrlCheck(
            (s) => insertCharacterWithBulletCheck(s, " "),
            tryFormatUrlBeforeSpace
          );
          break;
        case "Enter":
          e.preventDefault();
          applyEditWithUrlCheck(insertNewlineWithBullet, tryFormatUrlBeforeNewline);
          break;
        default:
          if (e.key.length === 1) {
            e.preventDefault();
            applyEdit((s) => insertCharacterWithBulletCheck(s, e.key));
          }
          break;
      }
    },
    [applyEdit, applyNavigation, applyEditWithUrlCheck, handleUndo, handleRedo, focusModeHiddenLines]
  );

  const handleKeyUp = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Alt") {
      setIsOptionHeld(false);
    }
  }, []);

  const handleBlur = useCallback(() => {
    setIsOptionHeld(false);
  }, []);

  const handleCursorNavTo = useCallback(
    (pos: CursorPosition, isShift: boolean) => {
      applyNavigation((s) => moveCursorTo(s, pos, isShift));
    },
    [applyNavigation]
  );

  const handleClickAt = useCallback(
    (pos: CursorPosition) => handleCursorNavTo(pos, false),
    [handleCursorNavTo]
  );

  const handleDragTo = useCallback(
    (pos: CursorPosition, anchor: CursorPosition) => {
      applyNavigation((s) => setCursorWithAnchor(s, pos, anchor));
    },
    [applyNavigation]
  );

  const handlePaste = useCallback(
    (text: string) => applyEdit((s) => insertText(s, text)),
    [applyEdit]
  );

  const handleCopy = useCallback(
    (): string => getSelectedText(documentRef.current.editor),
    []
  );

  const toggleHeadingCollapse = useCallback(
    (lineIndex: number) => {
      applyEdit((s) => replaceLine(s, lineIndex, toggleCollapsed(s.lines[lineIndex] ?? "")));
    },
    [applyEdit]
  );

  const removeScrollable = useCallback(
    (lineIndex: number) => {
      applyEdit((s) => replaceLine(s, lineIndex, removeScrollablePrefix(s.lines[lineIndex] ?? "")));
    },
    [applyEdit]
  );

  return {
    document,
    lines,
    cursor: document.editor.cursor,
    selectionAnchor: document.editor.selectionAnchor,
    hasSelection: checkHasSelection(document.editor),
    focusModeHiddenLines,
    collapsedHeadings,
    scrollableHeadings,
    allHiddenLines,
    toggleHeadingCollapse,
    removeScrollable,
    handleKeyDown,
    handleKeyUp,
    handleBlur,
    handleClickAt,
    handleDragTo,
    handleCursorNavTo,
    handlePaste,
    handleCopy,
    applyEdit,
    applyNavigation,
    loadDocument,
    updateMetadata,
  };
}
