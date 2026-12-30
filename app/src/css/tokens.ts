// Single source of truth for the bnd-viz-style design tokens.
//
// The CSS variables in app.global.css are the *runtime* source for plain
// elements + the d3 charts; this module mirrors the same values so the retained
// MUI primitives (Autocomplete, Slider, Dialog/Menu/Switch) can be themed off
// the identical palette. Keep the two in sync.
//
// Two sets: dark (default) and light. Accent is timestep's cool blue #5b9efc
// (contrasting bnd-viz's amber).
//
// Text is Roboto everywhere, sentence case, normal letter spacing, weights
// 400/500 (700 for the landing title and emphasis), in five sizes:
//   12 secondary labels, chart ticks, hints   14 controls, menus, tables, hover
//   16 chart titles, landing text             20 dialog and empty-pane headings
//   28 landing title
// Colors: --ink for values and active labels, --ink-dim for secondary text.
// --ink-faint is too light to read; it is for disabled controls only.

export type ThemeName = 'light' | 'dark';

export interface Tokens {
  bg: string;
  panel: string;
  panel2: string;
  hairline: string;
  hairline2: string;
  ink: string;
  inkDim: string;
  inkFaint: string;
  accent: string;
  accentDim: string;
  track: string;
}

export const SANS = "'Roboto', system-ui, -apple-system, sans-serif";

// bnd-viz dark values as the base; accent = the original timestep indigo
// (Indigo 400 on dark for contrast, Indigo 500 on light). Keep in sync with
// app.global.css.
export const DARK: Tokens = {
  bg: '#0b0e13',
  panel: '#10141b',
  panel2: '#141923',
  hairline: '#232b38',
  hairline2: '#2d3848',
  ink: '#c7d3e4',
  inkDim: '#7c8aa0',
  inkFaint: '#4d5a6e',
  accent: '#5c6bc0',
  accentDim: '#3949ab',
  track: '#1c2430'
};

export const LIGHT: Tokens = {
  bg: '#eef1f5',
  panel: '#f7f9fb',
  panel2: '#ffffff',
  hairline: '#d8dee6',
  hairline2: '#c2ccd9',
  ink: '#2a3442',
  inkDim: '#5d6b7e',
  inkFaint: '#97a3b4',
  accent: '#3f51b5',
  accentDim: '#9fa8da',
  track: '#d4dbe5'
};

export const tokensFor = (t: ThemeName): Tokens => (t === 'light' ? LIGHT : DARK);
