import { useState, useEffect, useCallback } from "react";
import { getAtomicRanges, serializeJSXBlock, type ParsedComponent } from "./jsxBlocks";
import { replaceRange } from "./editorActions";
import type { CursorPosition, EditorUpdater } from "./useEditorState";

export interface SelectedBlockRange {
  line: number;
  startCol: number;
  endCol: number;
}

interface UseBlockManipulationProps {
  lines: string[];
  cursor: CursorPosition;
  hasSelection: boolean;
  applyEdit: (updater: EditorUpdater) => void;
}

export function useBlockManipulation({
  lines,
  cursor,
  hasSelection,
  applyEdit,
}: UseBlockManipulationProps) {
  const [selectedBlockRange, setSelectedBlockRange] = useState<SelectedBlockRange | null>(null);

  useEffect(() => {
    setSelectedBlockRange(null);
  }, [cursor]);

  const handleBlockSelect = useCallback((lineIndex: number, startCol: number, endCol: number) => {
    setSelectedBlockRange({ line: lineIndex, startCol, endCol });
  }, []);

  const handleBlockStateChange = useCallback(
    (lineIndex: number, startCol: number, endCol: number, newComponent: ParsedComponent) => {
      applyEdit((s) => {
        const edited = replaceRange(s, lineIndex, startCol, endCol, serializeJSXBlock(newComponent));
        return { ...edited, cursor: s.cursor, selectionAnchor: s.selectionAnchor };
      });
    },
    [applyEdit]
  );

  const handleBlockDelete = useCallback(
    (lineIndex: number, startCol: number, endCol: number) => {
      setSelectedBlockRange(null);
      applyEdit((s) => replaceRange(s, lineIndex, startCol, endCol, ""));
    },
    [applyEdit]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent): boolean => {
      if (selectedBlockRange) {
        if (e.key === "Backspace" || e.key === "Delete") {
          e.preventDefault();
          handleBlockDelete(selectedBlockRange.line, selectedBlockRange.startCol, selectedBlockRange.endCol);
          return true;
        }
        if (e.key === "Escape" || e.key.startsWith("Arrow")) {
          setSelectedBlockRange(null);
        }
      }

      if (hasSelection || (e.key !== "Backspace" && e.key !== "Delete")) {
        return false;
      }

      const ranges = getAtomicRanges(lines[cursor.line] ?? "");
      const adjacent =
        e.key === "Backspace"
          ? ranges.find((r) => r.endCol === cursor.col)
          : ranges.find((r) => r.startCol === cursor.col);
      if (!adjacent) return false;

      e.preventDefault();
      handleBlockDelete(cursor.line, adjacent.startCol, adjacent.endCol);
      return true;
    },
    [selectedBlockRange, hasSelection, lines, cursor, handleBlockDelete]
  );

  return {
    selectedBlockRange,
    handleBlockSelect,
    handleBlockStateChange,
    handleKeyDown,
  };
}
