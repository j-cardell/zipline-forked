// fork: modal asking which folder something should go into
import { useFolders } from '@/lib/client/hooks/useFolders';
import { buildFolderHierarchy } from '@/lib/folderHierarchy';
import { Button, Group, Select, Stack } from '@mantine/core';
import { modals } from '@mantine/modals';
import { useMemo, useState } from 'react';

const ROOT = '__root__';

function FolderPicker({
  onDone,
  confirmLabel,
  allowRoot,
}: {
  onDone: (folderId: string | null | undefined) => void;
  confirmLabel: string;
  allowRoot: boolean;
}) {
  const { data: folders } = useFolders();
  const [value, setValue] = useState<string | null>(allowRoot ? ROOT : null);
  const options = useMemo(
    () => [
      ...(allowRoot ? [{ value: ROOT, label: 'No folder' }] : []),
      ...buildFolderHierarchy(folders ?? []).map((f) => ({ value: f.id, label: f.path })),
    ],
    [folders, allowRoot],
  );

  return (
    <Stack>
      <Select
        data={options}
        value={value}
        onChange={setValue}
        searchable

        placeholder='Folder'
      />
      <Group justify='right'>
        <Button variant='default' onClick={() => onDone(null)}>
          Cancel
        </Button>
        <Button data-autofocus disabled={!value} onClick={() => onDone(value === ROOT ? undefined : value!)}>
          {confirmLabel}
        </Button>
      </Group>
    </Stack>
  );
}

/** resolves to a folder id, undefined for "no folder", or null when cancelled */
export function promptForFolder({
  title = 'Choose a folder',
  confirmLabel = 'Select',
  allowRoot = true,
} = {}): Promise<string | null | undefined> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value: string | null | undefined) => {
      if (settled) return;
      settled = true;
      resolve(value);
      modals.close(id);
    };

    const id = modals.open({
      title,
      centered: true,
      onClose: () => done(null),
      children: <FolderPicker onDone={done} confirmLabel={confirmLabel} allowRoot={allowRoot} />,
    });
  });
}
