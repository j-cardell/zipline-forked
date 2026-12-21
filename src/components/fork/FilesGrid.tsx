// fork: justified, infinite-scrolling files grid with search, folder bookmarks, size switch and
// ctrl/cmd+click multi-select (move, delete, zip & share). Used on the files page and the home page.
import DashboardFile from '@/components/file/DashboardFile';
import { addMultipleToFolder, mutateFiles } from '@/components/file/actions';
import { bulkDelete } from '@/components/pages/files/bulk';
import type { Response } from '@/lib/api/response';
import { useFolders } from '@/lib/client/hooks/useFolders';
import { useFileNavStore } from '@/lib/client/store/fileNav';
import type { File } from '@/lib/db/models/file';
import { buildFolderHierarchy } from '@/lib/folderHierarchy';
import {
  Button,
  Group,
  Loader,
  Paper,
  ScrollArea,
  SegmentedControl,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { useDebouncedValue, useElementSize, useLocalStorage } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import { IconArchive, IconFolder, IconFolderSymlink, IconSearch, IconTrash } from '@tabler/icons-react';
import { lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import useSWR from 'swr';
import { useShallow } from 'zustand/shallow';
import { zipShare } from './api';
import { useShowFolder } from './currentFolder';
import styles from './FilesGrid.module.css';
import { justifiedRows } from './justified';
import { promptForFolder } from './promptForFolder';

const DashboardFileModal = lazy(() => import('@/components/file/DashboardFile/DashboardFileModal'));

const PER_PAGE = 48;
const SIZES = { S: 140, M: 220, L: 320 } as const;

type FilesPage = Response['/api/user/files'];
type GridKey = {
  key: '/api/user/files';
  options: { pages: number; search: string; folderId: string | null };
};

// the { key: '/api/user/files' } shape makes upstream's mutateFiles() refresh this grid too
async function fetchPages({ options }: GridKey) {
  const pages: FilesPage[] = await Promise.all(
    Array.from({ length: options.pages }, async (_, i) => {
      const params = new URLSearchParams({ page: `${i + 1}`, perpage: `${PER_PAGE}` });
      if (options.search) params.set('searchQuery', options.search);
      if (options.folderId) params.set('folder', options.folderId);

      const res = await fetch(`/api/user/files?${params}`);
      if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Failed to load files');
      return res.json();
    }),
  );

  const seen = new Set<string>();
  const files = pages.flatMap((p) => p.page).filter((f) => !seen.has(f.id) && seen.add(f.id));
  return { files, total: pages[0]?.total ?? 0, totalPages: pages[0]?.pages ?? 1 };
}

function fallbackRatio(file: File) {
  if (file.type.startsWith('video/')) return 16 / 9;
  if (file.type.startsWith('image/')) return 4 / 3;
  return 1;
}

function FolderBookmarks({
  value,
  onChange,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
}) {
  const { data: folders } = useFolders();
  const items = useMemo(() => buildFolderHierarchy(folders ?? []), [folders]);
  if (!items.length) return null;

  return (
    <ScrollArea type='hover' scrollbarSize={4} style={{ flex: 1, minWidth: 0 }}>
      <Group gap={6} wrap='nowrap' pb={4}>
        <Button size='compact-xs' variant={value ? 'light' : 'filled'} onClick={() => onChange(null)}>
          All
        </Button>
        {items.map((folder) => (
          <Button
            key={folder.id}
            size='compact-xs'
            variant={value === folder.id ? 'filled' : 'light'}
            leftSection={<IconFolder size='0.9rem' />}
            title={folder.path}
            onClick={() => onChange(folder.id)}
          >
            {folder.name}
          </Button>
        ))}
      </Group>
    </ScrollArea>
  );
}

function ZipNameForm({ count, onSubmit }: { count: number; onSubmit: (name: string) => void }) {
  const [name, setName] = useState('archive.zip');
  return (
    <form onSubmit={(e) => (e.preventDefault(), onSubmit(name))}>
      <Stack>
        <Text size='sm' c='dimmed'>
          Zips {count} file(s) into the &ldquo;zip shares&rdquo; folder and copies a share link.
        </Text>
        <TextInput
          label='Zip name'
          value={name}
          onChange={(e) => setName(e.currentTarget.value)}
          data-autofocus
        />
        <Button type='submit' leftSection={<IconArchive size='1rem' />}>
          Create & copy link
        </Button>
      </Stack>
    </form>
  );
}

export default function FilesGrid() {
  const [search, setSearch] = useState('');
  const [debouncedSearch] = useDebouncedValue(search.trim(), 300);
  const [folderId, setFolderId] = useState<string | null>(null);
  const [size, setSize] = useLocalStorage<keyof typeof SIZES>({
    key: 'zipline-fork-grid-size',
    defaultValue: 'M',
  });
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [ratios, setRatios] = useState<Record<string, number>>({});

  // page count resets whenever the search or folder changes
  const filterKey = `${debouncedSearch}\0${folderId}`;
  const [paging, setPaging] = useState({ filterKey, pages: 1 });
  const pages = paging.filterKey === filterKey ? paging.pages : 1;

  useShowFolder(folderId);

  const { data, isLoading, isValidating } = useSWR<Awaited<ReturnType<typeof fetchPages>>, Error, GridKey>(
    { key: '/api/user/files', options: { pages, search: debouncedSearch, folderId } },
    { fetcher: fetchPages, keepPreviousData: true },
  );
  const files = useMemo(() => data?.files ?? [], [data]);
  const hasMore = pages < (data?.totalPages ?? 1);

  const [current, setCurrent, setNavFiles] = useFileNavStore(
    useShallow((state) => [state.current, state.setCurrent, state.setFiles]),
  );
  useEffect(() => setNavFiles(files.map((f) => f.id)), [files, setNavFiles]);

  // a new observer per state reports right away, so loading continues while the end of the list is visible
  const sentinel = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el || !hasMore || isValidating) return;
      const observer = new IntersectionObserver(
        ([entry]) => entry.isIntersecting && setPaging({ filterKey, pages: pages + 1 }),
        { rootMargin: '600px' },
      );
      observer.observe(el);
      return () => observer.disconnect();
    },
    [hasMore, isValidating, filterKey, pages],
  );

  // learn real aspect ratios as media loads (load events don't bubble, so listen in the capture phase)
  const { ref: sizeRef, width } = useElementSize();
  const gridRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const onLoad = (e: Event) => {
      const media = e.target as HTMLImageElement | HTMLVideoElement;
      const [w, h] =
        media instanceof HTMLVideoElement
          ? [media.videoWidth, media.videoHeight]
          : [media.naturalWidth, media.naturalHeight];
      const id = media.closest<HTMLElement>('[data-file-id]')?.dataset.fileId;
      if (id && w && h) setRatios((prev) => (prev[id] === w / h ? prev : { ...prev, [id]: w / h }));
    };
    el.addEventListener('load', onLoad, true);
    el.addEventListener('loadedmetadata', onLoad, true);
    return () => {
      el.removeEventListener('load', onLoad, true);
      el.removeEventListener('loadedmetadata', onLoad, true);
    };
  }, []);

  const gap = size === 'S' ? 4 : 8;
  const rows = useMemo(
    () => justifiedRows(files, (f) => ratios[f.id] ?? fallbackRatio(f), width, SIZES[size], gap),
    [files, ratios, width, size, gap],
  );

  const selectedFiles = files.filter((f) => selected.has(f.id));
  const clearSelection = () => setSelected(new Set());
  const toggle = (id: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  const moveSelected = async () => {
    const target = await promptForFolder({ title: 'Move to folder', confirmLabel: 'Move', allowRoot: false });
    if (!target) return;
    await addMultipleToFolder(selectedFiles, target);
    clearSelection();
  };

  const zipSelected = () => {
    const id = modals.open({
      title: 'Zip & share',
      centered: true,
      children: (
        <ZipNameForm
          count={selectedFiles.length}
          onSubmit={async (name) => {
            modals.close(id);
            try {
              const { url } = await zipShare(
                selectedFiles.map((f) => f.id),
                name,
              );
              await navigator.clipboard?.writeText(url).catch(() => {});
              notifications.show({ title: 'Zip shared', message: `${url} (copied)`, color: 'green' });
              clearSelection();
              mutateFiles();
            } catch (e) {
              notifications.show({ title: 'Zip failed', message: (e as Error).message, color: 'red' });
            }
          }}
        />
      ),
    });
  };

  return (
    <>
      <DashboardFileModal
        open={!!current && files.some((f) => f.id === current)}
        setOpen={(open) => !open && setCurrent(null)}
        file={files.find((f) => f.id === current) ?? null}
        sequenced
      />

      <Group wrap='nowrap' my='sm'>
        <TextInput
          placeholder='Search files'
          leftSection={<IconSearch size='1rem' />}
          value={search}
          onChange={(e) => setSearch(e.currentTarget.value)}
          w={220}
          size='xs'
        />
        <FolderBookmarks value={folderId} onChange={setFolderId} />
        <SegmentedControl
          size='xs'
          data={Object.keys(SIZES)}
          value={size}
          onChange={(v) => setSize(v as keyof typeof SIZES)}
        />
      </Group>

      {selectedFiles.length > 0 && (
        <Paper withBorder p='xs' mb='sm' pos='sticky' top={60} style={{ zIndex: 5 }}>
          <Group justify='space-between'>
            <Text size='sm' fw={600}>
              {selectedFiles.length} selected
            </Text>
            <Group gap='xs'>
              <Button
                size='compact-sm'
                variant='light'
                leftSection={<IconFolderSymlink size='1rem' />}
                onClick={moveSelected}
              >
                Move
              </Button>
              <Button
                size='compact-sm'
                variant='light'
                color='red'
                leftSection={<IconTrash size='1rem' />}
                onClick={() =>
                  bulkDelete(
                    selectedFiles.map((f) => f.id),
                    clearSelection,
                  )
                }
              >
                Delete
              </Button>
              <Button
                size='compact-sm'
                variant='light'
                color='teal'
                leftSection={<IconArchive size='1rem' />}
                onClick={zipSelected}
              >
                Zip & Share
              </Button>
              <Button size='compact-sm' variant='subtle' onClick={clearSelection}>
                Clear
              </Button>
            </Group>
          </Group>
        </Paper>
      )}

      <div
        ref={(el) => {
          gridRef.current = el;
          sizeRef(el);
        }}
        className={styles.rows}
        style={{ gap }}
      >
        {isLoading ? (
          <Loader mx='auto' my='xl' />
        ) : files.length === 0 ? (
          <Text c='dimmed' ta='center' my='xl'>
            No files found
          </Text>
        ) : (
          rows.map((row) => (
            <div key={row.items[0].id} className={styles.row} style={{ gap, height: row.height }}>
              {row.items.map((file) => (
                <div
                  key={file.id}
                  data-file-id={file.id}
                  className={`${styles.cell} ${selected.has(file.id) ? styles.selected : ''}`}
                  style={{ flex: `${ratios[file.id] ?? fallbackRatio(file)} 1 0` }}
                  onClickCapture={(e) => {
                    if (!e.ctrlKey && !e.metaKey && !selectedFiles.length) return;
                    // ctrl/cmd+click selects; while selecting, plain clicks keep selecting
                    e.preventDefault();
                    e.stopPropagation();
                    toggle(file.id);
                  }}
                >
                  <DashboardFile file={file} onOpen={setCurrent} />
                </div>
              ))}
            </div>
          ))
        )}
      </div>

      <Group ref={sentinel} justify='space-between' mt='md'>
        <Text size='sm' c='dimmed'>
          {files.length} / {data?.total ?? 0} files
        </Text>
        {hasMore && <Loader size='xs' />}
      </Group>
    </>
  );
}
