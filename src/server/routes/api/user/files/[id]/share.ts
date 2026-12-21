import { db } from '@/lib/db';
import { fileShares } from '@/lib/db/schema';
import { log } from '@/lib/logger';
import { randomCharacters } from '@/lib/random';
import { getManagedFile, shareSchema, toShare, type Share } from '@/fork/shares';
import { userMiddleware } from '@/server/middleware/user';
import typedPlugin from '@/server/typedPlugin';
import z from 'zod';

export type ApiUserFilesIdShareResponse = Share[] | Share;

const logger = log('api').c('user').c('files').c('[id]').c('share');

export const PATH = '/api/user/files/:id/share';
export default typedPlugin(
  async (server) => {
    server.get(
      PATH,
      {
        schema: {
          description: 'List the share links of a file.',
          params: z.object({ id: z.string() }),
          response: { 200: z.array(shareSchema) },
          tags: ['auth'],
        },
        preHandler: [userMiddleware],
      },
      async (req, res) => {
        const file = await getManagedFile(req.user, req.params.id);
        const shares = await db.query.fileShares.findMany({
          where: { fileId: file.id },
          orderBy: { createdAt: 'desc' },
        });

        return res.send(shares.map((share) => toShare(req, file.name, share)));
      },
    );

    server.post(
      PATH,
      {
        schema: {
          description: 'Create a share link that lets anyone with it view a private file.',
          params: z.object({ id: z.string() }),
          body: z
            .object({
              expiresAt: z.coerce.date().nullish(),
              maxViews: z.number().int().min(1).nullish(),
            })
            .default({}),
          response: { 200: shareSchema },
          tags: ['auth'],
        },
        preHandler: [userMiddleware],
      },
      async (req, res) => {
        const file = await getManagedFile(req.user, req.params.id);

        const [share] = await db
          .insert(fileShares)
          .values({
            token: randomCharacters(24),
            fileId: file.id,
            expiresAt: req.body.expiresAt ?? null,
            maxViews: req.body.maxViews ?? null,
          })
          .returning();

        logger.info(`${req.user.username} shared ${file.name}`, { file: file.id, share: share.id });

        return res.send(toShare(req, file.name, share));
      },
    );
  },
  { name: PATH },
);
