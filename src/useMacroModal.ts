import { useState, useCallback } from "react";
import type { EditorState } from "./editorActions";
import { replaceBeforeCursor, replaceLine } from "./editorActions";
import type { EditorUpdater } from "./useEditorState";
import type { Macro, MacroContext } from "./macros";
import { getTopLevelHeadingForLine, isHeadingLine, setScrollable } from "./lineSyntax";

interface UseMacroModalProps {
  lines: string[];
  cursorLine: number;
  applyEdit: (updater: EditorUpdater) => void;
}

interface ClaudeModalState {
  macro: Macro;
  instructions: string;
  headingKey: string | null;
}

export function applyScrollableMacro(
  state: EditorState,
  inputLength: number,
  visibleLines: number
): EditorState {
  const withoutInput = replaceBeforeCursor(state, inputLength, "");
  const { line, col } = withoutInput.cursor;
  const lineText = withoutInput.lines[line];
  if (!isHeadingLine(lineText)) return state;

  const newLineText = setScrollable(lineText, visibleLines);
  return {
    ...replaceLine(withoutInput, line, newLineText),
    cursor: { line, col: Math.min(col + newLineText.length - lineText.length, newLineText.length) },
    selectionAnchor: null,
  };
}

export function useMacroModal({ lines, cursorLine, applyEdit }: UseMacroModalProps) {
  const [claudeModal, setClaudeModal] = useState<ClaudeModalState | null>(null);

  const handleSelectMacro = useCallback(
    (macro: Macro, inputLength: number, context: MacroContext) => {
      if (macro.scrollableLines != null) {
        const visibleLines = macro.scrollableLines;
        applyEdit((s) => applyScrollableMacro(s, inputLength, visibleLines));
        return;
      }

      if (macro.trigger === "/claude") {
        const lineText = context.lineRawText;
        const instructions = lineText.slice(0, lineText.length - inputLength).trim();
        applyEdit((s) => replaceBeforeCursor(s, inputLength, macro.trigger));
        setClaudeModal({
          macro,
          instructions,
          headingKey: getTopLevelHeadingForLine(lines, cursorLine),
        });
        return;
      }

      if (macro.expand) {
        const expanded = macro.expand();
        applyEdit((s) => replaceBeforeCursor(s, inputLength, expanded));
      }
    },
    [applyEdit, lines, cursorLine]
  );

  const handleClaudeConfirm = useCallback(
    (sessionId: string) => {
      if (!claudeModal?.macro.expand) return;
      const expanded = claudeModal.macro.expand({ sessionId });
      const triggerLength = claudeModal.macro.trigger.length;
      applyEdit((s) => replaceBeforeCursor(s, triggerLength, expanded));
      setClaudeModal(null);
    },
    [claudeModal, applyEdit]
  );

  const handleClaudeCancel = useCallback(() => {
    setClaudeModal(null);
  }, []);

  return {
    claudeModal,
    handleSelectMacro,
    handleClaudeConfirm,
    handleClaudeCancel,
  };
}
