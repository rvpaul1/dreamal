import { describe, it, expect } from "vitest";
import {
  isContentBlank,
  parseFromMDX,
  serializeToMDX,
  createDocument,
  updateModified,
  getFilePath,
} from "./documentModel";
import { createInitialState } from "./editorActions";

describe("isContentBlank", () => {
  it("returns true for empty content", () => {
    expect(isContentBlank("")).toBe(true);
  });

  it("returns true for whitespace only content", () => {
    expect(isContentBlank("   ")).toBe(true);
    expect(isContentBlank("\n\n")).toBe(true);
    expect(isContentBlank("  \n  \n  ")).toBe(true);
  });

  it("returns true for frontmatter with empty body", () => {
    const content = `---
id: test-id
created: 2024-01-01T00:00:00.000Z
modified: 2024-01-01T00:00:00.000Z
---

`;
    expect(isContentBlank(content)).toBe(true);
  });

  it("returns true for frontmatter with whitespace-only body", () => {
    const content = `---
id: test-id
created: 2024-01-01T00:00:00.000Z
modified: 2024-01-01T00:00:00.000Z
---



`;
    expect(isContentBlank(content)).toBe(true);
  });

  it("returns false for frontmatter with content", () => {
    const content = `---
id: test-id
created: 2024-01-01T00:00:00.000Z
modified: 2024-01-01T00:00:00.000Z
---

Hello world`;
    expect(isContentBlank(content)).toBe(false);
  });

  it("returns false for content without frontmatter", () => {
    expect(isContentBlank("Hello world")).toBe(false);
  });

  it("returns false for content with only a single character", () => {
    const content = `---
id: test-id
created: 2024-01-01T00:00:00.000Z
modified: 2024-01-01T00:00:00.000Z
---

a`;
    expect(isContentBlank(content)).toBe(false);
  });
});

describe("parseFromMDX and serializeToMDX roundtrip", () => {
  it("preserves blank document", () => {
    const doc = createDocument(createInitialState());
    const serialized = serializeToMDX(doc);
    const parsed = parseFromMDX(serialized, "/test/path.md");

    expect(parsed.editor.lines).toEqual([""]);
  });

  it("preserves document with content", () => {
    const doc = createDocument({
      lines: ["Hello", "World"],
      cursor: { line: 0, col: 0 },
      selectionAnchor: null,
    });
    const serialized = serializeToMDX(doc);
    const parsed = parseFromMDX(serialized, "/test/path.md");

    expect(parsed.editor.lines).toEqual(["Hello", "World"]);
  });

  it("blank content check matches parsed lines after roundtrip", () => {
    const blankDoc = createDocument(createInitialState());
    const blankSerialized = serializeToMDX(blankDoc);

    expect(isContentBlank(blankSerialized)).toBe(true);
    expect(parseFromMDX(blankSerialized, "/test.md").editor.lines).toEqual([""]);

    const contentDoc = createDocument({
      lines: ["Some content"],
      cursor: { line: 0, col: 0 },
      selectionAnchor: null,
    });
    const contentSerialized = serializeToMDX(contentDoc);

    expect(isContentBlank(contentSerialized)).toBe(false);
    expect(parseFromMDX(contentSerialized, "/test.md").editor.lines).toEqual(["Some content"]);
  });
});

describe("parseFromMDX filepath", () => {
  it("stores the filepath in metadata when parsed from frontmatter", () => {
    const content = `---
id: test-id
created: 2024-01-15T02:30:45.000Z
modified: 2024-01-15T02:30:45.000Z
---

Hello`;
    const filepath = "/journal/2024/01/2024-01-15-103045.md";
    const doc = parseFromMDX(content, filepath);
    expect(doc.metadata.filepath).toBe(filepath);
  });

  it("stores the filepath in metadata when parsed without frontmatter", () => {
    const filepath = "/journal/2024/01/2024-01-15-103045.md";
    const doc = parseFromMDX("Hello", filepath);
    expect(doc.metadata.filepath).toBe(filepath);
  });

  it("preserves filepath through updateModified", () => {
    const content = `---
id: test-id
created: 2024-01-15T02:30:45.000Z
modified: 2024-01-15T02:30:45.000Z
---

Hello`;
    const filepath = "/journal/2024/01/2024-01-15-103045.md";
    const doc = parseFromMDX(content, filepath);
    const updated = updateModified(doc);
    expect(updated.metadata.filepath).toBe(filepath);
  });
});

describe("getFilePath", () => {
  it("generates correct path structure", () => {
    const date = new Date(2024, 0, 15, 10, 30, 45); // Jan 15, 2024 10:30:45
    const path = getFilePath("/journal", date);

    expect(path).toBe("/journal/2024/01/2024-01-15-103045.md");
  });

  it("pads single digit months and days", () => {
    const date = new Date(2024, 0, 5, 9, 5, 5); // Jan 5, 2024 09:05:05
    const path = getFilePath("/journal", date);

    expect(path).toBe("/journal/2024/01/2024-01-05-090505.md");
  });
});
