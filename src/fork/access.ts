// fork: private-by-default files. Public file routes (/raw, the files route, /view) answer 404 unless the
// visitor owns the file, holds a valid share link, or the file is in a public folder / visible file request.
import { config } from '@/lib/config';
import { db } from '@/lib/db';
import { fileShares } from '@/lib/db/schema';
import { escapeLike } from '@/lib/db/utils';
import { isThumbnail, sanitizeFilename } from '@/lib/fs';
import { canInteract } from '@/lib/role';
import { TimedCache } from '@/lib/timedCache';
import { userMiddleware } from '@/server/middleware/user';
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';

export const privateByDefault = () => process.env.FEATURES_FILES_PRIVATE_BY_DEFAULT !== 'false';

export const shareCookie = (fileId: string) => `zshare_${fileId}`;

// one visit loads /u, /view and /raw (plus range requests); count it as one share view
const VIEW_WINDOW = 60 * 1000;
const recentViews = new TimedCache<string, true>(VIEW_WINDOW);

const fileColumns = { id: true, name: true, userId: true } as const;
const fileWith = {
  user: { columns: { role: true } },
  folder: { columns: { public: true } },
  fileRequest: { columns: { showReceivedFiles: true } },
} as const;

async function findFile(name: string) {
  if (isThumbnail(name)) {
    const thumb = await db.query.thumbnails.findFirst({
      where: { path: name },
      with: { file: { columns: fileColumns, with: fileWith } },
    });
    return thumb?.file ?? null;
  }

  const exact = await db.query.files.findFirst({ where: { name }, columns: fileColumns, with: fileWith });
  if (exact || !config.files.extensionlessUrls || name.includes('.')) return exact ?? null;

  return (
    (await db.query.files.findFirst({
      where: { name: { like: `${escapeLike(name)}.%` } },
      orderBy: { createdAt: 'desc' },
      columns: fileColumns,
      with: fileWith,
    })) ?? null
  );
}

type AccessFile = NonNullable<Awaited<ReturnType<typeof findFile>>>;

async function isOwner(req: FastifyRequest, res: FastifyReply, file: AccessFile) {
  try {
    await userMiddleware(req, res);
  } catch {
    return false;
  }

  return req.user.id === file.userId || canInteract(req.user.role, file.user?.role ?? 'USER');
}

async function useShare(req: FastifyRequest, res: FastifyReply, file: AccessFile) {
  const fromQuery = (req.query as Record<string, unknown>)?.share;
  const token = typeof fromQuery === 'string' ? fromQuery : req.cookies[shareCookie(file.id)];
  if (!token) return false;

  const share = await db.query.fileShares.findFirst({ where: { token, fileId: file.id } });
  if (!share || (share.expiresAt && share.expiresAt <= new Date())) return false;

  const viewKey = `${share.id}-${req.ip}-${req.headers['user-agent'] ?? ''}`;
  if (!recentViews.get(viewKey)) {
    const [counted] = await db
      .update(fileShares)
      .set({ views: sql`${fileShares.views} + 1` })
      .where(
        and(
          eq(fileShares.id, share.id),
          or(isNull(fileShares.maxViews), lt(fileShares.views, fileShares.maxViews)),
        ),
      )
      .returning({ id: fileShares.id });
    if (!counted) return false;

    recentViews.set(viewKey, true);
  }

  if (typeof fromQuery === 'string') {
    // lets the /view page and its /raw requests through without threading the token into every URL
    res.setCookie(shareCookie(file.id), token, {
      path: '/',
      httpOnly: true,
      sameSite: 'lax',
      secure: config.core.returnHttpsUrls,
      maxAge: 60 * 60 * 24,
    });
  }

  return true;
}

export async function canView(req: FastifyRequest, res: FastifyReply, file: AccessFile) {
  if (!privateByDefault()) return true;
  if (file.folder?.public || file.fileRequest?.showReceivedFiles) return true;
  if (await isOwner(req, res, file)) return true;

  return useShare(req, res, file);
}

function guardedRoutes() {
  const filesRoute = config.files.route === '/' ? '/:id' : `${config.files.route}/:id`;
  return new Set(['/raw/:id', '/view/:id', filesRoute, '/:id']);
}

export async function fileAccessHook(req: FastifyRequest, res: FastifyReply) {
  if (!privateByDefault() || req.method !== 'GET') return;
  if (!guardedRoutes().has(req.routeOptions.url ?? '')) return;

  const name = sanitizeFilename((req.params as { id?: string })?.id ?? '');
  if (!name) return;

  const file = await findFile(name);
  if (!file) return; // not a file (e.g. a short URL on the catch-all route): let the route decide

  if (!(await canView(req, res, file))) return res.callNotFound();
}
