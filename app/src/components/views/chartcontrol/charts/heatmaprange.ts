// Dynamic x-range for the calendar heatmap.
//
// The heatmap plots one column per simulation day across hours of the day.
// The x-domain used to be hard-coded to a full calendar year ([0, 365]) and
// columns were positioned by EnergyPlus's `SimulationDays`. Two problems:
//
//   1. Any run shorter than a year (design-day sizing runs especially)
//      collapsed into a thin sliver on the left edge.
//   2. `SimulationDays` resets to 1 within each environment, so a run with
//      multiple design days (e.g. a December heating day + an August cooling
//      day) gave every design day the same value — they stacked on one column.
//
// This derives the domain and column assignment from the distinct calendar
// days actually present in each environment, so a 2-design-day run shows two
// side-by-side columns that fill the plot, and an annual run is unchanged
// (365 columns, one per day). Environments stay in simulation order: a design
// day shares its date with a day of the run period, and must neither cover that
// day nor sit among the run's days looking like one of them.

const MONTHS: Record<number, string> = {
  1: 'Jan',
  2: 'Feb',
  3: 'Mar',
  4: 'Apr',
  5: 'May',
  6: 'Jun',
  7: 'Jul',
  8: 'Aug',
  9: 'Sep',
  10: 'Oct',
  11: 'Nov',
  12: 'Dec'
};

interface DayRow {
  year: number;
  month: number;
  day: number;
  environment?: number; // absent on older outputs
  design_day?: boolean;
}

export interface HeatmapTick {
  pos: number; // column index (left edge of the cell)
  label: string;
  designDay: boolean; // a sizing day in front of the run, one column wide
}

export interface HeatmapXConfig {
  numDays: number; // number of distinct calendar-day columns (>= 1)
  column: (d: DayRow) => number; // 0-based column index for a datum
  ticks: HeatmapTick[]; // one tick per month present, in column order
}

// Sortable integer key for a calendar day within its environment (handles
// multi-year run periods).
const dayKey = (d: DayRow) =>
  (d.environment ?? 0) * 1e8 + d.year * 10000 + d.month * 100 + d.day;

export function heatmapXConfig(series: DayRow[]): HeatmapXConfig {
  const seen = new Map<number, DayRow>();
  for (const d of series) {
    const k = dayKey(d);
    if (!seen.has(k)) seen.set(k, d);
  }

  const days = [...seen.values()].sort((a, b) => dayKey(a) - dayKey(b));
  const numDays = Math.max(days.length, 1);

  const colIndex = new Map<number, number>();
  days.forEach((d, i) => colIndex.set(dayKey(d), i));
  const column = (d: DayRow) => colIndex.get(dayKey(d)) ?? 0;

  const ticks: HeatmapTick[] = [];
  let lastMonth: number | null = null;
  const hasRun = days.some(d => !d.design_day);
  days.forEach((d, i) => {
    const designDay = hasRun && !!d.design_day;
    if (designDay || d.month !== lastMonth) {
      ticks.push({ pos: i, label: MONTHS[d.month], designDay });
    }
    lastMonth = designDay ? null : d.month;
  });

  return { numDays, column, ticks };
}

interface ValueRow extends DayRow {
  hour: number;
  minute: number;
  interval?: number; // minutes
}

export interface HeatmapCell<T> {
  row: T;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

// The whole pixels each row is painted on, in paint order: where days or
// timesteps are thinner than a pixel, the last one shows. Whole, because a
// part-covered pixel mixes with the background and leaves the color scale.
export function heatmapCells<T extends ValueRow>(
  rows: T[],
  column: (d: DayRow) => number,
  xScale: (day: number) => number,
  yScale: (hour: number) => number
): HeatmapCell<T>[] {
  return rows.map(row => {
    const end = row.hour + (row.minute || 0) / 60;
    const start = Math.max(0, end - (row.interval || 60) / 60);
    const left = Math.floor(xScale(column(row)));
    const top = Math.floor(yScale(start));
    return {
      row,
      left,
      top,
      right: Math.max(Math.floor(xScale(column(row) + 1)), left + 1),
      bottom: Math.max(Math.floor(yScale(end)), top + 1)
    };
  });
}

// The row a person sees at a pixel, if any.
export function cellAt<T>(cells: HeatmapCell<T>[], x: number, y: number) {
  for (let i = cells.length - 1; i >= 0; i--) {
    const c = cells[i];
    if (x >= c.left && x < c.right && y >= c.top && y < c.bottom) return c;
  }
  return undefined;
}
