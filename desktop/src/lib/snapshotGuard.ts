/**
 * Snapshot ordering guard.
 *
 * The main process stamps every AppSnapshot with a monotonically
 * increasing `stateSeq`. Snapshots reach the renderer over two paths
 * (the getInitialSnapshot invoke reply and onSnapshot pushes), and
 * those paths can race: a slow invoke reply may resolve after a newer
 * push already landed. Accepting it would roll the UI back to stale
 * state, so anything older than the newest accepted seq is dropped.
 *
 * Compatibility: a missing seq on either side always accepts. Old
 * main-process builds do not send `stateSeq` at all, and the first
 * snapshot after launch has no predecessor to compare against.
 * Non-finite values (NaN/Infinity from a malformed payload) are
 * treated as missing so they can never poison the tracker.
 */

function normalizeSeq(seq: number | undefined): number | undefined {
  return typeof seq === 'number' && Number.isFinite(seq) ? seq : undefined;
}

/**
 * Whether a snapshot carrying `nextSeq` may replace the state built
 * from the snapshot that carried `prevSeq` (the newest accepted seq).
 * Equal seqs accept: re-delivery of the same state is harmless.
 */
export function shouldAcceptSnapshot(
  prevSeq: number | undefined,
  nextSeq: number | undefined,
): boolean {
  const prev = normalizeSeq(prevSeq);
  const next = normalizeSeq(nextSeq);
  if (prev === undefined || next === undefined) return true;
  return next >= prev;
}

/**
 * The seq to remember after accepting a snapshot: the larger of the
 * two, ignoring missing values. Call only for accepted snapshots.
 */
export function nextAcceptedSeq(
  prevSeq: number | undefined,
  nextSeq: number | undefined,
): number | undefined {
  const prev = normalizeSeq(prevSeq);
  const next = normalizeSeq(nextSeq);
  if (prev === undefined) return next;
  if (next === undefined) return prev;
  return Math.max(prev, next);
}
