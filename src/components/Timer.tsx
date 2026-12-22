import { useState, useEffect } from "react";

interface TimerProps {
  duration?: number;
  remaining?: number;
  endsAt?: number;
  __onStateChange?: (props: Record<string, unknown>) => void;
  __isSelected?: boolean;
}

export function getTimerRemaining(
  { duration = 60, remaining, endsAt }: Pick<TimerProps, "duration" | "remaining" | "endsAt">,
  now: number
): number {
  if (typeof endsAt === "number") {
    return Math.max(0, Math.ceil((endsAt - now) / 1000));
  }
  return typeof remaining === "number" ? remaining : duration;
}

export function getTimerToggleProps(
  { duration = 60, remaining, endsAt }: Pick<TimerProps, "duration" | "remaining" | "endsAt">,
  now: number
): Record<string, unknown> {
  const left = getTimerRemaining({ duration, remaining, endsAt }, now);
  const isRunning = typeof endsAt === "number" && left > 0;
  if (isRunning) {
    return { duration, remaining: left };
  }
  const startFrom = left > 0 ? left : duration;
  return { duration, endsAt: now + startFrom * 1000 };
}

export function Timer({ duration = 60, remaining, endsAt, __onStateChange, __isSelected }: TimerProps) {
  const [now, setNow] = useState(() => Date.now());
  const left = getTimerRemaining({ duration, remaining, endsAt }, now);
  const isRunning = typeof endsAt === "number" && left > 0;

  useEffect(() => {
    setNow(Date.now());
    if (!isRunning) return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [isRunning, endsAt]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    __onStateChange?.(getTimerToggleProps({ duration, remaining, endsAt }, Date.now()));
  };

  return (
    <span
      onClick={handleClick}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "6px",
        padding: "4px 10px",
        backgroundColor: __isSelected ? "rgba(58, 93, 140, 0.4)" : "rgba(60, 60, 80, 0.5)",
        borderRadius: "6px",
        fontFamily: "monospace",
        fontSize: "0.95em",
        cursor: "pointer",
      }}
    >
      <span style={{ fontSize: "1.1em" }}>{isRunning ? "⏸" : left === 0 ? "↺" : "▶"}</span>
      <span>{formatTime(left)}</span>
    </span>
  );
}
