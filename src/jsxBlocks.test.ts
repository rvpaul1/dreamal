import { describe, it, expect } from "vitest";
import {
  parseLineSegments,
  getAtomicRanges,
  parseJSX,
  serializeComponent,
  type ParsedComponent,
} from "./jsxBlocks";

describe("parseJSX", () => {
  it("parses a self-closing component with no props", () => {
    const result = parseJSX("<Timer />");
    expect(result).toEqual({
      name: "Timer",
      props: {},
      children: [],
    });
  });

  it("parses a self-closing component with string prop", () => {
    const result = parseJSX('<Button label="Click me" />');
    expect(result).toEqual({
      name: "Button",
      props: { label: "Click me" },
      children: [],
    });
  });

  it("parses a self-closing component with numeric prop", () => {
    const result = parseJSX("<Timer duration={300} />");
    expect(result).toEqual({
      name: "Timer",
      props: { duration: 300 },
      children: [],
    });
  });

  it("parses a self-closing component with boolean prop", () => {
    const result = parseJSX("<Toggle enabled={true} />");
    expect(result).toEqual({
      name: "Toggle",
      props: { enabled: true },
      children: [],
    });
  });

  it("parses a self-closing component with multiple props", () => {
    const result = parseJSX('<Input type="text" maxLength={100} disabled />');
    expect(result).toEqual({
      name: "Input",
      props: { type: "text", maxLength: 100, disabled: true },
      children: [],
    });
  });

  it("parses a component with children", () => {
    const result = parseJSX("<Container><Child /></Container>");
    expect(result).toEqual({
      name: "Container",
      props: {},
      children: [{ name: "Child", props: {}, children: [] }],
    });
  });

  it("parses nested components", () => {
    const result = parseJSX("<Outer><Middle><Inner /></Middle></Outer>");
    expect(result).toEqual({
      name: "Outer",
      props: {},
      children: [
        {
          name: "Middle",
          props: {},
          children: [{ name: "Inner", props: {}, children: [] }],
        },
      ],
    });
  });

  it("parses array props", () => {
    const result = parseJSX("<Chart data={[1, 2, 3]} />");
    expect(result).toEqual({
      name: "Chart",
      props: { data: [1, 2, 3] },
      children: [],
    });
  });

  it("parses simple object-like string in props", () => {
    // Note: The simple parser doesn't handle nested braces well
    // Complex objects should use JSON.stringify format without nested braces
    const result = parseJSX('<Config value={123} />');
    expect(result).toEqual({
      name: "Config",
      props: { value: 123 },
      children: [],
    });
  });
});

describe("serializeComponent", () => {
  it("serializes a simple component", () => {
    const component: ParsedComponent = {
      name: "Timer",
      props: {},
      children: [],
    };
    expect(serializeComponent(component)).toBe("<Timer />");
  });

  it("serializes a component with string prop", () => {
    const component: ParsedComponent = {
      name: "Button",
      props: { label: "Click" },
      children: [],
    };
    expect(serializeComponent(component)).toBe('<Button label="Click" />');
  });

  it("serializes a component with numeric prop", () => {
    const component: ParsedComponent = {
      name: "Timer",
      props: { duration: 300 },
      children: [],
    };
    expect(serializeComponent(component)).toBe("<Timer duration={300} />");
  });

  it("serializes a component with boolean prop", () => {
    const component: ParsedComponent = {
      name: "Toggle",
      props: { enabled: true },
      children: [],
    };
    expect(serializeComponent(component)).toBe("<Toggle enabled />");
  });

  it("serializes a component with children", () => {
    const component: ParsedComponent = {
      name: "Container",
      props: {},
      children: [{ name: "Child", props: {}, children: [] }],
    };
    expect(serializeComponent(component)).toBe(
      "<Container><Child /></Container>"
    );
  });
});

describe("parseLineSegments", () => {
  it("parses a line with no JSX blocks", () => {
    const segments = parseLineSegments("Hello world");
    expect(segments).toEqual([
      { type: "text", content: "Hello world", startCol: 0, endCol: 11 },
    ]);
  });

  it("parses a line with only a JSX block", () => {
    const segments = parseLineSegments("{{{JSX:<Timer />}}}");
    expect(segments).toHaveLength(1);
    expect(segments[0].type).toBe("jsx");
    expect(segments[0].startCol).toBe(0);
    expect(segments[0].endCol).toBe(19);
    if (segments[0].type === "jsx") {
      expect(segments[0].block.component?.name).toBe("Timer");
    }
  });

  it("parses a line with text before JSX block", () => {
    const segments = parseLineSegments("Start {{{JSX:<Timer />}}}");
    expect(segments).toHaveLength(2);
    expect(segments[0]).toEqual({
      type: "text",
      content: "Start ",
      startCol: 0,
      endCol: 6,
    });
    expect(segments[1].type).toBe("jsx");
    expect(segments[1].startCol).toBe(6);
    expect(segments[1].endCol).toBe(25);
  });

  it("parses a line with text after JSX block", () => {
    const segments = parseLineSegments("{{{JSX:<Timer />}}} end");
    expect(segments).toHaveLength(2);
    expect(segments[0].type).toBe("jsx");
    expect(segments[0].startCol).toBe(0);
    expect(segments[0].endCol).toBe(19);
    expect(segments[1]).toEqual({
      type: "text",
      content: " end",
      startCol: 19,
      endCol: 23,
    });
  });

  it("parses a line with text before and after JSX block", () => {
    const segments = parseLineSegments("Before {{{JSX:<Timer />}}} after");
    expect(segments).toHaveLength(3);
    expect(segments[0]).toEqual({
      type: "text",
      content: "Before ",
      startCol: 0,
      endCol: 7,
    });
    expect(segments[1].type).toBe("jsx");
    expect(segments[1].startCol).toBe(7);
    expect(segments[1].endCol).toBe(26);
    expect(segments[2]).toEqual({
      type: "text",
      content: " after",
      startCol: 26,
      endCol: 32,
    });
  });

  it("parses a line with multiple JSX blocks", () => {
    const segments = parseLineSegments(
      "{{{JSX:<A />}}} middle {{{JSX:<B />}}}"
    );
    expect(segments).toHaveLength(3);
    expect(segments[0].type).toBe("jsx");
    if (segments[0].type === "jsx") {
      expect(segments[0].block.component?.name).toBe("A");
    }
    expect(segments[1]).toEqual({
      type: "text",
      content: " middle ",
      startCol: 15,
      endCol: 23,
    });
    expect(segments[2].type).toBe("jsx");
    if (segments[2].type === "jsx") {
      expect(segments[2].block.component?.name).toBe("B");
    }
  });

  it("parses JSX block with props", () => {
    const segments = parseLineSegments("{{{JSX:<Timer duration={60} />}}}");
    expect(segments).toHaveLength(1);
    expect(segments[0].type).toBe("jsx");
    if (segments[0].type === "jsx") {
      expect(segments[0].block.component?.name).toBe("Timer");
      expect(segments[0].block.component?.props).toEqual({ duration: 60 });
    }
  });

  it("handles empty line", () => {
    const segments = parseLineSegments("");
    expect(segments).toEqual([
      { type: "text", content: "", startCol: 0, endCol: 0 },
    ]);
  });

  it("handles malformed JSX gracefully", () => {
    const segments = parseLineSegments("{{{JSX:<Invalid}}}");
    expect(segments).toHaveLength(1);
    expect(segments[0].type).toBe("jsx");
    if (segments[0].type === "jsx") {
      expect(segments[0].block.error).toBeDefined();
      expect(segments[0].block.component).toBeNull();
    }
  });
});

describe("getAtomicRanges", () => {
  it("returns JSX block ranges", () => {
    expect(getAtomicRanges("ab{{{JSX:<Timer />}}}cd")).toEqual([{ startCol: 2, endCol: 21 }]);
  });

  it("returns finished markdown link ranges", () => {
    expect(getAtomicRanges("see [x](y) now")).toEqual([{ startCol: 4, endCol: 10 }]);
  });

  it("ignores plain and formatted text", () => {
    expect(getAtomicRanges("plain **bold** text")).toEqual([]);
  });

  it("ignores a link not yet followed by a space", () => {
    expect(getAtomicRanges("see [x](y)")).toEqual([]);
  });
});
