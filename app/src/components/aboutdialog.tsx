import React from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Typography,
  Link
} from '@material-ui/core';
import { connect } from 'src/store';

const REPO = 'https://github.com/michaelsweeney/timestep';
const openUrl = (url: string) => window.api.shell.openExternal(url);

const AboutDialog = props => {
  const { open, onClose, version } = props;

  const ext = (url: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    openUrl(url);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>About Timestep</DialogTitle>
      <DialogContent>
        <Typography variant="subtitle2" gutterBottom>
          {version}
        </Typography>
        <Typography variant="body2" gutterBottom>
          A fast EnergyPlus time series visualization tool — load a .sql or .eso
          output and explore it interactively, no re-run needed.
        </Typography>
        <Typography variant="body2" component="div" style={{ marginTop: 8 }}>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            <li>Loads .sql and raw .eso output (cached conversion, no re-run)</li>
            <li>Multiline, heatmap, histogram, scatter, and statistics</li>
            <li>Multiple files side by side; split panes with linked hover &amp; zoom</li>
            <li>SI/IP units with honest labels and load-time data-quality warnings</li>
            <li>CSV/clipboard export; save &amp; restore sessions</li>
          </ul>
        </Typography>
        <Typography variant="body2" component="div" style={{ marginTop: 12 }}>
          <Link href="#" style={{ color: 'var(--link)' }} onClick={ext(REPO)}>
            GitHub repository
          </Link>
          <br />
          <Link href="#" style={{ color: 'var(--link)' }} onClick={ext(`${REPO}/issues`)}>
            Report an issue
          </Link>
          <br />
          <Link href="#" style={{ color: 'var(--link)' }} onClick={ext(`${REPO}/releases/latest`)}>
            Latest release
          </Link>
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
};

const mapState = state => ({ version: state.session.version });
export default connect(mapState)(AboutDialog);
