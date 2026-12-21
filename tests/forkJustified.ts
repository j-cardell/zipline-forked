import assert from 'assert/strict';
import { test } from 'node:test';
import { justifiedRows } from '@/components/fork/justified';

test('justified rows fill the width exactly and leave the last row at target height', () => {
  const ratios = [1.5, 1, 0.75, 2, 1.33, 1, 1];
  const rows = justifiedRows(ratios, (r) => r, 1000, 200, 8);

  assert.deepEqual(
    rows.map((r) => r.items.length).reduce((a, b) => a + b),
    ratios.length,
  );

  for (const row of rows.slice(0, -1)) {
    const used = row.items.reduce((sum, r) => sum + r * row.height, 0) + 8 * (row.items.length - 1);
    assert.ok(Math.abs(used - 1000) < 1e-6, `row width ${used}`);
    assert.ok(row.height <= 200);
  }

  assert.equal(rows.at(-1)!.height, 200);
});

test('justified rows handle a single very wide item and zero width', () => {
  assert.deepEqual(
    justifiedRows([10], (r) => r, 500, 200, 8).map((r) => r.height),
    [50],
  );
  assert.deepEqual(
    justifiedRows([1, 2], (r) => r, 0, 200, 8),
    [],
  );
});
