export interface SnapshotDiffResult {
  changed: boolean;
  addedLines: string[];
  removedLines: string[];
  addedCount: number;
  removedCount: number;
  summary: string;
}

function normalizeComparableLines(markdown: string): string[] {
  return markdown
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 2);
}

/**
 * Computes a fast, deterministic line-level diff between two Agent Browser Markdown snapshots
 * so the real-time live stream highlights exact additions and removals cleanly.
 */
export function computeSnapshotDiff(
  prevMarkdown: string,
  nextMarkdown: string,
  maxPreviewLines = 12
): SnapshotDiffResult {
  const prevLines = normalizeComparableLines(prevMarkdown);
  const nextLines = normalizeComparableLines(nextMarkdown);

  const prevCounts = new Map<string, number>();
  for (const line of prevLines) {
    prevCounts.set(line, (prevCounts.get(line) ?? 0) + 1);
  }

  const nextCounts = new Map<string, number>();
  for (const line of nextLines) {
    nextCounts.set(line, (nextCounts.get(line) ?? 0) + 1);
  }

  const addedAll: string[] = [];
  for (const line of nextLines) {
    const prevCount = prevCounts.get(line) ?? 0;
    if (prevCount > 0) {
      prevCounts.set(line, prevCount - 1);
    } else {
      addedAll.push(line);
    }
  }

  const removedAll: string[] = [];
  const nextCountsCopy = new Map(nextCounts);
  for (const line of prevLines) {
    const nextCount = nextCountsCopy.get(line) ?? 0;
    if (nextCount > 0) {
      nextCountsCopy.set(line, nextCount - 1);
    } else {
      removedAll.push(line);
    }
  }

  const changed = addedAll.length > 0 || removedAll.length > 0;
  let summary = 'No changes detected';
  if (changed) {
    const parts: string[] = [];
    if (addedAll.length > 0) parts.push(`+${addedAll.length} new`);
    if (removedAll.length > 0) parts.push(`−${removedAll.length} removed`);
    summary = parts.join(' · ');
  }

  return {
    changed,
    addedLines: addedAll.slice(0, maxPreviewLines),
    removedLines: removedAll.slice(0, maxPreviewLines),
    addedCount: addedAll.length,
    removedCount: removedAll.length,
    summary,
  };
}
