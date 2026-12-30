import { PANE_HEADER_HEIGHT } from '../paneheader';

// Shared plot-dimension math for the chart controls. Each pane measures itself
// (see PaneFrame) and passes its box as `paneDims`; the chart gets what the pane
// header and the controls tray leave. Keeping this in one place means the five
// controls can't drift apart.
export interface Dims {
  width: number;
  height: number;
}

export const getPlotDims = (
  paneDims: Dims | undefined,
  controlsHeight: number
): Dims => ({
  width: Math.max(paneDims?.width ?? 0, 200),
  height: Math.max(
    (paneDims?.height ?? 0) - PANE_HEADER_HEIGHT - controlsHeight,
    200
  )
});
