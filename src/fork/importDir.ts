// fork: import files dropped into the manual uploads folder on the server, then remove the originals
import { config } from '@/lib/config';
import { datasource } from '@/lib/datasource';
import { db } from '@/lib/db';
import { getOwnedFolder } from '@/lib/db/models/folder';
import { files } from '@/lib/db/schema';
import { guess } from '@/lib/mimes';
import { eq, inArray } from 'drizzle-orm';
import { readdir, rm, stat } from 'fs/promises';
import { extname, join } from 'path';

export type ImportDirResult = {
  directory: string;
  imported: string[];
  skipped: string[];
  errors: string[];
};

export function manualUploadsDir(): string | null {
  if (process.env.MANUAL_UPLOADS_DIR) return process.env.MANUAL_UPLOADS_DIR;
  if (config.datasource.type !== 'local') return null;

  return join(config.datasource.local!.directory, '_manual_uploads');
}

export async function importManualUploads(userId: string, folderId?: string): Promise<ImportDirResult> {
  const directory = manualUploadsDir();
  if (!directory) throw new Error('Set MANUAL_UPLOADS_DIR to import with a non-local datasource');
  if (folderId && !(await getOwnedFolder(folderId, userId))) throw new Error('Folder not found');

  const entries = await readdir(directory, { withFileTypes: true });
  const names = entries.filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name);

  const taken = names.length
    ? new Set(
        (await db.select({ name: files.name }).from(files).where(inArray(files.name, names))).map(
          (f) => f.name,
        ),
      )
    : new Set<string>();

  const result: ImportDirResult = { directory, imported: [], skipped: [], errors: [] };

  for (const name of names) {
    if (taken.has(name)) {
      result.skipped.push(name);
      continue;
    }

    const path = join(directory, name);
    const type = (await guess(extname(name).slice(1))) ?? 'application/octet-stream';
    const { size } = await stat(path);

    const [row] = await db
      .insert(files)
      .values({ name, type, size, userId, ...(folderId && { folderId }) })
      .returning({ id: files.id });

    try {
      await datasource.put(name, path, { mimetype: type, noDelete: true });
    } catch (e) {
      await db.delete(files).where(eq(files.id, row.id));
      result.errors.push(`${name}: ${(e as Error).message}`);
      continue;
    }

    result.imported.push(name);
    // only remove the original once it is safely stored
    await rm(path, { force: true }).catch((e) =>
      result.errors.push(`${name} imported, not removed: ${e.message}`),
    );
  }

  return result;
}
