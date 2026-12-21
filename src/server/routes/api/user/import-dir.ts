import { ApiError } from '@/lib/api/errors';
import { importManualUploads, type ImportDirResult } from '@/fork/importDir';
import { administratorMiddleware } from '@/server/middleware/administrator';
import { userMiddleware } from '@/server/middleware/user';
import typedPlugin from '@/server/typedPlugin';
import z from 'zod';

export type ApiUserImportDirResponse = ImportDirResult;

export const PATH = '/api/user/import-dir';
export default typedPlugin(
  async (server) => {
    server.post(
      PATH,
      {
        schema: {
          description:
            'Import every file in the server manual uploads folder into your account, removing the originals. Administrators only.',
          body: z.object({ folder: z.string().optional() }),
          response: {
            200: z.object({
              directory: z.string(),
              imported: z.array(z.string()),
              skipped: z.array(z.string()),
              errors: z.array(z.string()),
            }),
          },
          tags: ['auth'],
        },
        preHandler: [userMiddleware, administratorMiddleware],
      },
      async (req, res) => {
        try {
          return res.send(await importManualUploads(req.user.id, req.body.folder));
        } catch (e) {
          throw new ApiError(1000, (e as Error).message);
        }
      },
    );
  },
  { name: PATH },
);
