import React from 'react';
import { store } from 'src/store';
import { MenuItem } from '@material-ui/core';

const SaveSession = React.forwardRef<any, any>(({ closeMenu, ...item }, ref) => {
  const handleSave = async () => {
    const { session, views } = store.getState();

    let formatstr = JSON.stringify({ session, views });

    let options = {
      title: 'Save session',
      buttonLabel: 'Save session',
      filters: [{ name: 'tss', extensions: ['tss'] }]
    };
    const f = await window.api.dialog.saveFile(options);
    if (f.canceled || !f.filePath) return;
    let path = f.filePath;
    if (path.split('.')[1] != 'tss') {
      path = path + '.tss';
    }
    try {
      await window.api.fs.writeText(path, formatstr);
    } catch (err) {
      console.log(err);
    }
  };

  return (
    <MenuItem
      {...item}
      ref={ref}
      disableRipple={true}
      onClick={() => {
        closeMenu();
        handleSave();
      }}
    >
      Save session
    </MenuItem>
  );
});

export default SaveSession;
