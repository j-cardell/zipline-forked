import { ApiError } from '@/lib/api/errors';
import { db } from '@/lib/db';
import { fileShares } from '@/lib/db/schema';
import { log } from '@/lib/logger';
import { getManagedFile } from '@/fork/shares';
import { userMiddleware } from '@/server/middleware/user';
import typedPlugin from '@/server/typedPlugin';
import { eq } from 'drizzle-orm';
import z from 'zod';

export type ApiUserSharesIdResponse = { success: true };

const logger = log('api').c('user').c('shares').c('[id]');

export const PATH = '/api/user/shares/:id';
export default typedPlugin(
  async (server) => {
    server.delete(
      PATH,
      {
        schema: {
          description: 'Revoke a share link.',
          params: z.object({ id: z.string() }),
          response: { 200: z.object({ success: z.literal(true) }) },
          tags: ['auth'],
        },
        preHandler: [userMiddleware],
      },
      async (req, res) => {
        const share = await db.query.fileShares.findFirst({ where: { id: req.params.id } });
        if (!share) throw new ApiError(4000);
        const file = await getManagedFile(req.user, share.fileId);

        await db.delete(fileShares).where(eq(fileShares.id, share.id));
        logger.info(`${req.user.username} revoked a share of ${file.name}`, { share: share.id });

        return res.send({ success: true as const });
      },
    );
  },
  { name: PATH },
);
