import React from 'react';
import { makeStyles } from '@material-ui/core/styles';
import { connect } from 'src/store';

const useStyles = makeStyles(
  {
    root: {
      flex: 'none',
      alignSelf: 'flex-end',
      // sits on the wordmark's baseline
      marginBottom: 20,
      marginLeft: -8,
      marginRight: 12,
      fontSize: 12,
      lineHeight: 1,
      color: 'var(--ink-dim)'
    }
  },
  { name: 'version' }
);

const Version = props => {
  const classes = useStyles();
  return <span className={classes.root}>{props.version}</span>;
};

const mapStateToProps = state => ({ version: state.session.version });

export default connect(mapStateToProps)(Version);
