// fork: client calls for share links, zip & share and directory import
import type { Share } from '@/fork/shares';
import { fetchApi } from '@/lib/fetchApi';
import type { ApiUserFilesZipShareResponse } from '@/server/routes/api/user/files/zip-share';
import type { ApiUserImportDirResponse } from '@/server/routes/api/user/import-dir';
import type { ApiUserSharesResponse } from '@/server/routes/api/user/shares';

export type { Share };
export type UserShare = ApiUserSharesResponse[number];

async function unwrap<T>(req: ReturnType<typeof fetchApi<T>>): Promise<T> {
  const { data, error } = await req;
  if (error || !data) throw new Error(error?.error ?? 'Request failed');
  return data;
}

export const listFileShares = (fileId: string) =>
  unwrap(fetchApi<Share[]>(`/api/user/files/${fileId}/share`));

export const createFileShare = (
  fileId: string,
  body: { expiresAt?: Date | null; maxViews?: number | null },
) => unwrap(fetchApi<Share>(`/api/user/files/${fileId}/share`, 'POST', body));

export const revokeShare = (shareId: string) => unwrap(fetchApi(`/api/user/shares/${shareId}`, 'DELETE', {}));

export const listUserShares = () => unwrap(fetchApi<ApiUserSharesResponse>('/api/user/shares'));

export const zipShare = (files: string[], zipName: string) =>
  unwrap(fetchApi<ApiUserFilesZipShareResponse>('/api/user/files/zip-share', 'POST', { files, zipName }));

export const importDir = (folder?: string) =>
  unwrap(fetchApi<ApiUserImportDirResponse>('/api/user/import-dir', 'POST', { folder }));
