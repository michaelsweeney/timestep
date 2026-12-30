# Changelog

## 2.1.0 (unreleased)

### New since 2.0.1

- **New interface.** Each chart is a pane with its own chart type and interval
  in its header, and its series, legend, options and export below it. The left
  sidebar is gone; files, units and settings are in the top bar.
- **Two charts side by side.** Split chart copies the current pane. Line charts
  share hover and zoom across panes; heatmaps share hover.
- `yarn serve`: the same UI in a browser, backed by native SQLite.

### Fixes

- Hiding a series in the legend no longer blanks the window.
- Switching SI/IP updates the line chart, its legend and the series pickers.
- Changing the interval clears series the new interval does not report, instead
  of leaving the old interval's data on screen.
- Removing a series in the legend also removes it from the series picker.
- Adding a series or changing the palette keeps the legend's hidden series and
  Y1/Y2 choices.
- Export is off until there is data, instead of raising an error.
- Hovering a series that is always zero works, and small negative values are
  no longer shown as -2.0e+1.
- A saved session with an empty pane, or a scatter with no color series, no
  longer loads forever.
- A scatter needs both X and Y before it draws, and its color series can be
  removed.
- A heatmap of 10-minute data shows every value at its own time. Before, it
  showed one value an hour, up to an hour early. Daily values fill their day.
- Heatmap colors match the color scale in narrow panes.
- With two files loaded, scatter points and exported rows are matched by time.
  Before, times that did not line up became zeros, or stopped the export.
- Changing chart, splitting or closing a pane while a series loads no longer
  leaves an empty chart, a wrong range or an error.
- Exports and sessions saved in a folder with a dot in its name no longer get
  their extension twice.
- Axis labels no longer run into each other in narrow panes.

## 2.0.1 (2026-12-23)

### Fixes

- **Design days stay in the run period's year.** EnergyPlus writes year 0 for
  design days, which Timestep read as the current year, stretching the time
  axis across years with no data (#56). Line charts now break between design
  days and the run, and heatmaps give design days their own columns.

## 2.0.0 (2026-06-12)

First release of the 2.x line.

### Highlights

- **Open `.eso` files directly.** ESO output is converted to SQLite on the
  fly (cached per file identity), so models without `Output:SQLite` work in
  the app, with no model re-run. Meters are recovered too — both those
  embedded in the `.eso` and meter-file-only ones from a sibling `.mtr`
  (`Output:Meter:MeterFileOnly`, derived meters like `ElectricityNet:Facility`)
  — and the Avg/Sum variable type is restored from a sibling `.rdd`.
- **Runs in a browser.** The same app builds as a static site
  (`yarn build-web`) running SQLite in-tab via WebAssembly (sql.js) — drop a
  `.sql`/`.eso` on the page, nothing uploaded, no install.
- **Honest unit resolution.** One resolver maps SI to IP units and never
  shows an IP label without a real conversion (unknown units display SI).
  m³/s flows resolve cfm vs gpm from the `.bnd` node fluid type, with a
  name-based fallback for non-node water flows; standard-density air flows
  are labeled scfm.
- **Data-quality warnings on load.** The Loaded Files dialog flags fidelity
  caveats instead of degrading silently: flows defaulted to cfm for lack of
  a `.bnd`, cfm/gpm guessed from a variable name, variables shown in SI
  because no IP conversion exists.

### Notes

- Versions before 2.0.0 predate this changelog.
