import React from 'react';
import { makeStyles } from '@material-ui/core/styles';
import TuneIcon from '@material-ui/icons/Tune';
import SaveAltIcon from '@material-ui/icons/SaveAlt';
import LinkIcon from '@material-ui/icons/Link';
import LinkOffIcon from '@material-ui/icons/LinkOff';
import CloseIcon from '@material-ui/icons/Close';
import { connect } from 'src/store';
import { INTERVALS, intervalLabel } from './intervals';

// Per-pane header — the single place a pane's chart is configured:
//   Pane N  [chart-type ▾] [interval ▾]            [Options] [Export]
// Chart-type + interval are per-view and dispatch on this pane's viewID; the
// pane's series/options/export live in its own bottom strip. Flat token-styled
// native selects so they don't read as Material.
const CHART_TYPES = ['Heatmap', 'Multiline', 'Scatter', 'Histogram', 'Statistics'];

// The charts that can be linked, and what a link does for each.
const LINKS = {
  Multiline: 'hover and zoom are shared with',
  Heatmap: 'hover is shared with'
};

export const PANE_HEADER_HEIGHT = 34;

const useStyles = makeStyles(
  {
    head: {
      flex: 'none',
      height: PANE_HEADER_HEIGHT,
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      padding: '0 12px',
      boxSizing: 'border-box',
      borderBottom: '1px solid var(--hairline)',
      background: 'var(--panel)'
    },
    label: {
      fontFamily: 'var(--sans)',
      fontWeight: 500,
      fontSize: 12,
      lineHeight: 1,
      color: 'var(--ink-dim)',
      whiteSpace: 'nowrap',
      flex: 'none'
    },
    // Flat token-styled native selects.
    select: {
      appearance: 'none',
      cursor: 'pointer',
      background: 'var(--panel-2)',
      color: 'var(--ink)',
      border: '1px solid var(--hairline-2)',
      borderRadius: 4,
      fontFamily: 'var(--sans)',
      fontWeight: 500,
      fontSize: 14,
      lineHeight: '24px',
      height: 26,
      padding: '0 22px 0 8px',
      // chevron drawn with a background gradient so we don't ship an icon
      backgroundImage:
        'linear-gradient(45deg, transparent 50%, var(--ink-dim) 50%), linear-gradient(135deg, var(--ink-dim) 50%, transparent 50%)',
      backgroundPosition:
        'calc(100% - 12px) calc(50% - 1px), calc(100% - 8px) calc(50% - 1px)',
      backgroundSize: '4px 4px, 4px 4px',
      backgroundRepeat: 'no-repeat',
      transition: 'border-color .12s',
      '&:hover': { borderColor: 'var(--accent)' },
      '&:focus': { outline: 'none', borderColor: 'var(--accent)' }
    },
    // gives way first in a narrow pane
    intervalSelect: { minWidth: 0, textOverflow: 'ellipsis' },
    tools: { marginLeft: 'auto', display: 'flex', gap: '4px', flex: 'none' },
    iconbtn: {
      appearance: 'none',
      cursor: 'pointer',
      width: 26,
      height: 26,
      borderRadius: 4,
      border: '1px solid transparent',
      background: 'transparent',
      color: 'var(--ink-dim)',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      transition: 'color .12s, border-color .12s',
      '&:hover': {
        color: 'var(--ink)',
        borderColor: 'var(--hairline-2)'
      }
    },
    // link toggle when active — accent so a linked pane reads at a glance
    linkOn: {
      color: 'var(--accent)',
      '&:hover': { color: 'var(--accent)', borderColor: 'var(--accent)' }
    },
    // close affordance reads red on hover so it's clearly destructive
    closeBtn: {
      '&:hover': {
        color: 'var(--brand-red)',
        borderColor: 'var(--brand-red)'
      }
    }
  },
  { name: 'pane-header' }
);

const PaneHeader = props => {
  const classes = useStyles();
  const {
    paneIndex,
    viewID,
    chartType,
    timestepType,
    linked,
    multiPane,
    intervalCounts,
    viewArray,
    activeViewID,
    onOptions,
    onExport
  } = props;

  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  // Switching chart type normally resets the pane's series/loaded data, because
  // the chart types consume different selection shapes (Multiline = array,
  // Scatter = x/y/z, Heatmap/Histogram = a single key). The exception:
  // Heatmap and Histogram share an identical single-series shape, so toggling
  // between those two keeps the selection — view a variable as a heatmap, flip
  // to its histogram, and back, without re-picking it.
  const SINGLE_SERIES = ['Heatmap', 'Histogram'];
  const handleChartType = e => {
    const next = e.target.value;
    const sameShape =
      SINGLE_SERIES.includes(chartType) && SINGLE_SERIES.includes(next);
    if (!sameShape) {
      props.actions.changeSelectedSeries([], viewID);
      props.actions.changeSelectedSeriesLabel(null, viewID);
      props.actions.changeLoadedArray({}, viewID);
    }
    props.actions.changeChartType(next, viewID);
  };

  const handleInterval = e => {
    props.actions.changeTimestepType(e.target.value, viewID);
  };

  // default (undefined, e.g. a session saved before linking existed) reads as
  // linked — same interpretation the chart uses, so icon and behavior agree.
  const isLinked = linked !== false;
  const toggleLinked = () =>
    props.actions.changeViewLinked(!isLinked, viewID);

  // Closing the active pane hands focus to a surviving one before removal so the
  // focus ring / "+ Split chart" seed never point at a deleted view.
  const handleRemove = () => {
    if (viewID === activeViewID) {
      const survivor = (viewArray || []).find(v => v !== viewID);
      if (survivor != null) props.actions.setActiveView(survivor);
    }
    props.actions.removeView(viewID);
  };

  return (
    <div className={classes.head} onClick={e => e.stopPropagation()}>
      <span className={classes.label}>Pane {paneIndex + 1}</span>
      <select
        className={classes.select}
        value={chartType}
        onChange={handleChartType}
        title="Chart type"
      >
        {CHART_TYPES.map(t => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
      <select
        className={classes.select + ' ' + classes.intervalSelect}
        value={timestepType}
        onChange={handleInterval}
        title="Interval"
      >
        {INTERVALS.map(t => (
          <option key={t} value={t} disabled={intervalCounts[t] === 0}>
            {intervalLabel(t, intervalCounts)}
          </option>
        ))}
      </select>
      <div className={classes.tools}>
        {multiPane && LINKS[chartType] && (
          <button
            className={classes.iconbtn + (isLinked ? ' ' + classes.linkOn : '')}
            title={
              isLinked
                ? `Linked: ${LINKS[chartType]} other linked panes`
                : 'Not linked to other panes'
            }
            onClick={stop(toggleLinked)}
          >
            {isLinked ? (
              <LinkIcon style={{ fontSize: 16 }} />
            ) : (
              <LinkOffIcon style={{ fontSize: 16 }} />
            )}
          </button>
        )}
        {chartType !== 'Statistics' && (
          <button
            className={classes.iconbtn}
            title="Options"
            onClick={stop(onOptions)}
          >
            <TuneIcon style={{ fontSize: 16 }} />
          </button>
        )}
        <button
          className={classes.iconbtn}
          title="Export / copy"
          onClick={stop(onExport)}
        >
          <SaveAltIcon style={{ fontSize: 16 }} />
        </button>
        {multiPane && (
          <button
            className={classes.iconbtn + ' ' + classes.closeBtn}
            title="Close pane"
            onClick={stop(handleRemove)}
          >
            <CloseIcon style={{ fontSize: 16 }} />
          </button>
        )}
      </div>
    </div>
  );
};

const mapStateToProps = (state, ownProps) => {
  const view = state.views[ownProps.viewID];
  return {
    chartType: view.chartType,
    timestepType: view.timestepType,
    linked: view.linked,
    intervalCounts: state.session.intervalCounts,
    viewArray: state.session.viewArray,
    activeViewID: state.session.activeViewID
  };
};

export default connect(mapStateToProps)(PaneHeader);
