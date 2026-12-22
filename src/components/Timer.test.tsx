import { describe, it, expect, beforeAll, afterEach, vi } from "vitest";
import { render, fireEvent } from "@testing-library/react";
import { Timer, getTimerRemaining, getTimerToggleProps } from "./Timer";
import { RenderedLine } from "../RenderedLine";
import { registerComponent } from "../componentRegistry";
import type { ParsedComponent } from "../jsxBlocks";

beforeAll(() => {
  registerComponent("Timer", Timer as React.ComponentType<Record<string, unknown>>);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("getTimerRemaining", () => {
  it("defaults to the full duration", () => {
    expect(getTimerRemaining({ duration: 300 }, 0)).toBe(300);
  });

  it("uses the paused remaining value", () => {
    expect(getTimerRemaining({ duration: 300, remaining: 42 }, 0)).toBe(42);
  });

  it("computes remaining time from endsAt", () => {
    expect(getTimerRemaining({ duration: 300, endsAt: 10_000 }, 4_500)).toBe(6);
  });

  it("never goes below zero", () => {
    expect(getTimerRemaining({ duration: 300, endsAt: 1_000 }, 5_000)).toBe(0);
  });
});

describe("getTimerToggleProps", () => {
  it("starts a fresh timer", () => {
    expect(getTimerToggleProps({ duration: 60 }, 1_000)).toEqual({ duration: 60, endsAt: 61_000 });
  });

  it("pauses a running timer, keeping the time left", () => {
    expect(getTimerToggleProps({ duration: 60, endsAt: 31_000 }, 1_000)).toEqual({ duration: 60, remaining: 30 });
  });

  it("resumes a paused timer from where it left off", () => {
    expect(getTimerToggleProps({ duration: 60, remaining: 30 }, 1_000)).toEqual({ duration: 60, endsAt: 31_000 });
  });

  it("restarts a finished timer", () => {
    expect(getTimerToggleProps({ duration: 60, endsAt: 500 }, 1_000)).toEqual({ duration: 60, endsAt: 61_000 });
  });
});

describe("Timer state survives moving its line", () => {
  const lineProps = {
    cursor: { line: 99, col: 0 },
    selectionAnchor: null,
    hasSelection: false,
    cursorVisible: true,
    headingInfo: null,
    bulletInfo: null,
  };

  it("writes running state into the block and keeps it after remounting at a new line", () => {
    vi.useFakeTimers();
    vi.setSystemTime(100_000);

    let line = "Task {{{JSX:<Timer duration={300} />}}}";
    const onBlockStateChange = (startCol: number, endCol: number, component: ParsedComponent) => {
      const props = Object.entries(component.props)
        .map(([k, v]) => `${k}={${JSON.stringify(v)}}`)
        .join(" ");
      line = `${line.slice(0, startCol)}{{{JSX:<${component.name} ${props} />}}}${line.slice(endCol)}`;
    };

    const first = render(
      <RenderedLine {...lineProps} lineIndex={0} lineText={line} onBlockStateChange={onBlockStateChange} />
    );
    fireEvent.click(first.container.querySelector(".jsx-block > span")!);
    expect(line).toBe("Task {{{JSX:<Timer duration={300} endsAt={400000} />}}}");
    first.unmount();

    vi.setSystemTime(160_000);
    const moved = render(<RenderedLine {...lineProps} lineIndex={1} lineText={line} />);
    expect(moved.container.textContent).toContain("4:00");
    expect(moved.container.textContent).toContain("⏸");
  });
});
