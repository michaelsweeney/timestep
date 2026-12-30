import { alignSeries } from '../alignseries';
import React, { useState, useEffect } from 'react';
import { getSeriesKeys } from 'src/sql';

import { timeFormat } from 'd3';
import AssignmentIcon from '@material-ui/icons/Assignment';

import SaveAltIcon from '@material-ui/icons/SaveAlt';
import { makeStyles } from '@material-ui/core/styles';
import { Button, Tooltip } from '@material-ui/core';
import { connect, store } from 'src/store';

const useStyles = makeStyles(
  {
    root: {
      paddingLeft: 20,
      paddingRight: 20
    },
    hint: {
      marginLeft: 12,
      fontSize: 14,
      color: 'var(--ink-dim)'
    }
  },
  {
    name: 'copy-save-container'
  }
);

const CopySave = props => {
  const classes = useStyles();

  const { viewID, arraytype, hasData } = props;

  const pullState = store => {
    const stateCopy = store.getState();
    const units = stateCopy.session.units;
    const files = stateCopy.session.files;
    const array = Object.values<any[]>(
      stateCopy.views[viewID].loadedObj
    ).filter(rows => rows.length > 0);
    const valkey = units == 'ip' ? 'value_ip' : 'value_si';
    const ismulti = files.length > 1 ? true : false;
    const titlekey = getSeriesKeys(units, files).name;
    const timeparsestr = '%d %b %H:%M';

    return {
      units,
      files,
      array,
      ismulti,
      titlekey,
      timeparsestr,
      valkey
    };
  };

  const handleFormat = () => {
    const {
      units,
      files,
      array,
      ismulti,
      titlekey,
      timeparsestr,
      valkey
    } = pullState(store);
    let formatted;
    if (arraytype == 'single') {
      formatted = reformatSingleObject(array[0]);
    }
    if (arraytype == 'scatter') {
      formatted = reformatMultiObject(array);
    }
    if (arraytype == 'multi') {
      formatted = reformatMultiObject(array);
    }
    let formatstr = objectArrayToCsvString(formatted);
    return formatstr;
  };

  const handleCopy = () => {
    checkMultipleFiles();
    let formatstr = handleFormat();
    window.api.clipboard.writeText(formatstr);
  };
  const handleSave = async () => {
    checkMultipleFiles();
    let formatstr = handleFormat();

    let options = {
      title: 'Save to CSV',
      buttonLabel: 'Save to CSV',
      filters: [{ name: 'csv', extensions: ['csv'] }]
    };
    const f = await window.api.dialog.saveFile(options);
    if (f.canceled || !f.filePath) return;
    let path = f.filePath;
    if (!/\.csv$/i.test(path)) {
      path = path + '.csv';
    }
    try {
      await window.api.fs.writeText(path, formatstr);
    } catch (err) {
      console.log(err);
    }
  };

  const checkMultipleFiles = () => {
    const { files } = pullState(store);
    if (files.length > 1) {
      store.dispatch({
        type: 'SET_NOTIFICATION',
        payload:
          'Copy/Paste operations may produce unexpected output when multiple files have been loaded.'
      });
    }
  };

  function reformatMultiObject(objarray) {
    const { titlekey, timeparsestr, valkey } = pullState(store);

    // multiple series, single file i.e. guaranteed single timestep
    let formatarray = [['Time']];

    objarray.forEach(arr => {
      // push column names
      formatarray[0].push(arr[0][titlekey].replace(/,/g, '_'));
    });

    alignSeries<any>(objarray).forEach(({ time, rows }) => {
      formatarray.push([
        timeFormat(timeparsestr)(time),
        ...rows.map(row => (row ? row[valkey] : ''))
      ]);
    });
    return formatarray;
  }

  function reformatSingleObject(objarray) {
    const { titlekey, timeparsestr, valkey } = pullState(store);
    // single series, single file
    let formatarray = [
      ['Time', objarray[0] ? objarray[0][titlekey].replace(/,/g, '_') : '']
    ];
    objarray.forEach(d => {
      formatarray.push([timeFormat(timeparsestr)(d['time']), d[valkey]]);
    });
    return formatarray;
  }

  function objectArrayToCsvString(objarray) {
    return objarray.map(obj => Object.values(obj).join(',')).join('\n');
  }

  return (
    <div className={classes.root}>
      <Tooltip
        disableFocusListener
        disableTouchListener
        title="Copy to clipboard"
      >
        <span>
          <Button
            variant="outlined"
            color="primary"
            onClick={handleCopy}
            disableRipple={true}
            disabled={!hasData}
            data-export=""
          >
            <AssignmentIcon />
          </Button>
        </span>
      </Tooltip>
      <Tooltip disableFocusListener disableTouchListener title="Save to CSV">
        <span>
          <Button
            variant="outlined"
            color="primary"
            onClick={handleSave}
            disableRipple={true}
            disabled={!hasData}
            data-export=""
          >
            <SaveAltIcon />
          </Button>
        </span>
      </Tooltip>
      {!hasData && (
        <span className={classes.hint}>Select a series to export it.</span>
      )}
    </div>
  );
};

const mapStateToProps = (state, { viewID }) => ({
  hasData: Object.values(state.views[viewID].loadedObj).some(
    (series: any[]) => series.length > 0
  )
});

const ConnectedCopySave = connect(mapStateToProps)(CopySave);
export { ConnectedCopySave as CopySave };
