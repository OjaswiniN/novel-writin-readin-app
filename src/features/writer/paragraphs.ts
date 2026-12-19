import type { Chapter } from '../../shared/types/domain';
export function paragraphs(chapter: Chapter, start = 0, length = chapter.body.length) {
  const marks = chapter.marks ?? [];
  let cursor = start,
    idx = 0;
  return chapter.body
    .slice(start, start + length)
    .split('\n')
    .map((line) => {
      const end = cursor + line.length;
      const runs: { text: string; style: Record<string, unknown> }[] = [];
      while (cursor < end) {
        while (idx < marks.length && marks[idx]!.end <= cursor) idx++;
        const mark = marks[idx];
        const marked = mark && mark.start <= cursor;
        const next = Math.min(end, marked ? mark.end : (mark?.start ?? end));
        runs.push({ text: chapter.body.slice(cursor, next), style: marked ? mark.attributes : {} });
        cursor = next;
      }
      while (idx < marks.length && marks[idx]!.end <= cursor) idx++;
      const block = marks[idx];
      const style = block && block.start <= cursor ? block.attributes : {};
      cursor++;
      return { runs, style };
    });
}
