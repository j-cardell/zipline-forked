// fork: create, copy and revoke share links for one file
import type { File } from '@/lib/db/models/file';
import {
  ActionIcon,
  Button,
  CopyButton,
  Group,
  NumberInput,
  Stack,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core';
import { modals } from '@mantine/modals';
import { DateTimePicker } from '@mantine/dates';
import { notifications } from '@mantine/notifications';
import { IconCheck, IconCopy, IconTrash } from '@tabler/icons-react';
import { useEffect, useState } from 'react';
import { createFileShare, listFileShares, revokeShare, type Share } from './api';

const fail = (e: unknown) =>
  notifications.show({ title: 'Share error', message: (e as Error).message, color: 'red' });

export function ShareLink({ share, onRevoke }: { share: Share; onRevoke: () => void }) {
  return (
    <Group wrap='nowrap' gap='xs'>
      <TextInput
        value={share.url}
        readOnly
        size='xs'
        style={{ flex: 1 }}
        onFocus={(e) => e.currentTarget.select()}
      />
      <CopyButton value={share.url}>
        {({ copied, copy }) => (
          <Tooltip label={copied ? 'Copied' : 'Copy'}>
            <ActionIcon
              variant='light'
              color={copied ? 'teal' : undefined}
              onClick={copy}
              aria-label='Copy link'
            >
              {copied ? <IconCheck size='1rem' /> : <IconCopy size='1rem' />}
            </ActionIcon>
          </Tooltip>
        )}
      </CopyButton>
      <Tooltip label='Revoke'>
        <ActionIcon
          variant='light'
          color='red'
          aria-label='Revoke link'
          onClick={() => revokeShare(share.id).then(onRevoke, fail)}
        >
          <IconTrash size='1rem' />
        </ActionIcon>
      </Tooltip>
    </Group>
  );
}

export function shareSummary(share: Pick<Share, 'views' | 'maxViews' | 'expiresAt'>) {
  return [
    `${share.views}${share.maxViews ? `/${share.maxViews}` : ''} views`,
    share.expiresAt && `expires ${new Date(share.expiresAt).toLocaleString()}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function ShareFile({ file }: { file: File }) {
  const [shares, setShares] = useState<Share[] | null>(null);
  const [expiresAt, setExpiresAt] = useState<Date | null>(null);
  const [maxViews, setMaxViews] = useState<number | string>('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    listFileShares(file.id).then(setShares, fail);
  }, [file.id]);

  const create = async () => {
    setLoading(true);
    try {
      const share = await createFileShare(file.id, {
        expiresAt,
        maxViews: typeof maxViews === 'number' ? maxViews : null,
      });
      setShares((prev) => [share, ...(prev ?? [])]);
      await navigator.clipboard?.writeText(share.url).catch(() => {});
      notifications.show({ title: 'Share link created', message: 'Copied to clipboard', color: 'green' });
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack>
      <Group grow align='flex-end'>
        <DateTimePicker
          label='Expires'
          placeholder='Never'
          clearable
          value={expiresAt}
          onChange={(v) => setExpiresAt(v ? new Date(v) : null)}
        />
        <NumberInput
          label='Max views'
          placeholder='Unlimited'
          min={1}
          value={maxViews}
          onChange={setMaxViews}
        />
      </Group>
      <Button onClick={create} loading={loading}>
        Create share link
      </Button>

      {shares?.length ? (
        shares.map((share) => (
          <Stack key={share.id} gap={2}>
            <ShareLink
              share={share}
              onRevoke={() => setShares((prev) => prev!.filter((s) => s.id !== share.id))}
            />
            <Text size='xs' c='dimmed'>
              {shareSummary(share)}
            </Text>
          </Stack>
        ))
      ) : (
        <Text size='sm' c='dimmed'>
          {shares ? 'No share links yet.' : 'Loading…'}
        </Text>
      )}
    </Stack>
  );
}

export function openShareModal(file: File) {
  modals.open({
    title: `Share ${file.name}`,
    size: 'lg',
    centered: true,
    children: <ShareFile file={file} />,
  });
}
