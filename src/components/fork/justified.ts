// fork: "Google Photos" rows: fill each row with items at the target height, then scale the row to fit the width

export type JustifiedRow<T> = { items: T[]; height: number };

export function justifiedRows<T>(
  items: T[],
  ratioOf: (item: T) => number,
  width: number,
  targetHeight: number,
  gap: number,
): JustifiedRow<T>[] {
  if (width <= 0) return [];

  const rows: JustifiedRow<T>[] = [];
  let row: T[] = [];
  let ratios = 0;

  for (const item of items) {
    row.push(item);
    ratios += ratioOf(item);

    const fitHeight = (width - gap * (row.length - 1)) / ratios;
    if (fitHeight <= targetHeight) {
      rows.push({ items: row, height: fitHeight });
      row = [];
      ratios = 0;
    }
  }

  // the last, unfilled row keeps the target height instead of being stretched
  if (row.length) rows.push({ items: row, height: targetHeight });

  return rows;
}
