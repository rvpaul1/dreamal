import { describe, it, expect } from "vitest";
import { getDisplayOffset, getLineHeight } from "./domPosition";

describe("getLineHeight", () => {
  it("uses the element's computed line height", () => {
    const el = document.createElement("div");
    el.style.lineHeight = "54px";
    document.body.appendChild(el);
    expect(getLineHeight(el)).toBe(54);
    el.remove();
  });

  it("falls back to 1.5x the font size when line height is not numeric", () => {
    const el = document.createElement("div");
    el.style.lineHeight = "normal";
    el.style.fontSize = "36px";
    document.body.appendChild(el);
    expect(getLineHeight(el)).toBe(54);
    el.remove();
  });
});

describe("getDisplayOffset", () => {
  it("sums text lengths before the target node", () => {
    const root = document.createElement("span");
    root.innerHTML = "<span>abc</span><b>de</b><span>fgh</span>";
    const target = root.childNodes[2].firstChild!;
    expect(getDisplayOffset(root, target, 1)).toBe(6);
  });

  it("counts text before the child offset when the target is an element in the root", () => {
    const root = document.createElement("span");
    root.innerHTML = "<span>abc</span><b>de</b><span>fgh</span>";
    expect(getDisplayOffset(root, root, 0)).toBe(0);
    expect(getDisplayOffset(root, root, 2)).toBe(5);
  });

  it("returns the total length when the target is not in the root", () => {
    const root = document.createElement("span");
    root.innerHTML = "<span>abc</span>";
    const outside = document.createElement("div");
    expect(getDisplayOffset(root, outside, 0)).toBe(3);
  });
});
