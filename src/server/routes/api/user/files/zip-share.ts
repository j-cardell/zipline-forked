import { ApiError } from '@/lib/api/errors';
import { checkQuota, getFilename } from '@/lib/api/upload';
import { config } from '@/lib/config';
import { datasource } from '@/lib/datasource';
import { db } from '@/lib/db';
import { fileShares, files, folders } from '@/lib/db/schema';
import { log } from '@/lib/logger';
import { randomCharacters } from '@/lib/random';
import { shareUrl } from '@/fork/shares';
import { userMiddleware } from '@/server/middleware/user';
import typedPlugin from '@/server/typedPlugin';
import { ZipArchive } from 'archiver';
import { and, eq, inArray } from 'drizzle-orm';
import { createWriteStream } from 'fs';
import { rm, stat } from 'fs/promises';
import { join } from 'path';
import { pipeline } from 'stream/promises';
import z from 'zod';

export type ApiUserFilesZipShareResponse = { url: string; fileId: string };

const logger = log('api').c('user').c('files').c('zip-share');
const ZIP_FOLDER = 'zip shares';

export const PATH = '/api/user/files/zip-share';
export default typedPlugin(
  async (server) => {
    server.post(
      PATH,
      {
        schema: {
          description: 'Zip the selected files into a new file (in the "zip shares" folder) and share it.',
          body: z.object({
            files: z.array(z.string()).min(1),
            zipName: z.string().trim().min(1).max(255).default('archive.zip'),
          }),
          response: { 200: z.object({ url: z.string(), fileId: z.string() }) },
          tags: ['auth'],
        },
        preHandler: [userMiddleware],
      },
      async (req, res) => {
        const selected = await db
          .select({ id: files.id, name: files.name, originalName: files.originalName, size: files.size })
          .from(files)
          .where(and(inArray(files.id, req.body.files), eq(files.userId, req.user.id)));
        if (selected.length !== new Set(req.body.files).size) throw new ApiError(1026);

        await checkQuota(
          req.user,
          selected.reduce((sum, file) => sum + Number(file.size), 0),
          1,
        );

        const base = req.body.zipName.replace(/\.zip$/i, '') || 'archive';
        let name: string;
        try {
          name = `${await getFilename(config.files.defaultFormat, `${base}.zip`, '.zip')}.zip`;
        } catch (e) {
          throw new ApiError(1009, typeof e === 'string' ? e : undefined);
        }

        const tmp = join(config.core.tempDirectory, `zzipshare_${randomCharacters(12)}.zip`);
        try {
          const zip = new ZipArchive({ zlib: { level: 6 } });
          const written = pipeline(zip, createWriteStream(tmp));
          const used = new Set<string>();

          for (const file of selected) {
            const stream = await datasource.get(file.name);
            if (!stream) throw new ApiError(4000, `could not read ${file.name}`);

            let entry = file.originalName || file.name;
            for (let n = 2; used.has(entry); n++) entry = entry.replace(/(\.[^.]*)?$/, `_${n}$1`);
            used.add(entry);

            zip.append(stream, { name: entry });
          }

          await zip.finalize();
          await written;

          let folder = await db.query.folders.findFirst({
            where: { name: ZIP_FOLDER, userId: req.user.id, parentId: { isNull: true } },
          });
          if (!folder) {
            [folder] = await db.insert(folders).values({ name: ZIP_FOLDER, userId: req.user.id }).returning();
          }

          const { size } = await stat(tmp);
          const [zipFile] = await db
            .insert(files)
            .values({ name, size, type: 'application/zip', userId: req.user.id, folderId: folder.id })
            .returning({ id: files.id });

          try {
            await datasource.put(name, tmp, { mimetype: 'application/zip' });
          } catch (e) {
            await db.delete(files).where(eq(files.id, zipFile.id));
            throw e;
          }

          const [share] = await db
            .insert(fileShares)
            .values({ token: randomCharacters(24), fileId: zipFile.id })
            .returning({ token: fileShares.token });

          logger.info(`${req.user.username} zip-shared ${selected.length} files as ${name}`, {
            file: zipFile.id,
          });

          return res.send({ url: shareUrl(req, name, share.token), fileId: zipFile.id });
        } finally {
          await rm(tmp, { force: true });
        }
      },
    );
  },
  { name: PATH },
);
