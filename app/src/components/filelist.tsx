import React, { useState, useEffect } from 'react';
import { makeStyles, createStyles } from '@material-ui/core/styles';
import {connect} from 'src/store';
import { getFileSummary, getDataQuality } from 'src/sql';
import type { FileDataQuality } from 'src/sql';

import {
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  MenuItem,
  Modal
} from '@material-ui/core';

function getModalStyle() {
  const pad = 50; // what does this do?
  return {
    top: `${pad}%`,
    left: `${pad}%`,
    transform: `translate(-${pad}%, -${pad}%)`
  };
}

const useStyles = makeStyles(
  createStyles({
    actions: { marginTop: 12, textAlign: 'right' },
    paper: {
      position: 'absolute',
      maxWidth: '90vw',
      maxHeight: '85vh',
      overflow: 'auto',
      backgroundColor: 'var(--panel)',
      color: 'var(--ink)',
      border: '1px solid var(--hairline)',
      borderRadius: 8,
      boxShadow: '0 12px 40px rgba(0, 0, 0, 0.5)',
      padding: '16px 32px 24px',
      fontFamily: 'var(--sans)'
    },
    table: {},
    title: {
      fontSize: 20,
      margin: '5px',
      textAlign: 'center',
      fontWeight: 500
    },
    dqSection: { marginTop: 18 },
    dqHeading: { fontSize: 14, fontWeight: 500, marginBottom: 6 },
    dqFile: { fontSize: 14, fontWeight: 500, marginTop: 10 },
    dqList: { margin: '2px 0 0 0', paddingLeft: 18 },
    dqOk: { fontSize: 14, color: 'var(--ok)' },
    dqWarn: { fontSize: 14, color: 'var(--warn)' },
    dqInfo: { fontSize: 14, color: 'var(--ink-dim)' },
    dqDetail: { fontSize: 12, color: 'var(--ink-dim)', fontStyle: 'italic' }
  }),
  {
    name: 'file-info'
  }
);

// Drop the directory; keep just the filename for display.
const baseName = (p: string) => p.replace(/\\/g, '/').split('/').pop() || p;

function FileList(props) {
  const { files, fileInfo, actions, closeMenu, forwardedRef, ...item } = props;
  const [modalStyle] = useState(getModalStyle);
  const [open, setOpen] = useState(false);
  const [dataQuality, setDataQuality] = useState<FileDataQuality[]>([]);
  const classes = useStyles();

  useEffect(() => {
    getFileSummary(files).then(f => {
      props.actions.changeFileInfo(f);
    });
    // Load-time fidelity warnings (cfm-default flows, name-guessed fluids,
    // SI-only units, …). Non-blocking — failures just leave the section empty.
    getDataQuality(files)
      .then(setDataQuality)
      .catch(() => setDataQuality([]));
  }, [files]);

  const handleClose = () => setOpen(false);

  useEffect(() => {
    if (fileInfo.length > 0) {
      setOpen(true);
    }
  }, [fileInfo]);

  return (
    <>
      <MenuItem
        {...item}
        ref={forwardedRef}
        disableRipple={true}
        onClick={() => {
          closeMenu();
          setOpen(true);
        }}
      >
        File info
      </MenuItem>
      <Modal open={open} onClose={handleClose}>
        <div style={modalStyle} className={classes.paper}>
          <div className={classes.title}>Loaded files</div>
          <TableContainer component={Paper}>
            <Table className={classes.table}>
              <TableHead>
                <TableRow>
                  <TableCell>File name</TableCell>
                  <TableCell>Timestamp</TableCell>
                  <TableCell>Timesteps per hour</TableCell>
                  <TableCell>EnergyPlus version</TableCell>
                  <TableCell>Report count</TableCell>
                  <TableCell>BND loaded</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {fileInfo.map(f => (
                  <TableRow key={f.filename}>
                    <TableCell>{f.filename}</TableCell>
                    <TableCell>{f.timestamp}</TableCell>
                    <TableCell>{f.timesteps}</TableCell>
                    <TableCell>
                      {
                        f.version
                          .replace('EnergyPlus, Version ', '')
                          .split('-')[0]
                      }
                    </TableCell>
                    <TableCell>{f.numreports}</TableCell>
                    <TableCell>{f.bndexists ? 'Yes' : 'No'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          {dataQuality.length > 0 && (
            <div className={classes.dqSection}>
              <div className={classes.dqHeading}>Data quality</div>
              {dataQuality.map(fq => (
                <div key={fq.filename}>
                  <div className={classes.dqFile}>{baseName(fq.filename)}</div>
                  {fq.warnings.length === 0 ? (
                    <div className={classes.dqOk}>✓ No issues detected</div>
                  ) : (
                    <ul className={classes.dqList}>
                      {fq.warnings.map((w, i) => (
                        <li
                          key={i}
                          className={
                            w.severity === 'warning' ? classes.dqWarn : classes.dqInfo
                          }
                        >
                          {w.message}
                          {w.detail && (
                            <div className={classes.dqDetail}>{w.detail}</div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          )}
          <div className={classes.actions}>
            <Button onClick={handleClose}>Close</Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

const mapStateToProps = state => {
  return {
    files: state.session.files,
    fileInfo: state.session.fileInfo
  };
};

const ConnectedFileList = connect(mapStateToProps)(FileList);

export default React.forwardRef<any, any>((props, ref) => (
  <ConnectedFileList {...props} forwardedRef={ref} />
));
