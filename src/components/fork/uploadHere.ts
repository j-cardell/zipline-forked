// fork: drag-drop / paste uploads stay on the current page. They go into the folder on screen, or ask for a
// folder when no file list is visible, then refresh file lists so the upload shows up.
import { mutateFiles } from '@/components/file/actions';
import { useUploadOptionsStore } from '@/lib/client/store/uploadOptions';
import { useCurrentFolder } from './currentFolder';
import { promptForFolder } from './promptForFolder';

export async function uploadHere(
  files: File[],
  setFiles: (update: (prev: File[]) => File[]) => void,
  upload: (files: File[]) => Promise<void>,
) {
  const { showing, folderId } = useCurrentFolder.getState();
  const target = showing
    ? folderId
    : await promptForFolder({ title: 'Upload to folder', confirmLabel: 'Upload' });
  if (target === null && !showing) return; // cancelled

  // upload() reads the folder from the ephemeral upload options when it is called
  useUploadOptionsStore.getState().setEphemeral('folderId', target ?? null);
  setFiles((prev) => [...files, ...prev]);
  await upload(files);
  mutateFiles();
}
