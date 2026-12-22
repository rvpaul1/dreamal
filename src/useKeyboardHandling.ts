import { useCallback } from "react";

type KeyHandler = (e: React.KeyboardEvent) => boolean;

interface UseKeyboardHandlingProps {
  onKeyInput: () => void;
  shortcuts: {
    openFind: () => void;
    openReplace: () => void;
    navigatePrev: () => void;
    navigateNext: () => void;
    newEntry: () => void;
  };
  handlers: KeyHandler[];
  handleEditorKeyDown: (e: React.KeyboardEvent) => void;
  handlePaste: (text: string) => void;
  handleCopy: () => string;
}

export function useKeyboardHandling({
  onKeyInput,
  shortcuts,
  handlers,
  handleEditorKeyDown,
  handlePaste,
  handleCopy,
}: UseKeyboardHandlingProps) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      onKeyInput();

      if (e.metaKey) {
        const shortcut = e.shiftKey
          ? { "[": shortcuts.navigatePrev, "]": shortcuts.navigateNext }[e.key]
          : { f: shortcuts.openFind, r: shortcuts.openReplace, n: shortcuts.newEntry }[e.key];
        if (shortcut) {
          e.preventDefault();
          shortcut();
          return;
        }
      }

      for (const handler of handlers) {
        if (handler(e)) return;
      }

      handleEditorKeyDown(e);
    },
    [onKeyInput, shortcuts, handlers, handleEditorKeyDown]
  );

  const handlePasteEvent = useCallback(
    (e: React.ClipboardEvent) => {
      e.preventDefault();
      const text = e.clipboardData.getData("text/plain");
      if (text) {
        handlePaste(text);
      }
    },
    [handlePaste]
  );

  const handleCopyEvent = useCallback(
    (e: React.ClipboardEvent) => {
      const text = handleCopy();
      if (text) {
        e.preventDefault();
        e.clipboardData.setData("text/plain", text);
      }
    },
    [handleCopy]
  );

  return {
    handleKeyDown,
    handlePasteEvent,
    handleCopyEvent,
  };
}
