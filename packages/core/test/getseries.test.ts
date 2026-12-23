import { describe, it, expect } from 'vitest';
import { getSeries } from '../src/queries/getseries';
import type { Engine } from '../src/engine/types';

// Design days have no calendar year of their own, so getSeries has to place
// them in the run period's year or the time axis spans the difference (#56).

type TimeRow = { Year?: number | null; DayType: string | null; env: number };

function fakeEngine(rows: TimeRow[], opts = { hasYear: true }): Engine {
  return {
    fileExists: async () => false,
    readText: async () => '',
    allRows: async (_file: string, sql: string) => {
      if (sql.includes('ReportDataDictionary WHERE')) {
        return [
          {
            ReportDataDictionaryIndex: 7,
            KeyValue: 'Environment',
            Name: 'Site Outdoor Air Drybulb Temperature',
            ReportingFrequency: 'Hourly',
            Units: 'C',
            Type: 'Avg'
          }
        ];
      }
      if (!opts.hasYear && sql.includes('Time.Year')) {
        throw new Error('no such column: Time.Year');
      }
      return rows.map((r, i) => ({
        Value: i,
        TimeIndex: i + 1,
        Year: r.Year,
        Month: 7,
        Day: 21,
        Hour: 1,
        Minute: 0,
        SimulationDays: 1,
        DayType: r.DayType,
        EnvironmentPeriodIndex: r.env
      }));
    }
  } as unknown as Engine;
}

const years = async (rows: TimeRow[], opts?: { hasYear: boolean }) => {
  const series = await getSeries(fakeEngine(rows, opts), '/x/eplusout.sql,7');
  // the plotted Date and the year field must agree
  series.forEach(d => expect(d.time.getFullYear()).toBe(d.year));
  return series.map(d => d.year);
};

describe('getSeries year', () => {
  it('puts Year = 0 design days in the run period year', async () => {
    expect(
      await years([
        { Year: 0, DayType: 'WinterDesignDay', env: 1 },
        { Year: 0, DayType: 'SummerDesignDay', env: 2 },
        { Year: 2017, DayType: 'Sunday', env: 3 }
      ])
    ).toEqual([2017, 2017, 2017]);
  });

  it('overrides a design-day year that differs from the run period', async () => {
    expect(
      await years([
        { Year: 2017, DayType: 'SummerDesignDay', env: 1 },
        { Year: 2025, DayType: 'Wednesday', env: 2 }
      ])
    ).toEqual([2025, 2025]);
  });

  it('keeps the years of a multi-year run', async () => {
    expect(
      await years([
        { Year: 0, DayType: 'SummerDesignDay', env: 1 },
        { Year: 2017, DayType: 'Sunday', env: 2 },
        { Year: 2018, DayType: 'Monday', env: 2 }
      ])
    ).toEqual([2017, 2017, 2018]);
  });

  it('uses one current year for every row when the file has none', async () => {
    const now = new Date().getFullYear();
    const rows = [
      { Year: 0, DayType: 'SummerDesignDay', env: 1 },
      { Year: 0, DayType: 'Sunday', env: 2 }
    ];
    expect(await years(rows)).toEqual([now, now]);
    expect(await years(rows, { hasYear: false })).toEqual([now, now]);
  });

  it('tags each row with its environment so charts can separate them', async () => {
    const series = await getSeries(
      fakeEngine([
        { Year: 0, DayType: 'SummerDesignDay', env: 1 },
        { Year: 2017, DayType: 'Friday', env: 3 }
      ]),
      '/x/eplusout.sql,7'
    );
    expect(series.map(d => d.environment)).toEqual([1, 3]);
  });
});
