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

// The part of the day each row covers, in hours. EnergyPlus stamps a row with
// the end of its interval, so it starts where the day's previous row ended, and
// at most an hour earlier.
export function heatmapSpans<T extends DayRow & { hour: number; minute: number }>(
  series: T[]
): Map<T, [number, number]> {
  const spans = new Map<T, [number, number]>();
  let day: number | null = null;
  let previousEnd = 0;
  series.forEach(d => {
    if (dayKey(d) !== day) previousEnd = 0;
    day = dayKey(d);
    const end = d.hour + (d.minute || 0) / 60;
    spans.set(d, [Math.max(previousEnd, end - 1), end]);
    previousEnd = end;
  });
  return spans;
}
