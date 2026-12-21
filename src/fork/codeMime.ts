// fork: uploads with a code.json extension (.ts, .py, ...) always get the code mimetype so they open in the
// code viewer, even where mimes.json says otherwise (.ts would be video/mp2t) or assumeMimetypes is off
import { readFile } from 'fs/promises';
import type { CodeMeta } from '@/lib/code';

const codeMimes = readFile(new URL('../../code.json', import.meta.url), 'utf8').then(
  (data) => new Map((JSON.parse(data) as CodeMeta[]).map(({ ext, mime }) => [ext, mime])),
);

export async function codeMimetype(extension: string): Promise<string | null> {
  return (await codeMimes).get(extension.trim().replace(/^\./, '').toLowerCase()) ?? null;
}
