import React, { useState, useEffect, useRef } from 'react';
import { connect } from 'src/store';
import { getPlotDims } from './plotdims';

import { getSeries } from 'src/sql';

import { HeatmapCanvas } from './charts/heatmapcanvas';

import { ChartWrapper } from './chartwrapper';

import {
  ControlsWrapper,
  ControlsContent,
  ColorControl,
  CopySave,
  SeriesSelect
} from './controls';

const HeatmapControl = props => {
  const plotContainer = useRef(null);

  const { viewID } = props;

  // Cross-pane linking: a linked heatmap honors hovers from other linked panes
  // (highlighting the matching day/hour cell) and broadcasts its own.
  const viewLinked = props.view.linked !== false;
  const { hoverTime, hoverSource } = props.linked;

  const { files, units, isLoadingFromFile } = props.session;
  const { paneDims, forcedTab, onForcedTabHandled } = props;
  const {
    seriesOptions,
    isLoading,
    loadedObj,
    selectedSeries,
    selectedSeriesLabel
  } = props.view;

  const seriesData = Object.values(loadedObj)[0] || [];
  const optionArray = Object.keys(seriesOptions);

  // local state

  const [minRange, setMinRange] = useState(0);
  const [maxRange, setMaxRange] = useState(0);
  const [minData, setMinData] = useState(0);
  const [maxData, setMaxData] = useState(0);
  const [reverseColor, setReverseColor] = useState(false);
  const [colorfunc, setColorfunc] = useState('interpolateViridis');
  const [activeTab, setActiveTab] = useState('tab-series');

  const controlsVisibleHeight = 225;
  const controlsHiddenHeight = 100;

  const [controlsHeight, setControlsHeight] = useState(controlsVisibleHeight);
  const [controlsVisible, setControlsVisible] = useState(true);

  const plotDims = getPlotDims(paneDims, controlsHeight);
  const toggleHideControlsTabs = () => {
    if (controlsVisible) {
      setControlsVisible(false);
      setControlsHeight(controlsHiddenHeight);
    } else {
      setControlsVisible(true);
      setControlsHeight(controlsVisibleHeight);
    }
  };

  const handleTabChange = tag => {
    if (tag == activeTab) {
      toggleHideControlsTabs();
    } else {
      setControlsVisible(true);
      setControlsHeight(controlsVisibleHeight);
      setActiveTab(tag);
    }
  };

  const getMaxMin = series => {
    const valkey = units == 'ip' ? 'value_ip' : 'value_si';
    let min = Math.min(...series.map(d => d[valkey]));
    let max = Math.max(...series.map(d => d[valkey]));
    return [min, max];
  };

  const seriesLoad = (key, label, viewID) => {
    props.actions.changeSelectedSeriesLabel(label, viewID);
    props.actions.changeSelectedSeries(key, viewID);
    props.actions.addKeyToQueue(key, viewID);
    getSeries(key).then(d => {
      props.actions.changeLoadedArray({ [key]: d }, viewID);
      props.actions.removeKeyFromQueue(key, viewID);
      props.actions.setLoadingFromFile(false);
      let [min, max] = getMaxMin(d);
      setMinRange(min);
      setMaxRange(max);
      setMinData(min);
      setMaxData(max);
    });
  };

  const handleSeriesSelect = (e, v) => {
    const selectedKey = seriesOptions[v];
    seriesLoad(selectedKey, v, viewID);
  };

  // Pane-header Options/Export buttons request a tab; open it + reveal controls.
  useEffect(() => {
    if (!forcedTab) return;
    setActiveTab(forcedTab);
    setControlsVisible(true);
    setControlsHeight(controlsVisibleHeight);
    onForcedTabHandled && onForcedTabHandled();
  }, [forcedTab]);

  useEffect(() => {
    if (isLoadingFromFile && selectedSeries.length > 0) {
      try {
        seriesLoad(selectedSeries, selectedSeriesLabel, viewID);
      } catch {
        console.warn('loading error', selectedSeries);
      }
    }
  }, [isLoadingFromFile]);

  useEffect(() => {
    let [min, max] = getMaxMin(seriesData);
    setMinRange(min);
    setMaxRange(max);
    setMinData(min);
    setMaxData(max);
  }, [units]);

  const handleRangeChange = v => {
    setMinRange(v[0]);
    setMaxRange(v[1]);
  };

  const handleColorScaleChange = e => {
    setColorfunc(e);
  };

  const handleReverseColorScale = e => {
    if (e.target.checked) {
      setReverseColor(true);
    } else {
      setReverseColor(false);
    }
  };
  return (
    <>
      <ChartWrapper plotContainer={plotContainer} isLoading={isLoading}>
        <HeatmapCanvas
          plotdims={plotDims}
          files={files}
          series={seriesData}
          units={units}
          colorfunc={colorfunc}
          minrange={minRange}
          maxrange={maxRange}
          reversecolor={reverseColor}
          viewID={viewID}
          hoverTime={viewLinked ? hoverTime : null}
          hoverSource={viewLinked ? hoverSource : null}
          onHoverMove={
            viewLinked ? t => props.actions.setHoverTime(t, viewID) : undefined
          }
          onHoverEnd={
            viewLinked ? () => props.actions.clearHoverTime() : undefined
          }
        />
      </ChartWrapper>
      <ControlsWrapper
        height={controlsHeight}
        activetab={activeTab}
        tabChangeCallback={handleTabChange}
        isVisible={controlsVisible}
        toggleHideCallback={toggleHideControlsTabs}
      >
        <ControlsContent tag="tab-series" tabname="Series">
          <SeriesSelect
            value={selectedSeriesLabel}
            seriesCallback={handleSeriesSelect}
            series={optionArray}
          />
        </ControlsContent>
        <ControlsContent tag="tab-options" tabname="Options">
          <ColorControl
            defaultRange={[minData, maxData]}
            colorScaleCallback={handleColorScaleChange}
            reverseCallback={handleReverseColorScale}
            rangeCallback={handleRangeChange}
          />
        </ControlsContent>
        <ControlsContent tag="tab-export" tabname="Export">
          <CopySave viewID={viewID} arraytype="single"></CopySave>
        </ControlsContent>
      </ControlsWrapper>
    </>
  );
};

const mapStateToProps = (state, ownProps) => {
  return {
    session: { ...state.session },
    view: { ...state.views[ownProps.viewID] },
    linked: { ...state.linked },
    actions: { ...state.actions }
  };
};

export default connect(mapStateToProps)(HeatmapControl);
