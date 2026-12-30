// Line up rows of several series by the time they report, not by position: two
// files can start on different days or hold different design days. Two design
// days may share a date, so the nth row at a time matches the nth in the others.

interface Row {
  time: Date;
  design_day?: boolean;
}

export interface AlignedRow<T> {
  time: Date;
  rows: (T | undefined)[]; // one per series; undefined where it has no value
}

export function alignSeries<T extends Row>(series: T[][]): AlignedRow<T>[] {
  const aligned = new Map<string, AlignedRow<T> & { designDay: boolean }>();
  series.forEach((rows, s) => {
    const seen = new Map<string, number>();
    rows.forEach(row => {
      const designDay = !!row.design_day;
      const at = `${row.time.getTime()}|${designDay}`;
      const n = seen.get(at) || 0;
      seen.set(at, n + 1);
      const key = `${at}|${n}`;
      let line = aligned.get(key);
      if (!line) {
        line = { time: row.time, designDay, rows: series.map(() => undefined) };
        aligned.set(key, line);
      }
      line.rows[s] = row;
    });
  });
  const lines = [...aligned.values()];
  // the first series' order holds unless another one added rows of its own
  if (series[0] && lines.length > series[0].length) {
    lines.sort(
      (a, b) =>
        Number(b.designDay) - Number(a.designDay) ||
        a.time.getTime() - b.time.getTime()
    );
  }
  return lines;
}
