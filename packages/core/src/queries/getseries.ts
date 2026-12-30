import type { Engine } from '../engine/types';
import { getSeriesIndex } from './getseriesindex';
import { resolveUnit } from './conversions';

const isDesignDay = (row: any): boolean =>
  row.DayType === 'SummerDesignDay' || row.DayType === 'WinterDesignDay';

export async function getSeries(engine: Engine, filetag: string) {
  const sqlfile = filetag.split(',')[0];
  const idx = filetag.split(',')[1];

  const series_index = await getSeriesIndex(engine, sqlfile, idx);
  const series_obj: any = Object.values(series_index)[0];

  // Resolve the unit once for the whole series via the same resolver that built
  // the label in getSeriesIndex, so the plotted values and the displayed unit
  // can't disagree. For m3/s the IP unit was already decided there
  // (cfm/scfm/gpm); recover the fluid hint from it and pass the name so the
  // cfm-vs-scfm (standard-density) label matches too.
  const fluidType = series_obj.units_ip === 'gpm' ? 'Water' : undefined;
  const unit = resolveUnit(series_obj.Units, fluidType, series_obj.Name);

  const long_name_single_ip = series_obj.name_ip_single;
  const long_name_multi_ip = series_obj.name_ip_multi;
  const long_name_single_si = series_obj.name_si_single;
  const long_name_multi_si = series_obj.name_si_multi;

  const query_year =
    "SELECT ReportData.Value, ReportData.TimeIndex, Time.Year, Time.SimulationDays, Time.Month, Time.Day, Time.Hour, Time.Minute, Time.Dst, Time.Interval, Time.DayType, Time.EnvironmentPeriodIndex FROM 'ReportData' INNER JOIN Time ON ReportData.TimeIndex = Time.TimeIndex WHERE ReportData.ReportDataDictionaryIndex = " +
    idx;
  const query_noyear =
    "SELECT ReportData.Value, ReportData.TimeIndex, Time.Month, Time.Day, Time.SimulationDays, Time.Hour, Time.Minute, Time.Dst, Time.Interval, Time.DayType FROM 'ReportData' INNER JOIN Time ON ReportData.TimeIndex = Time.TimeIndex WHERE ReportData.ReportDataDictionaryIndex = " +
    idx;
  let result: any[];

  try {
    result = (await engine.allRows(sqlfile, query_year)) as any[];
  } catch {
    // Older ESO/SQLite outputs have no Time.Year column; fall back.
    result = (await engine.allRows(sqlfile, query_noyear)) as any[];
  }

  // Design days have no calendar year of their own: EnergyPlus writes 0, or a
  // year unrelated to the run. Place them in the run period's year so the time
  // axis covers only the simulation. With no year anywhere in the series, the
  // current year stands in purely so Date construction succeeds.
  const base_year: number = (
    result.find(row => row.Year && !isDesignDay(row)) ??
    result.find(row => row.Year) ?? { Year: new Date().getFullYear() }
  ).Year;

  const data_array: any[] = [];
  result.forEach(row => {
    const data: any = {};
    const year: number = row.Year && !isDesignDay(row) ? row.Year : base_year;
    const time = new Date(
      year + '-' + row.Month + '-' + row.Day + ' ' + row.Hour + ':' + row.Minute
    );
    data.name_ip_single = long_name_single_ip;
    data.name_ip_multi = long_name_multi_ip;

    data.name_si_single = long_name_single_si;
    data.name_si_multi = long_name_multi_si;

    data.value_si = row.Value;
    data.value_ip = unit.toIp(row.Value);
    data.time = time;
    data.units_si = unit.units_si;
    data.units_ip = unit.units_ip;
    data.type = series_obj.Type;

    data.day = row.Day;
    data.hour = row.Hour;
    data.minute = row.Minute;
    data.interval = row.Interval; // minutes, ending at hour:minute
    data.month = row.Month;
    data.year = year;
    data.simulationday = row.SimulationDays;
    data.environment = row.EnvironmentPeriodIndex;
    data.design_day = isDesignDay(row);
    data.key = filetag;

    data_array.push(data);
  });
  return data_array;
}
