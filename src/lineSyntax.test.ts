import { describe, it, expect } from "vitest";
import {
  getHeadingInfo,
  getHiddenPrefixLength,
  isCollapsedHeading,
  getScrollableLines,
  setScrollable,
  removeScrollable,
  toggleCollapsed,
  getTopLevelHeadingForLine,
} from "./lineSyntax";

describe("getHeadingInfo", () => {
  it("parses a plain heading", () => {
    expect(getHeadingInfo("## Title")).toEqual({
      level: 2,
      prefixLength: 3,
      collapsed: false,
      scrollableLines: undefined,
    });
  });

  it("parses scrollable and collapsed prefixes together", () => {
    expect(getHeadingInfo("~S10~ ^ # Title")).toEqual({
      level: 1,
      prefixLength: 10,
      collapsed: true,
      scrollableLines: 10,
    });
  });

  it("returns null for non-headings", () => {
    expect(getHeadingInfo("#nospace")).toBeNull();
  });
});

describe("toggleCollapsed", () => {
  it("collapses and expands a heading", () => {
    expect(toggleCollapsed("# A")).toBe("^ # A");
    expect(toggleCollapsed("^ # A")).toBe("# A");
  });

  it("keeps the scrollable prefix first", () => {
    expect(toggleCollapsed("~S5~ # A")).toBe("~S5~ ^ # A");
    expect(toggleCollapsed("~S5~ ^ # A")).toBe("~S5~ # A");
    expect(isCollapsedHeading("~S5~ ^ # A")).toBe(true);
  });

  it("leaves non-headings untouched", () => {
    expect(toggleCollapsed("plain")).toBe("plain");
  });
});

describe("scrollable prefix", () => {
  it("sets, replaces, and removes the prefix", () => {
    expect(setScrollable("# A", 5)).toBe("~S5~ # A");
    expect(setScrollable("~S5~ # A", 20)).toBe("~S20~ # A");
    expect(getScrollableLines("~S20~ # A")).toBe(20);
    expect(removeScrollable("~S20~ # A")).toBe("# A");
  });
});

describe("getHiddenPrefixLength", () => {
  it("hides heading prefix only off the cursor line", () => {
    expect(getHiddenPrefixLength("## A", false)).toBe(3);
    expect(getHiddenPrefixLength("## A", true)).toBe(0);
  });

  it("always hides bullet prefix", () => {
    expect(getHiddenPrefixLength("\t\t- a", true)).toBe(4);
    expect(getHiddenPrefixLength("\t\t- a", false)).toBe(4);
  });

  it("returns 0 for plain text", () => {
    expect(getHiddenPrefixLength("plain", false)).toBe(0);
  });
});

describe("getTopLevelHeadingForLine", () => {
  it("returns the level-1 heading text above the given line", () => {
    const lines = ["# Frontend", "some task", "## Sub", "another task"];
    expect(getTopLevelHeadingForLine(lines, 1)).toBe("Frontend");
    expect(getTopLevelHeadingForLine(lines, 3)).toBe("Frontend");
  });

  it("returns the heading text when cursor is on the heading line itself", () => {
    expect(getTopLevelHeadingForLine(["# Backend", "task"], 0)).toBe("Backend");
  });

  it("returns null when no level-1 heading exists above", () => {
    expect(getTopLevelHeadingForLine(["## Sub heading", "task"], 1)).toBeNull();
  });

  it("returns null for empty document", () => {
    expect(getTopLevelHeadingForLine([], 0)).toBeNull();
  });

  it("returns the nearest level-1 heading when multiple exist", () => {
    const lines = ["# First", "task 1", "# Second", "task 2"];
    expect(getTopLevelHeadingForLine(lines, 1)).toBe("First");
    expect(getTopLevelHeadingForLine(lines, 3)).toBe("Second");
  });

  it("works with scrollable and collapsed heading prefixes", () => {
    expect(getTopLevelHeadingForLine(["~S10~ # My Section", "task"], 1)).toBe("My Section");
    expect(getTopLevelHeadingForLine(["^ # Collapsed", "task"], 1)).toBe("Collapsed");
  });
});
