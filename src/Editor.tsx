import { useEffect, useRef, useCallback, useMemo } from "react";
import { useEditorState } from "./useEditorState";
import { usePersistence } from "./usePersistence";
import { useEntryNavigation } from "./useEntryNavigation";
import { useMacroAutocomplete } from "./useMacroAutocomplete";
import { useMarkdown } from "./useMarkdown";
import { useMouseSelection } from "./useMouseSelection";
import { useCursorBehavior } from "./useCursorBehavior";
import { useBlockManipulation } from "./useBlockManipulation";
import { useKeyboardHandling } from "./useKeyboardHandling";
import { useFindReplace } from "./useFindReplace";
import { useMacroModal } from "./useMacroModal";
import { MacroAutocomplete } from "./MacroAutocomplete";
import { ClaudeDelegateModal } from "./components/ClaudeDelegateModal";
import { FindReplace } from "./FindReplace";
import { RenderedLine } from "./RenderedLine";
import { LineGutter } from "./LineGutter";
import { createInitialState, getHeadingSectionRange } from "./editorActions";
import { createDocument } from "./documentModel";

const BODY_LINE_HEIGHT_PX = 27;

function Editor() {
  const editorRef = useRef<HTMLDivElement>(null);
  const lineRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const {
    document,
    lines,
    cursor,
    selectionAnchor,
    hasSelection,
    focusModeHiddenLines,
    collapsedHeadings,
    scrollableHeadings,
    allHiddenLines,
    toggleHeadingCollapse,
    removeScrollable,
    handleKeyDown: handleEditorKeyDown,
    handleKeyUp: handleEditorKeyUp,
    handleBlur: handleEditorBlur,
    handleClickAt,
    handleDragTo,
    handleCursorNavTo,
    handlePaste,
    handleCopy,
    applyEdit,
    applyNavigation,
    loadDocument,
    updateMetadata,
  } = useEditorState();

  const { saveState, flushSave, journalDir, homeDir, changeJournalDir } = usePersistence(document, updateMetadata);
  const journalDirDisplay = journalDir && homeDir && journalDir.startsWith(homeDir)
    ? "~" + journalDir.slice(homeDir.length)
    : journalDir;

  const {
    cursorVisible,
    cursorAffinity,
    handleKeyDown: handleCursorKeyDown,
    markClickInput,
    markKeyInput,
  } = useCursorBehavior({
    lines,
    cursor,
    lineRefs,
    focusModeHiddenLines,
    applyNavigation,
    handleCursorNavTo,
  });

  const {
    selectedBlockRange,
    handleBlockSelect,
    handleBlockStateChange,
    handleKeyDown: handleBlockKeyDown,
  } = useBlockManipulation({ lines, cursor, hasSelection, applyEdit });

  const { navigatePrev, navigateNext } = useEntryNavigation(
    document.metadata.filepath ?? null,
    journalDir,
    loadDocument,
    flushSave
  );

  const {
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
  } = useFindReplace({ applyEdit, applyNavigation, editorRef, getSelectedText: handleCopy });

  const {
    claudeModal,
    handleSelectMacro,
    handleClaudeConfirm,
    handleClaudeCancel,
  } = useMacroModal({ lines, cursorLine: cursor.line, applyEdit });

  const {
    isOpen: showAutocomplete,
    matchingMacros,
    selectedIndex: autocompleteIndex,
    handleKeyDown: handleMacroKeyDown,
    position: autocompletePosition,
  } = useMacroAutocomplete({
    lines,
    cursorLine: cursor.line,
    cursorCol: cursor.col,
    onSelectMacro: handleSelectMacro,
    lineRefs,
    editorRef,
  });

  const { getLineClass, getHeadingInfo, getBulletInfo } = useMarkdown(lines);

  const {
    handleMouseDown: baseHandleMouseDown,
    handleMouseMove,
    handleMouseUp,
  } = useMouseSelection({
    lines,
    lineRefs,
    currentCursorLine: cursor.line,
    onClickAt: handleClickAt,
    onDragTo: handleDragTo,
  });

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      markClickInput();
      baseHandleMouseDown(e);
    },
    [baseHandleMouseDown, markClickInput]
  );

  const newEntry = useCallback(() => {
    flushSave();
    loadDocument(createDocument(createInitialState()));
  }, [flushSave, loadDocument]);

  const shortcuts = useMemo(
    () => ({ openFind, openReplace, navigatePrev, navigateNext, newEntry }),
    [openFind, openReplace, navigatePrev, navigateNext, newEntry]
  );

  const keyHandlers = useMemo(
    () => [handleBlockKeyDown, handleMacroKeyDown, handleCursorKeyDown],
    [handleBlockKeyDown, handleMacroKeyDown, handleCursorKeyDown]
  );

  const { handleKeyDown, handlePasteEvent, handleCopyEvent } = useKeyboardHandling({
    onKeyInput: markKeyInput,
    shortcuts,
    handlers: keyHandlers,
    handleEditorKeyDown,
    handlePaste,
    handleCopy,
  });

  const handleBlur = useCallback(() => {
    handleEditorBlur();
    flushSave();
  }, [handleEditorBlur, flushSave]);

  useEffect(() => {
    editorRef.current?.focus();
  }, []);

  const { scrollableSections, scrollableSectionLines } = useMemo(() => {
    const sections = new Map<number, { endLine: number; scrollLines: number }>();
    const sectionLines = new Set<number>();
    for (const [headingLine, scrollLines] of scrollableHeadings) {
      const range = getHeadingSectionRange(lines, headingLine);
      if (range.end > headingLine) {
        let contentEnd = range.end;
        while (contentEnd > headingLine && lines[contentEnd].trim() === "") {
          contentEnd--;
        }
        sections.set(headingLine, { endLine: contentEnd, scrollLines });
        for (let i = headingLine + 1; i <= contentEnd; i++) {
          sectionLines.add(i);
        }
      }
    }
    return { scrollableSections: sections, scrollableSectionLines: sectionLines };
  }, [lines, scrollableHeadings]);

  const renderLineEntry = (lineText: string, lineIndex: number) => {
    if (allHiddenLines.has(lineIndex)) {
      return null;
    }
    if (scrollableSectionLines.has(lineIndex)) {
      return null;
    }

    const sectionInfo = scrollableSections.get(lineIndex);
    if (sectionInfo) {
      if (collapsedHeadings.has(lineIndex)) {
        return renderLine(lineText, lineIndex);
      }
      const maxHeight = sectionInfo.scrollLines * BODY_LINE_HEIGHT_PX;
      return (
        <div key={lineIndex}>
          {renderLine(lineText, lineIndex)}
          <div
            className="scrollable-section"
            style={{ maxHeight }}
          >
            {lines.slice(lineIndex + 1, sectionInfo.endLine + 1).map((contentText, i) => {
              const contentLineIndex = lineIndex + 1 + i;
              if (allHiddenLines.has(contentLineIndex)) return null;
              return renderLine(contentText, contentLineIndex);
            })}
          </div>
        </div>
      );
    }

    return renderLine(lineText, lineIndex);
  };

  const renderLine = (lineText: string, lineIndex: number) => {
    const headingInfo = getHeadingInfo(lineIndex);
    const isScrollableHead = scrollableSections.has(lineIndex);
    return (
      <div
        key={lineIndex}
        className={`${getLineClass(lineIndex)}${isScrollableHead ? " scrollable-heading" : ""}`}
        ref={(el) => {
          if (el) {
            lineRefs.current.set(lineIndex, el);
          } else {
            lineRefs.current.delete(lineIndex);
          }
        }}
      >
        <LineGutter
          headingInfo={headingInfo}
          isCollapsed={collapsedHeadings.has(lineIndex)}
          onToggleCollapse={() => toggleHeadingCollapse(lineIndex)}
        />
        <div className="line-content">
          <RenderedLine
            lineText={lineText}
            lineIndex={lineIndex}
            cursor={cursor}
            selectionAnchor={selectionAnchor}
            hasSelection={hasSelection}
            cursorVisible={cursorVisible}
            cursorAffinity={cursorAffinity}
            headingInfo={headingInfo}
            bulletInfo={getBulletInfo(lineIndex)}
            onBlockSelect={(startCol, endCol) =>
              handleBlockSelect(lineIndex, startCol, endCol)
            }
            selectedBlockRange={
              selectedBlockRange?.line === lineIndex
                ? selectedBlockRange
                : null
            }
            onBlockStateChange={(startCol, endCol, newComponent) =>
              handleBlockStateChange(lineIndex, startCol, endCol, newComponent)
            }
          />
        </div>
        {isScrollableHead && (
          <span
            className={`scrollable-undo-pill${cursor.line === lineIndex ? " active" : ""}`}
            onMouseDown={(e) => {
              e.stopPropagation();
              e.preventDefault();
              removeScrollable(lineIndex);
            }}
          >
            ...
          </span>
        )}
      </div>
    );
  };

  return (
    <div
      ref={editorRef}
      className="editor"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onKeyUp={handleEditorKeyUp}
      onPaste={handlePasteEvent}
      onCopy={handleCopyEvent}
      onBlur={handleBlur}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {saveState.status === "error" && (
        <div className="save-error">Save failed: {saveState.error}</div>
      )}
      <div className="editor-content">
        {lines.map(renderLineEntry)}
      </div>
      {showAutocomplete && (
        <MacroAutocomplete
          macros={matchingMacros}
          selectedIndex={autocompleteIndex}
          position={autocompletePosition}
        />
      )}
      {claudeModal && (
        <ClaudeDelegateModal
          instructions={claudeModal.instructions}
          entryId={document.metadata.id}
          headingKey={claudeModal.headingKey}
          onConfirm={handleClaudeConfirm}
          onCancel={handleClaudeCancel}
        />
      )}
      {findReplaceOpen && (
        <FindReplace
          lines={lines}
          showReplace={findReplaceShowReplace}
          initialSearchText={initialSearchText}
          onClose={handleFindReplaceClose}
          onNavigateToMatch={handleFindReplaceNavigate}
          onReplace={handleFindReplaceReplace}
          onReplaceAll={handleFindReplaceAll}
          onToggleReplace={handleToggleFindReplaceReplace}
        />
      )}
      <div
        className="journal-dir-indicator"
        onMouseDown={(e) => { e.stopPropagation(); e.preventDefault(); }}
        onClick={changeJournalDir}
        title={journalDir ?? ""}
      >
        {journalDirDisplay ?? ""}
      </div>
    </div>
  );
}

export default Editor;
