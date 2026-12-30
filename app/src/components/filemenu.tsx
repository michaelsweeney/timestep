import React from 'react';

import { makeStyles } from '@material-ui/core/styles';
import { Menu } from '@material-ui/core';
import FileList from './filelist';
import FileHandler from './filehandler';
import SaveSession from './savesession';
import LoadSession from './loadsession';
import { connect } from 'src/store';

// Flat "Files (N)" topbar chip (replaces the MUI contained "FILES" button) that
// opens the same menu: load files, file list / data-quality, save/load session.
const useStyles = makeStyles(
  {
    root: { display: 'inline-flex', flex: 'none' },
    btn: {
      appearance: 'none',
      cursor: 'pointer',
      display: 'inline-flex',
      alignItems: 'center',
      gap: '8px',
      height: 40,
      boxSizing: 'border-box',
      borderRadius: 5,
      border: '1px solid var(--hairline-2)',
      background: 'var(--panel-2)',
      color: 'var(--ink)',
      fontFamily: 'var(--sans)',
      fontWeight: 500,
      fontSize: 14,
      lineHeight: 1,
      padding: '0 16px',
      transition: 'color .15s, border-color .15s',
      '&:hover': { borderColor: 'var(--accent)' }
    },
    menuPaper: {
      background: 'var(--panel-2)',
      border: '1px solid var(--hairline-2)',
      borderRadius: 6,
      color: 'var(--ink)'
    }
  },
  { name: 'file-menu' }
);

const FileMenu = props => {
  const classes = useStyles();
  const { fileCount } = props;
  const [anchorEl, setAnchorEl] = React.useState<null | HTMLElement>(null);

  const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
    setAnchorEl(event.currentTarget);
  };

  const handleClose = () => {
    setAnchorEl(null);
  };
  return (
    <div className={classes.root}>
      <button
        className={classes.btn}
        aria-controls="file-menu"
        aria-haspopup="true"
        onClick={handleClick}
      >
        <span style={{ fontSize: 17, lineHeight: 1, position: 'relative', top: -1 }}>
          ⊞
        </span>
        {fileCount > 0 ? `Files (${fileCount})` : 'Files'}
      </button>
      <Menu
        id="file-menu"
        anchorEl={anchorEl}
        keepMounted
        open={Boolean(anchorEl)}
        onClose={handleClose}
        PaperProps={{ className: classes.menuPaper }}
      >
        <FileHandler closeMenu={handleClose} />
        <FileList closeMenu={handleClose} />
        <SaveSession closeMenu={handleClose} />
        <LoadSession closeMenu={handleClose} />
      </Menu>
    </div>
  );
};

const mapStateToProps = state => ({ fileCount: state.session.files.length });

export default connect(mapStateToProps)(FileMenu);
