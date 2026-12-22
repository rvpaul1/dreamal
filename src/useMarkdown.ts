import { useMemo } from "react";
import { getBulletInfo, getHeadingInfo, type BulletInfo, type HeadingInfo } from "./lineSyntax";

export type { BulletInfo, HeadingInfo } from "./lineSyntax";

export function useMarkdown(lines: string[]) {
  const lineInfo = useMemo(
    () =>
      lines.map((line) => ({
        headingInfo: getHeadingInfo(line),
        bulletInfo: getBulletInfo(line),
      })),
    [lines]
  );

  const getLineClass = (lineIndex: number): string => {
    const heading = lineInfo[lineIndex]?.headingInfo;
    return heading ? `editor-line md-h${heading.level}` : "editor-line";
  };

  const getHeadingInfoForLine = (lineIndex: number): HeadingInfo | null =>
    lineInfo[lineIndex]?.headingInfo ?? null;

  const getBulletInfoForLine = (lineIndex: number): BulletInfo | null =>
    lineInfo[lineIndex]?.bulletInfo ?? null;

  return {
    getLineClass,
    getHeadingInfo: getHeadingInfoForLine,
    getBulletInfo: getBulletInfoForLine,
  };
}
