import React, { useState, Children, useRef, useEffect } from 'react';

import { Tabs, Tab, Button } from '@material-ui/core';
import { makeStyles } from '@material-ui/core/styles';

import ArrowDropDownIcon from '@material-ui/icons/ArrowDropDown';
import ArrowDropUpIcon from '@material-ui/icons/ArrowDropUp';

// Flat control strip. The MUI Tabs/Tab stay (they drive the tab callbacks) but
// are restyled flat: no Material slider indicator, an accent underline on the
// active tab.
const useStyles = makeStyles(
  {
    root: {
      paddingLeft: 24,
      transition: 'height 300ms',
      paddingRight: 24,
      width: '100%',
      marginTop: 0,
      paddingTop: 6,
      height: props => (props.height ? props.height : 100),
      background: 'var(--panel)',
      borderTop: '1px solid var(--hairline)',
      display: 'flex',
      flexDirection: 'column'
    },
    tabs: {
      minHeight: 0,
      // kill the Material sliding indicator; we draw our own underline per-tab
      '& .MuiTabs-indicator': { display: 'none' },
      '& .MuiTabs-flexContainer': { gap: '4px' }
    },
    header: {
      display: 'flex',
      alignItems: 'center',
      flex: 'none'
    },
    tab: {
      minWidth: 0,
      minHeight: 0,
      padding: '7px 10px',
      fontWeight: 500,
      borderBottom: '2px solid transparent',
      transition: 'color .12s, border-color .12s',
      opacity: 1
    },
    tabactive: {
      color: 'var(--ink) !important',
      borderBottomColor: 'var(--accent)'
    },
    tabinactive: {
      color: 'var(--ink-dim) !important',
      '&:hover': { color: 'var(--ink) !important' }
    },
    collapseBtn: {
      minWidth: 0,
      padding: '4px 6px',
      color: 'var(--ink-dim) !important',
      '&:hover': { color: 'var(--ink) !important', background: 'transparent' }
    },
    view: {
      width: '100%',
      maxWidth: '1000px',
      padding: '12px 0'
    },
    viewcontainer: { flex: 1, minHeight: 0, overflowY: 'auto' }
  },
  { name: 'controls-wrapper' }
);

const ControlsWrapper = props => {
  /*
  accepts a 'tabcontent' with 'tag as a prop',
  maps out 'tabs' and associated views.
  */

  const childprops = Children.toArray(props.children).map(p => p.props);
  const classes = useStyles(props);
  const valtabobj = {};
  childprops.forEach(o => (valtabobj[o.tabname] = o.tag));
  const activetab = props.activetab;

  const container = useRef(null);

  return (
    <div ref={container} className={classes.root}>
      <div className={classes.header}>
        <Tabs value={activetab} className={classes.tabs}>
          {childprops.map((t, i) => {
            return (
              <Tab
                disableRipple={true}
                key={i}
                className={
                  activetab == t.tag
                    ? classes.tab + ' ' + classes.tabactive
                    : classes.tab + ' ' + classes.tabinactive
                }
                label={t.tabname}
                value={t.tag}
                onClick={() => props.tabChangeCallback(t.tag)}
              />
            );
          })}
        </Tabs>
        {props.disableCollapse ? (
          ''
        ) : (
          <Button
            disableRipple={true}
            className={classes.collapseBtn}
            title={props.isVisible ? 'Hide controls' : 'Show controls'}
            aria-label={props.isVisible ? 'Hide controls' : 'Show controls'}
            aria-expanded={props.isVisible}
            onClick={() => props.toggleHideCallback()}
          >
            {props.isVisible ? <ArrowDropDownIcon /> : <ArrowDropUpIcon />}
          </Button>
        )}
      </div>
      <div className={classes.viewcontainer}>
        {childprops.map((t, i) => {
          return (
            <div
              key={i}
              className={classes.view}
              style={{
                display:
                  activetab === t.tag && props.isVisible ? 'block' : 'none'
              }}
            >
              {Children.toArray(props.children)[i]}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export { ControlsWrapper };
