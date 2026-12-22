import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { createDocument, type Document } from "./documentModel";

const invoke = vi.fn();

vi.mock("@tauri-apps/api/core", () => ({ invoke: (...args: unknown[]) => invoke(...args) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: () => Promise.resolve(() => {}) }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

const { usePersistence } = await import("./usePersistence");

function doc(lines: string[], base?: Document): Document {
  const editor = { lines, cursor: { line: 0, col: 0 }, selectionAnchor: null };
  return base ? { ...base, editor } : createDocument(editor);
}

function writes() {
  return invoke.mock.calls.filter(([cmd]) => cmd === "write_entry");
}

describe("usePersistence", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    invoke.mockReset();
    invoke.mockImplementation(async (cmd: string) => {
      if (cmd === "ensure_journal_dir") return "/journal";
      if (cmd === "get_home_dir") return "/home";
      return undefined;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  async function setup(initial: Document) {
    const onMetadataUpdate = vi.fn();
    const hook = renderHook(({ d }) => usePersistence(d, onMetadataUpdate), {
      initialProps: { d: initial },
    });
    await act(async () => {
      await vi.runAllTimersAsync();
    });
    return { ...hook, onMetadataUpdate };
  }

  it("does not save when a different document is loaded", async () => {
    const { rerender } = await setup(doc([""]));

    rerender({ d: doc(["loaded entry"]) });
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(writes()).toHaveLength(0);
  });

  it("saves edits to the current document and stores its filepath", async () => {
    const initial = doc([""]);
    const { rerender, onMetadataUpdate } = await setup(initial);

    rerender({ d: doc(["typed"], initial) });
    await act(async () => {
      await vi.runAllTimersAsync();
    });

    expect(writes()).toHaveLength(1);
    const [, { filepath }] = writes()[0];
    expect(filepath).toMatch(/^\/journal\/\d{4}\/\d{2}\/.+\.md$/);
    expect(onMetadataUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ id: initial.metadata.id, filepath })
    );
  });
});
