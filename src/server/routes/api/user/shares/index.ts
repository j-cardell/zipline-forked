import { db } from '@/lib/db';
import { fileShares, files, thumbnails } from '@/lib/db/schema';
import { shareSchema, toShare } from '@/fork/shares';
import { userMiddleware } from '@/server/middleware/user';
import typedPlugin from '@/server/typedPlugin';
import { desc, eq } from 'drizzle-orm';
import z from 'zod';

const sharesSchema = z.array(
  shareSchema.extend({
    file: z.object({
      id: z.string(),
      name: z.string(),
      type: z.string(),
      size: z.number(),
      thumbnail: z.string().nullable(),
    }),
  }),
);

export type ApiUserSharesResponse = z.infer<typeof sharesSchema>;

export const PATH = '/api/user/shares';
export default typedPlugin(
  async (server) => {
    server.get(
      PATH,
      {
        schema: {
          description: "List share links for all of the authenticated user's files.",
          response: { 200: sharesSchema },
          tags: ['auth'],
        },
        preHandler: [userMiddleware],
      },
      async (req, res) => {
        const rows = await db
          .select({
            share: fileShares,
            file: { id: files.id, name: files.name, type: files.type, size: files.size },
            thumbnail: thumbnails.path,
          })
          .from(fileShares)
          .innerJoin(files, eq(files.id, fileShares.fileId))
          .leftJoin(thumbnails, eq(thumbnails.fileId, files.id))
          .where(eq(files.userId, req.user.id))
          .orderBy(desc(fileShares.createdAt));

        return res.send(
          rows.map((row) => ({
            ...toShare(req, row.file.name, row.share),
            file: { ...row.file, size: Number(row.file.size), thumbnail: row.thumbnail },
          })),
        );
      },
    );
  },
  { name: PATH },
);
