import React from 'react';
import { makeStyles } from '@material-ui/core/styles';

const useStyles = makeStyles(
  {
    row: {
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '3px 0',
      fontSize: 14
    },
    btn: {
      appearance: 'none',
      flex: 'none',
      width: 26,
      height: 26,
      padding: 0,
      border: '1px solid transparent',
      borderRadius: 4,
      background: 'transparent',
      color: 'var(--ink)',
      fontFamily: 'var(--sans)',
      fontSize: 14,
      cursor: 'pointer',
      '&:hover': { borderColor: 'var(--hairline-2)' }
    },
    removebtn: {
      '&:hover': { color: 'var(--brand-red)', borderColor: 'var(--brand-red)' }
    },
    swatch: { width: 20, height: 20, borderRadius: 2 },
    name: { flex: 1, minWidth: 0, overflowWrap: 'anywhere' },
    empty: { fontSize: 14, color: 'var(--ink-dim)' }
  },
  { name: 'multiline-legend' }
);

const MultilineLegend = props => {
  const classes = useStyles();
  const { seriesConfig } = props;

  if (seriesConfig.length === 0) {
    return <div className={classes.empty}>Select a series to see it here.</div>;
  }

  return (
    <div>
      {seriesConfig.map((d, i) => {
        const dimmed = { opacity: d.visible ? 1 : 0.5 };
        return (
          <div key={d.key} className={classes.row} data-legend-row="">
            <button
              className={classes.btn + ' ' + classes.removebtn}
              title="Remove series"
              aria-label={`Remove ${d.name}`}
              onClick={() => props.removeSeriesCallback(d.key)}
            >
              ×
            </button>
            <button
              className={classes.btn}
              style={dimmed}
              title="Switch between the left (Y1) and right (Y2) axis"
              onClick={() => props.yAxisCallback(i)}
            >
              {d.yaxis}
            </button>
            <button
              className={classes.btn + ' ' + classes.swatch}
              style={{ ...dimmed, backgroundColor: d.color }}
              title={d.visible ? 'Hide series' : 'Show series'}
              aria-label={`Show ${d.name}`}
              aria-pressed={d.visible}
              onClick={() => props.visibleCallback(i)}
            />
            <span className={classes.name} style={dimmed}>
              {d.name}
            </span>
          </div>
        );
      })}
    </div>
  );
};

export { MultilineLegend };
