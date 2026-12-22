import { useEffect, useRef, useCallback, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type { Document } from "./documentModel";
import { serializeToMDX, getFilePath, updateModified } from "./documentModel";

const DEBOUNCE_MS = 3000;

interface SaveState {
  status: "idle" | "saving" | "saved" | "error";
  error?: string;
}

export function usePersistence(
  document: Document,
  onMetadataUpdate: (metadata: Document["metadata"]) => void
) {
  const [journalDir, setJournalDir] = useState<string | null>(null);
  const [homeDir, setHomeDir] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>({ status: "idle" });
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDocRef = useRef<Document | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    invoke<string>("get_home_dir")
      .then((dir) => { if (isMountedRef.current) setHomeDir(dir); })
      .catch(() => {});

    invoke<string>("ensure_journal_dir")
      .then((dir) => {
        if (isMountedRef.current) {
          setJournalDir(dir);
        }
      })
      .catch((err) => {
        console.error("Failed to initialize journal directory:", err);
        if (isMountedRef.current) {
          setSaveState({ status: "error", error: String(err) });
        }
      });
  }, []);

  const saveToFile = useCallback(
    async (doc: Document) => {
      if (!journalDir) {
        return;
      }

      const modified = updateModified(doc);
      const filepath = modified.metadata.filepath ?? getFilePath(journalDir, modified.metadata.created);
      const updatedDoc = { ...modified, metadata: { ...modified.metadata, filepath } };
      onMetadataUpdate(updatedDoc.metadata);

      setSaveState({ status: "saving" });

      try {
        await invoke("write_entry", { filepath, content: serializeToMDX(updatedDoc) });

        if (isMountedRef.current) {
          setSaveState({ status: "saved" });
        }
      } catch (err) {
        console.error("Failed to save entry:", err);
        if (isMountedRef.current) {
          setSaveState({ status: "error", error: String(err) });
        }
      }
    },
    [journalDir, onMetadataUpdate]
  );

  const scheduleSave = useCallback(
    (doc: Document) => {
      pendingDocRef.current = doc;

      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }

      saveTimeoutRef.current = setTimeout(() => {
        if (pendingDocRef.current) {
          saveToFile(pendingDocRef.current);
          pendingDocRef.current = null;
        }
      }, DEBOUNCE_MS);
    },
    [saveToFile]
  );

  const flushSave = useCallback(() => {
    if (saveTimeoutRef.current) {
      clearTimeout(saveTimeoutRef.current);
      saveTimeoutRef.current = null;
    }

    if (pendingDocRef.current) {
      saveToFile(pendingDocRef.current);
      pendingDocRef.current = null;
    }
  }, [saveToFile]);

  const changeJournalDir = useCallback(async () => {
    const selected = await open({
      directory: true,
      defaultPath: journalDir ?? undefined,
      title: "Choose Journal Folder",
    });
    if (!selected) return;

    flushSave();

    await invoke("set_setting", { key: "journalDir", value: selected });
    const newDir = await invoke<string>("ensure_journal_dir");
    if (isMountedRef.current) {
      setJournalDir(newDir);
    }
  }, [journalDir, flushSave]);

  useEffect(() => {
    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const unlisten = listen("tauri://close-requested", () => {
      flushSave();
    });

    return () => {
      unlisten.then((fn) => fn());
    };
  }, [flushSave]);

  const lastSeenRef = useRef({ id: document.metadata.id, lines: document.editor.lines });
  useEffect(() => {
    const lastSeen = lastSeenRef.current;
    const { id } = document.metadata;
    const { lines } = document.editor;
    lastSeenRef.current = { id, lines };

    if (lastSeen.id === id && lastSeen.lines !== lines && journalDir) {
      scheduleSave(document);
    }
  }, [document, journalDir, scheduleSave]);

  return {
    saveState,
    flushSave,
    journalDir,
    homeDir,
    changeJournalDir,
  };
}
