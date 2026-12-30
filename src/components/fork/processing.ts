// fork: progress of large uploads while the server stitches their chunks together.
import type { IncompleteFile } from '@/lib/db/models/incompleteFile';

export type ProcessingSummary = { percent: number; done: number; failed: string[]; finished: boolean };

export function processingSummary(records: IncompleteFile[], fileIds: string[]): ProcessingSummary {
  let complete = 0;
  let total = 0;
  let done = 0;
  const failed: string[] = [];

  for (const id of fileIds) {
    const record = records.find((r) => r.metadata.file.id === id);
    // gone from the list means someone cleared it, which only happens once it stopped processing
    if (!record || record.status === 'COMPLETE') {
      done++;
      complete++;
      total++;
    } else if (record.status === 'FAILED') {
      failed.push(record.metadata.file.filename);
    } else {
      total++;
      // capped below 100%: the file is still being copied into storage after the last chunk
      if (record.chunksTotal) complete += Math.min(record.chunksComplete / record.chunksTotal, 0.99);
    }
  }

  return {
    percent: total ? Math.round((complete / total) * 100) : 100,
    done,
    failed,
    finished: done + failed.length === fileIds.length,
  };
}
