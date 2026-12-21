// fork: extra sidebar links, inserted into upstream's list by href so upstream edits to it rarely conflict
import type { Role } from '@/lib/db/enums';
import { isAdministrator } from '@/lib/role';
import { IconFolderDown, IconShare } from '@tabler/icons-react';

type Link = {
  label: string;
  icon: React.ReactNode;
  active: (path: string) => boolean;
  href?: string;
  links?: Link[];
  if?: (user?: { role: Role } | null) => boolean;
};

const shares: Link = {
  label: 'Shares',
  icon: <IconShare size='1rem' />,
  active: (path) => path === '/dashboard/shares',
  href: '/dashboard/shares',
};

const importDir: Link = {
  label: 'Import Directory',
  icon: <IconFolderDown size='1rem' />,
  active: (path) => path === '/dashboard/upload/import-dir',
  href: '/dashboard/upload/import-dir',
  if: (user) => isAdministrator(user?.role),
};

export function withForkLinks<T>(links: T[]): T[] {
  const out = (links as Link[]).flatMap((link) => {
    if (link.href === '/dashboard/files') return [link, shares];
    if (link.links?.some((child) => child.href === '/dashboard/upload/file'))
      return [{ ...link, links: [...link.links, importDir] }];
    return [link];
  });

  return out as T[];
}
