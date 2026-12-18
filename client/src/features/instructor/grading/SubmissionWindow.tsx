import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

// Measure wrapped notes and feedback controls instead of assuming a fixed card height.
export function SubmissionWindow<T extends { id: number }>({ rows, render }: {
  rows: T[]; render: (row: T) => ReactNode;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [heights, setHeights] = useState<Record<number, number>>({});
  const [top, setTop] = useState(0);
  const virtual = rows.length > 10;
  let height = 0;
  const visible = rows.map(row => {
    const offset = height;
    height += heights[row.id] ?? 220;
    return { row, offset, end: height };
  }).filter(item => item.end >= top - 440 && item.offset <= top + 1040);
  const range = visible.map(item => item.row.id).join(',');

  useLayoutEffect(() => {
    if (!viewport.current) return;
    const observer = new ResizeObserver(entries => {
      setHeights(previous => {
        const next = { ...previous };
        let changed = false;
        for (const entry of entries) {
          const id = Number((entry.target as HTMLElement).dataset.row);
          const size = Math.ceil(entry.target.getBoundingClientRect().height);
          if (size && size !== previous[id]) {
            next[id] = size;
            changed = true;
          }
        }
        return changed ? next : previous;
      });
    });
    viewport.current.querySelectorAll('[data-row]').forEach(node => observer.observe(node));
    return () => observer.disconnect();
  }, [range, virtual]);

  if (!virtual) return <>{rows.map(render)}</>;
  return <div ref={viewport} className="max-h-[600px] overflow-y-auto" onScroll={e => setTop(e.currentTarget.scrollTop)}>
    <div className="relative" style={{ height }}>
      {visible.map(({ row, offset }) => (
        <div key={row.id} data-row={row.id} className="absolute inset-x-0 break-words pb-3" style={{ top: offset }}>
          {render(row)}
        </div>
      ))}
    </div>
  </div>;
}
