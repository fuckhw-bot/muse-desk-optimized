import test from 'node:test';
import assert from 'node:assert/strict';
import {
  nextAcceptedSeq,
  shouldAcceptSnapshot,
} from '../src/lib/snapshotGuard.ts';

test('missing seq on either side always accepts (old main process compat)', () => {
  assert.equal(shouldAcceptSnapshot(undefined, undefined), true);
  assert.equal(shouldAcceptSnapshot(undefined, 1), true);
  assert.equal(shouldAcceptSnapshot(5, undefined), true);
});

test('equal and increasing seqs accept, regressed seq is dropped', () => {
  assert.equal(shouldAcceptSnapshot(5, 5), true);
  assert.equal(shouldAcceptSnapshot(5, 6), true);
  assert.equal(shouldAcceptSnapshot(5, 100), true);
  assert.equal(shouldAcceptSnapshot(5, 4), false);
  assert.equal(shouldAcceptSnapshot(5, 0), false);
});

test('non-finite seqs are treated as missing, never poison the guard', () => {
  assert.equal(shouldAcceptSnapshot(5, Number.NaN), true);
  assert.equal(shouldAcceptSnapshot(Number.NaN, 1), true);
  assert.equal(shouldAcceptSnapshot(5, Number.POSITIVE_INFINITY), true);
});

test('nextAcceptedSeq tracks the max and ignores missing values', () => {
  assert.equal(nextAcceptedSeq(undefined, undefined), undefined);
  assert.equal(nextAcceptedSeq(undefined, 3), 3);
  assert.equal(nextAcceptedSeq(3, undefined), 3);
  assert.equal(nextAcceptedSeq(3, 3), 3);
  assert.equal(nextAcceptedSeq(3, 7), 7);
  assert.equal(nextAcceptedSeq(7, 3), 7);
  assert.equal(nextAcceptedSeq(7, Number.NaN), 7);
});
