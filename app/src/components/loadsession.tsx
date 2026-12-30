import React, { useState, useEffect } from 'react';
import { connect } from 'src/store';

import { MenuItem } from '@material-ui/core';

import { getSeries, getFileSummary } from 'src/sql';

const LoadSession = props => {
  const { actions, closeMenu, forwardedRef, ...item } = props;
  const [isActive, setIsActive] = useState('inactive');

  const handleFileChange = async f => {
    const data = await window.api.fs.readText(f[0]);
    let loadobj = JSON.parse(data);

    const { activeViewID, files, intervalDefault, units } = loadobj.session;
    const { views } = loadobj;

    // the panes load their series when this turns true below
    props.actions.setLoadingFromFile(false);
    // reset views first
    props.actions.resetViews();
    props.actions.changeFiles(files);
    props.actions.changeUnits(units);
    if (intervalDefault) {
      props.actions.setGlobalInterval(intervalDefault);
    }

    Object.values(views).forEach(view => {
      let {
        viewID,
        timestepType,
        selectedSeries,
        selectedSeriesLabel,
        chartType
      } = view;

      props.actions.addView(viewID);
      props.actions.changeTimestepType(timestepType, viewID);
      props.actions.changeChartType(chartType, viewID);
      props.actions.changeSelectedSeries(selectedSeries, viewID);
      props.actions.changeSelectedSeriesLabel(selectedSeriesLabel, viewID);
    });
    props.actions.setActiveView(activeViewID);
    props.actions.setLoadingFromFile(true);
  };

  const openDialog = () => {
    window.api.dialog
      .openFiles({
        filters: [
          { name: 'Timestep Sessions', extensions: ['tss'] },
          { name: 'All Files', extensions: ['*'] }
        ],
        properties: ['openFile']
      })
      .then(d => {
        if (!d.canceled) handleFileChange(d.filePaths);
      });
  };

  const handleDragEnter = e => {
    let event = e as Event;
    event.stopPropagation();
    event.preventDefault();
  };
  const handleDragOver = e => {
    let event = e as Event;
    event.stopPropagation();
    event.preventDefault();
    setIsActive('active');
  };
  const handleDragLeave = e => {
    let event = e as Event;
    event.stopPropagation();
    event.preventDefault();
    setIsActive('inactive');
  };
  const handleDrop = e => {
    let files = Object.values(e.dataTransfer.files).map(f =>
      window.api.getPathForFile(f as File)
    );

    // handle error alert for non-sql files
    let errflag = false;
    files.forEach(f => {
      if (f.split('.')[1] != 'tss') {
        errflag = true;
      }
    });

    if (!errflag) {
      handleFileChange(files);
      setIsActive('inactive');
    } else {
      props.actions.setNotification(
        'File loading error: only valid Timestep Session files allowed.'
      );
      setIsActive('inactive');
    }
  };

  return (
    <MenuItem
      {...item}
      ref={forwardedRef}
      disableRipple={true}
      selected={isActive == 'active'}
      onClick={() => {
        closeMenu();
        openDialog();
      }}
      onDragEnter={handleDragEnter}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
    >
      Load session
    </MenuItem>
  );
};

const ConnectedLoadSession = connect(() => ({}))(LoadSession);

export default React.forwardRef<any, any>((props, ref) => (
  <ConnectedLoadSession {...props} forwardedRef={ref} />
));
