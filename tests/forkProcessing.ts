import assert from 'assert/strict';
import { test } from 'node:test';
import { processingSummary } from '@/components/fork/processing';
import type { IncompleteFile } from '@/lib/db/models/incompleteFile';

const rec = (id: string, status: IncompleteFile['status'], chunksComplete: number, chunksTotal: number) =>
  ({
    status,
    chunksComplete,
    chunksTotal,
    metadata: { file: { id, filename: `${id}.mp4`, type: 'video/mp4' } },
  }) as IncompleteFile;

test('processing summary averages progress and finishes when every file is done or failed', () => {
  const s = processingSummary([rec('a', 'PROCESSING', 1, 4), rec('b', 'PENDING', 0, 0)], ['a', 'b']);
  assert.deepEqual(s, { percent: 13, done: 0, failed: [], finished: false });

  const end = processingSummary([rec('a', 'COMPLETE', 4, 4), rec('b', 'FAILED', 0, 3)], ['a', 'b', 'gone']);
  assert.deepEqual(end, { percent: 100, done: 2, failed: ['b.mp4'], finished: true });
});
