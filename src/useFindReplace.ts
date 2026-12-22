import { useState, useCallback } from "react";
import type { FindReplaceMatch } from "./FindReplace";
import { replaceRange, setCursorWithAnchor, type EditorState } from "./editorActions";
import type { EditorUpdater } from "./useEditorState";

interface UseFindReplaceProps {
  applyEdit: (updater: EditorUpdater) => void;
  applyNavigation: (updater: EditorUpdater) => void;
  editorRef: React.RefObject<HTMLDivElement | null>;
  getSelectedText: () => string;
}

export function replaceAllInLine(line: string, searchText: string, replacement: string): string {
  if (!searchText) return line;
  const lowerLine = line.toLowerCase();
  const lowerSearch = searchText.toLowerCase();
  let result = "";
  let searchStart = 0;
  let idx: number;
  while ((idx = lowerLine.indexOf(lowerSearch, searchStart)) !== -1) {
    result += line.slice(searchStart, idx) + replacement;
    searchStart = idx + searchText.length;
  }
  return result + line.slice(searchStart);
}

export function replaceAllInState(
  state: EditorState,
  searchText: string,
  replacement: string
): EditorState {
  const newLines = state.lines.map((line) => replaceAllInLine(line, searchText, replacement));
  if (newLines.every((line, i) => line === state.lines[i])) return state;
  const cursorLine = Math.min(state.cursor.line, newLines.length - 1);
  return {
    lines: newLines,
    cursor: {
      line: cursorLine,
      col: Math.min(state.cursor.col, newLines[cursorLine].length),
    },
    selectionAnchor: null,
  };
}

export function useFindReplace({
  applyEdit,
  applyNavigation,
  editorRef,
  getSelectedText,
}: UseFindReplaceProps) {
  const [findReplaceOpen, setFindReplaceOpen] = useState(false);
  const [findReplaceShowReplace, setFindReplaceShowReplace] = useState(false);
  const [initialSearchText, setInitialSearchText] = useState("");

  const handleFindReplaceClose = useCallback(() => {
    setFindReplaceOpen(false);
    editorRef.current?.focus();
  }, [editorRef]);

  const handleFindReplaceNavigate = useCallback(
    (line: number, startCol: number, endCol: number) => {
      applyNavigation((s) => setCursorWithAnchor(s, { line, col: endCol }, { line, col: startCol }));
    },
    [applyNavigation]
  );

  const handleFindReplaceReplace = useCallback(
    (match: FindReplaceMatch, replacement: string) => {
      applyEdit((s) => replaceRange(s, match.line, match.startCol, match.endCol, replacement));
    },
    [applyEdit]
  );

  const handleFindReplaceAll = useCallback(
    (searchText: string, replacement: string) => {
      applyEdit((s) => replaceAllInState(s, searchText, replacement));
    },
    [applyEdit]
  );

  const handleToggleFindReplaceReplace = useCallback(() => {
    setFindReplaceShowReplace((prev) => !prev);
  }, []);

  const open = useCallback(
    (showReplace: boolean) => {
      const selected = getSelectedText();
      if (selected && !selected.includes("\n")) {
        setInitialSearchText(selected);
      }
      setFindReplaceOpen(true);
      setFindReplaceShowReplace(showReplace);
    },
    [getSelectedText]
  );

  const openFind = useCallback(() => open(false), [open]);
  const openReplace = useCallback(() => open(true), [open]);

  return {
    findReplaceOpen,
    findReplaceShowReplace,
    initialSearchText,
    handleFindReplaceClose,
    handleFindReplaceNavigate,
    handleFindReplaceReplace,
    handleFindReplaceAll,
    handleToggleFindReplaceReplace,
    openFind,
    openReplace,
  };
}
