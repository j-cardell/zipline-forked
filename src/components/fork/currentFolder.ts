// fork: the folder the visible file list is showing, so drop/paste uploads land there without asking
import { useEffect } from 'react';
import { create } from 'zustand';

export const useCurrentFolder = create<{ showing: boolean; folderId: string | null }>(() => ({
  showing: false,
  folderId: null,
}));

/** call from a page that lists files; uploads while it is mounted go to `folderId` (null = no folder) */
export function useShowFolder(folderId: string | null) {
  useEffect(() => {
    useCurrentFolder.setState({ showing: true, folderId });
    return () => useCurrentFolder.setState({ showing: false, folderId: null });
  }, [folderId]);
}
