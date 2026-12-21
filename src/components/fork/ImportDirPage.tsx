// fork: admin page that imports everything in the server's manual uploads folder
import { Alert, Button, Code, List, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconFolderDown } from '@tabler/icons-react';
import { useState } from 'react';
import { mutateFiles } from '@/components/file/actions';
import { importDir } from './api';
import { promptForFolder } from './promptForFolder';

type Result = Awaited<ReturnType<typeof importDir>>;

export default function ImportDirPage() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const run = async () => {
    const folder = await promptForFolder({ title: 'Import into folder', confirmLabel: 'Import' });
    if (folder === null) return;

    setLoading(true);
    try {
      const res = await importDir(folder);
      setResult(res);
      mutateFiles();
      notifications.show({
        title: 'Import finished',
        message: `${res.imported.length} imported, ${res.skipped.length} skipped`,
        color: res.errors.length ? 'yellow' : 'green',
      });
    } catch (e) {
      notifications.show({ title: 'Import failed', message: (e as Error).message, color: 'red' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack maw={720}>
      <Title>Import Directory</Title>
      <Text>
        Copy files into the server&apos;s <Code>_manual_uploads</Code> folder (inside the uploads directory,
        or <Code>MANUAL_UPLOADS_DIR</Code>), then import them here. Imported originals are removed; files
        whose name is already taken are skipped and left in place.
      </Text>
      <Button leftSection={<IconFolderDown size='1rem' />} onClick={run} loading={loading} w='fit-content'>
        Import files
      </Button>

      {result && (
        <Stack gap='xs'>
          <Text size='sm' c='dimmed'>
            From <Code>{result.directory}</Code>
          </Text>
          {(
            [
              { label: 'Imported', items: result.imported, color: 'green' },
              { label: 'Skipped (name taken)', items: result.skipped, color: 'yellow' },
              { label: 'Errors', items: result.errors, color: 'red' },
            ] as const
          ).map(({ label, items, color }) =>
            items.length ? (
              <Alert key={label} title={`${label} (${items.length})`} color={color}>
                <List size='sm'>
                  {items.map((item) => (
                    <List.Item key={item}>{item}</List.Item>
                  ))}
                </List>
              </Alert>
            ) : null,
          )}
        </Stack>
      )}
    </Stack>
  );
}
