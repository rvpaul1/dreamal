import { useEffect, useCallback, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import type { Document } from "./documentModel";
import { parseFromMDX, isContentBlank } from "./documentModel";

export function useEntryNavigation(
  currentFilePath: string | null,
  journalDir: string | null,
  loadDocument: (doc: Document) => void,
  flushSave: () => void
) {
  const currentFilePathRef = useRef(currentFilePath);
  currentFilePathRef.current = currentFilePath;
  const hasCheckedInitialEntry = useRef(false);
  const navigatingRef = useRef(false);

  useEffect(() => {
    if (!journalDir || hasCheckedInitialEntry.current) return;
    hasCheckedInitialEntry.current = true;

    (async () => {
      try {
        const entries = await invoke<string[]>("list_entries");
        const latestEntry = entries[entries.length - 1];
        if (!latestEntry) return;

        const content = await invoke<string>("read_entry", { filepath: latestEntry });
        if (isContentBlank(content)) {
          loadDocument(parseFromMDX(content, latestEntry));
        }
      } catch (err) {
        console.error("Failed to check latest entry:", err);
      }
    })();
  }, [journalDir, loadDocument]);

  const navigate = useCallback(
    async (delta: number) => {
      if (navigatingRef.current) return;
      navigatingRef.current = true;
      try {
        const entries = await invoke<string[]>("list_entries");
        const currentPath = currentFilePathRef.current;
        const currentIndex = currentPath ? entries.indexOf(currentPath) : -1;
        const targetIndex = (currentIndex >= 0 ? currentIndex : entries.length) + delta;
        if (targetIndex < 0 || targetIndex >= entries.length) return;

        flushSave();
        const filepath = entries[targetIndex];
        const content = await invoke<string>("read_entry", { filepath });
        currentFilePathRef.current = filepath;
        loadDocument(parseFromMDX(content, filepath));
      } catch (err) {
        console.error("Failed to navigate:", err);
      } finally {
        navigatingRef.current = false;
      }
    },
    [loadDocument, flushSave]
  );

  const navigatePrev = useCallback(() => navigate(-1), [navigate]);
  const navigateNext = useCallback(() => navigate(1), [navigate]);

  return { navigatePrev, navigateNext };
}
