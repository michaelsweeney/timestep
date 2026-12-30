const initialState = {
  1: {
    viewID: 1,
    label: 'View 1',
    timestepType: 'Hourly',
    chartType: 'Multiline',
    seriesOptions: [],
    selectedSeries: [],
    selectedSeriesLabel: null,
    isLoading: false,
    loadingQueue: {},
    loadedObj: {},
    // opted into cross-pane hover/zoom linking by default — comparison is the
    // point of having more than one pane; a pane can opt out from its header.
    linked: true
  }
};

// Fit a pane's selection to a new set of picker options (label -> key): relabel
// what is still on offer (SI/IP changes the labels) and drop what is not (the
// new interval may not report it), together with its loaded data. The selection
// is one key, a list of keys, or scatter's { X, Y, Z }.
function fitSelection(view, options) {
  const labels = new Map(Object.entries(options).map(([l, key]) => [key, l]));
  const { selectedSeries: selected, loadedObj } = view;

  if (Array.isArray(selected)) {
    if (selected.length === 0) return view;
    const kept = selected.filter(key => labels.has(key));
    return {
      ...view,
      selectedSeries: kept,
      selectedSeriesLabel: kept.map(key => labels.get(key)),
      loadedObj: keepSlots(loadedObj, slot => labels.has(slot))
    };
  }
  if (selected && typeof selected === 'object') {
    const fit = pick =>
      Object.fromEntries(
        Object.entries(selected).map(([axis, key]) => [
          axis,
          labels.has(key) ? pick(key) : null
        ])
      );
    return {
      ...view,
      selectedSeries: fit(key => key),
      selectedSeriesLabel: fit(key => labels.get(key)),
      loadedObj: keepSlots(loadedObj, axis => labels.has(selected[axis]))
    };
  }
  if (labels.has(selected)) {
    return { ...view, selectedSeriesLabel: labels.get(selected) };
  }
  return {
    ...view,
    selectedSeries: [],
    selectedSeriesLabel: null,
    loadedObj: {}
  };
}

// Returns the same object when nothing goes, so charts keyed on it don't redraw.
function keepSlots(loadedObj, keep) {
  const slots = Object.keys(loadedObj);
  const kept = slots.filter(keep);
  return kept.length === slots.length
    ? loadedObj
    : Object.fromEntries(kept.map(slot => [slot, loadedObj[slot]]));
}

// A series can finish loading after it was deselected or replaced.
function isStillSelected({ selectedSeries: selected }, slot, seriesKey) {
  if (Array.isArray(selected)) return selected.includes(slot);
  if (selected && typeof selected === 'object') {
    return selected[slot] === seriesKey;
  }
  return selected === slot;
}

// The keys belong to one interval, so nothing picked before still applies.
const withInterval = (view, timestepType) =>
  view.timestepType === timestepType
    ? view
    : {
        ...view,
        timestepType,
        seriesOptions: [],
        selectedSeries: [],
        selectedSeriesLabel: null,
        loadedObj: {}
      };

export default function viewReducer(state = initialState, action) {
  // a series can finish loading after its pane was closed
  if (action.viewID !== undefined && !state[action.viewID]) return state;

  switch (action.type) {
    case 'ADD_VIEW': {
      // A seed clones a source pane (same chart type, interval, selection and
      // already-loaded data) so "+ Split chart" yields a working copy. loadedObj
      // is shallow-copied so per-pane add/remove can't mutate the source. No
      // seed → the default blank pane (fresh load / session restore).
      const seed = action.seed;
      const config = seed
        ? {
            timestepType: seed.timestepType,
            chartType: seed.chartType,
            seriesOptions: seed.seriesOptions || [],
            selectedSeries: seed.selectedSeries,
            selectedSeriesLabel: seed.selectedSeriesLabel,
            loadedObj: { ...(seed.loadedObj || {}) },
            linked: seed.linked !== false
          }
        : {
            timestepType: 'Hourly',
            chartType: 'Heatmap',
            seriesOptions: [],
            selectedSeries: [],
            selectedSeriesLabel: null,
            loadedObj: {},
            linked: true
          };
      return {
        ...state,
        [action.payload]: {
          viewID: action.payload,
          label: `View ${action.payload}`,
          loadingQueue: {},
          isLoading: false,
          ...config
        }
      };
    }

    case 'RESET_VIEWS': {
      return {};
    }

    case 'REMOVE_VIEW': {
      let newstate = { ...state };
      delete newstate[action.payload];
      return {
        ...newstate
      };
    }

    case 'CHANGE_FILES': {
      return initialState;
    }

    case 'CHANGE_VIEW_LINKED':
      return {
        ...state,
        [action.viewID]: {
          ...state[action.viewID],
          linked: action.payload
        }
      };
    case 'CHANGE_VIEW_TYPE':
      return {
        ...state,
        [action.viewID]: {
          ...state[action.viewID],
          chartType: action.payload
        }
      };
    case 'CHANGE_TIMESTEP_TYPE':
      return {
        ...state,
        [action.viewID]: withInterval(state[action.viewID], action.payload)
      };
    case 'SET_GLOBAL_INTERVAL':
      return Object.fromEntries(
        Object.entries(state).map(([id, view]) => [
          id,
          withInterval(view, action.payload)
        ])
      );

    case 'CHANGE_SELECTED_SERIES':
      return {
        ...state,
        [action.viewID]: {
          ...state[action.viewID],
          selectedSeries: action.payload
        }
      };
    case 'CHANGE_SELECTED_SERIES_LABEL':
      return {
        ...state,
        [action.viewID]: {
          ...state[action.viewID],
          selectedSeriesLabel: action.payload
        }
      };
    case 'SET_SERIES_OPTIONS':
      return {
        ...state,
        [action.viewID]: {
          ...fitSelection(state[action.viewID], action.payload),
          seriesOptions: action.payload
        }
      };

    case 'ADD_KEY_TO_QUEUE': {
      /*
        catches unnecesary reloading of series if the 'key' is laready loaded. X/Y/Z is
        also excluded from this because scatters render keys as 'X' / 'Y' / 'Z' rather
        than by series key name
      */
      if (
        (action.key in state[action.viewID].loadingQueue ||
          action.key in state[action.viewID].loadedObj) &&
        action.key != 'X' &&
        action.key != 'Y' &&
        action.key != 'Z'
      ) {
        return {
          ...state
        };
      } else {
        const q = { ...state[action.viewID].loadingQueue };
        // counted: a scatter axis can be picked again before its first pick loads
        q[action.key] = (q[action.key] || 0) + 1;
        return {
          ...state,
          [action.viewID]: {
            ...state[action.viewID],
            isLoading: Object.values(q).length > 0 ? true : false,
            loadingQueue: q
          }
        };
      }
    }
    case 'REMOVE_KEY_FROM_QUEUE': {
      const q = { ...state[action.viewID].loadingQueue };
      if (q[action.key] > 1) q[action.key] -= 1;
      else delete q[action.key];
      return {
        ...state,
        [action.viewID]: {
          ...state[action.viewID],
          isLoading: Object.values(q).length > 0 ? true : false,
          loadingQueue: q
        }
      };
    }
    case 'ADD_TO_LOADED_ARRAY': {
      if (!isStillSelected(state[action.viewID], action.key, action.seriesKey)) {
        return state;
      }
      const q = { ...state[action.viewID].loadedObj };
      q[action.key] = action.payload;
      return {
        ...state,
        [action.viewID]: {
          ...state[action.viewID],
          loadedObj: q
        }
      };
    }

    case 'CHANGE_LOADED_ARRAY': {
      const [slot] = Object.keys(action.payload);
      if (slot && !isStillSelected(state[action.viewID], slot, slot)) {
        return state;
      }
      return {
        ...state,
        [action.viewID]: {
          ...state[action.viewID],
          loadedObj: action.payload
        }
      };
    }
    case 'REMOVE_FROM_LOADED_ARRAY': {
      const q = { ...state[action.viewID].loadedObj };
      delete q[action.key];
      return {
        ...state,
        [action.viewID]: {
          ...state[action.viewID],
          loadedObj: q
        }
      };
    }
    default:
      return state;
  }
}
