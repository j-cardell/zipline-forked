// fork: helpers shared by the share-link API routes
import { ApiError } from '@/lib/api/errors';
import { getDomain } from '@/lib/api/upload';
import { config } from '@/lib/config';
import { db } from '@/lib/db';
import type { User } from '@/lib/db/models/user';
import { canInteract } from '@/lib/role';
import { formatRootUrl } from '@/lib/url';
import type { FastifyRequest } from 'fastify';
import z from 'zod';

export const shareSchema = z.object({
  id: z.string(),
  token: z.string(),
  url: z.string(),
  expiresAt: z.date().nullable(),
  maxViews: z.number().nullable(),
  views: z.number(),
  createdAt: z.date(),
});
export type Share = z.infer<typeof shareSchema>;

export function shareUrl(req: FastifyRequest, fileName: string, token: string) {
  return `${getDomain(null, config.core.defaultDomain, req.headers.host)}${formatRootUrl(config.files.route, fileName, { share: token })}`;
}

export function toShare(
  req: FastifyRequest,
  fileName: string,
  {
    password: _password,
    fileId: _fileId,
    updatedAt: _updatedAt,
    ...share
  }: typeof import('@/lib/db/schema').fileShares.$inferSelect,
): Share {
  return { ...share, url: shareUrl(req, fileName, share.token) };
}

// a file the user may manage (their own, or one owned by someone they outrank)
export async function getManagedFile(user: Pick<User, 'id' | 'role'>, idOrName: string) {
  const file = await db.query.files.findFirst({
    where: { OR: [{ id: idOrName }, { name: idOrName }] },
    columns: { id: true, name: true, userId: true },
    with: { user: { columns: { role: true } } },
  });
  if (!file) throw new ApiError(4000);
  if (file.userId !== user.id && !canInteract(user.role, file.user?.role ?? 'USER')) throw new ApiError(4000);

  return file;
}
