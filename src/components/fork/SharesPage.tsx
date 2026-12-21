// fork: every share link of the user's files, with filter and sort
import { bytes } from '@/lib/bytes';
import { Avatar, Card, Group, Loader, Select, Stack, Text, TextInput, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconFile, IconSearch } from '@tabler/icons-react';
import { useEffect, useMemo, useState } from 'react';
import { listUserShares, type UserShare } from './api';
import { ShareLink, shareSummary } from './ShareFileModal';

const sorts = {
  newest: (a: UserShare, b: UserShare) => +new Date(b.createdAt) - +new Date(a.createdAt),
  oldest: (a: UserShare, b: UserShare) => +new Date(a.createdAt) - +new Date(b.createdAt),
  name: (a: UserShare, b: UserShare) => a.file.name.localeCompare(b.file.name),
  views: (a: UserShare, b: UserShare) => b.views - a.views,
};

export default function SharesPage() {
  const [shares, setShares] = useState<UserShare[] | null>(null);
  const [filter, setFilter] = useState('');
  const [sort, setSort] = useState<keyof typeof sorts>('newest');

  useEffect(() => {
    listUserShares().then(setShares, (e) =>
      notifications.show({ title: 'Could not load shares', message: e.message, color: 'red' }),
    );
  }, []);

  const visible = useMemo(() => {
    const term = filter.trim().toLowerCase();
    return (shares ?? [])
      .filter((s) => !term || `${s.file.name} ${s.file.type}`.toLowerCase().includes(term))
      .sort(sorts[sort]);
  }, [shares, filter, sort]);

  return (
    <Stack>
      <Group>
        <Title>Shares</Title>
        <TextInput
          placeholder='Filter by name or type'
          leftSection={<IconSearch size='1rem' />}
          value={filter}
          onChange={(e) => setFilter(e.currentTarget.value)}
          style={{ flex: 1 }}
        />
        <Select
          w={140}
          value={sort}
          onChange={(v) => v && setSort(v as keyof typeof sorts)}
          data={[
            { value: 'newest', label: 'Newest' },
            { value: 'oldest', label: 'Oldest' },
            { value: 'name', label: 'Name' },
            { value: 'views', label: 'Most viewed' },
          ]}
        />
      </Group>

      {!shares ? (
        <Loader mx='auto' />
      ) : visible.length === 0 ? (
        <Text c='dimmed'>{shares.length ? 'No shares match your filter.' : 'No share links yet.'}</Text>
      ) : (
        visible.map((share) => (
          <Card key={share.id} withBorder padding='sm'>
            <Group wrap='nowrap' align='flex-start'>
              <Avatar
                size={64}
                radius='md'
                src={
                  share.file.thumbnail
                    ? `/api/user/files/${encodeURIComponent(share.file.thumbnail)}/raw`
                    : share.file.type.startsWith('image/')
                      ? `/api/user/files/${share.file.id}/raw`
                      : null
                }
              >
                <IconFile />
              </Avatar>
              <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
                <Text fw={500} truncate>
                  {share.file.name}
                </Text>
                <Text size='xs' c='dimmed'>
                  {share.file.type} · {bytes(share.file.size)} · {shareSummary(share)}
                </Text>
                <ShareLink
                  share={share}
                  onRevoke={() => setShares((prev) => prev!.filter((s) => s.id !== share.id))}
                />
              </Stack>
            </Group>
          </Card>
        ))
      )}
    </Stack>
  );
}
