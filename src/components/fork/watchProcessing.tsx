// fork: after large uploads are offloaded, show a progress bar while the server processes them,
// then a popup when they are ready (and refresh the file lists so they appear).
import { mutateFiles } from '@/components/file/actions';
import type { IncompleteFile } from '@/lib/db/models/incompleteFile';
import { fetchApi } from '@/lib/fetchApi';
import { Progress, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconFileCheck, IconFileXFilled } from '@tabler/icons-react';
import { processingSummary } from './processing';

const POLL_MS = 2000;

export async function watchProcessing(fileIds: string[]) {
  if (!fileIds.length) return;
  const id = `processing-${fileIds[0]}`;
  const label = fileIds.length > 1 ? `Processing ${fileIds.length} large files` : 'Processing large file';

  const show = (percent: number, done: number) => {
    const opts = {
      id,
      title: label,
      message: (
        <Stack gap={4}>
          <Text size='xs' c='dimmed'>
            {fileIds.length > 1 ? `${done}/${fileIds.length} done · ` : ''}
            {percent}%
          </Text>
          <Progress value={percent} animated size='sm' />
        </Stack>
      ),
      loading: true,
      autoClose: false as const,
      withCloseButton: true,
    };
    // update() is a no-op once the user closed it, which keeps it closed
    notifications.update(opts);
    return opts;
  };
  notifications.show(show(0, 0));

  for (;;) {
    await new Promise((r) => setTimeout(r, POLL_MS));
    const { data, error } = await fetchApi<IncompleteFile[]>('/api/user/files/incomplete');
    if (error || !data) continue; // shortcut: retries forever on errors, add a give-up limit if servers vanish mid-poll

    const summary = processingSummary(data, fileIds);
    if (!summary.finished) {
      show(summary.percent, summary.done);
      continue;
    }

    notifications.hide(id);
    mutateFiles();
    if (summary.failed.length) {
      notifications.show({
        title: 'Processing failed',
        message: summary.failed.join(', '),
        color: 'red',
        icon: <IconFileXFilled size='1rem' />,
        autoClose: false,
      });
    }
    if (summary.done) {
      notifications.show({
        title: 'Processing complete',
        message: summary.done > 1 ? `${summary.done} large files are ready` : 'Your large file is ready',
        color: 'green',
        icon: <IconFileCheck size='1rem' />,
        autoClose: 8000,
      });
    }
    return;
  }
}
