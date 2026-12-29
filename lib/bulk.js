/**
 * Many "add to it, or make it if it isn't there" writes in one request to the database. Returns the positions (a Set) whose record is new.
 * When another server makes the same record at the same instant, only the ones that lost that race are sent once more.
 */
export async function bulkUpsert(Model, ops) {
  if (!ops.length) return new Set();
  const opts = { ordered: false, throwOnValidationError: true };
  try {
    return positions(await Model.bulkWrite(ops, opts));
  } catch (e) {
    const lost = [].concat(e?.writeErrors || []);
    if (!lost.length || lost.some((x) => x.code !== 11000)) throw e;
    await Model.bulkWrite(lost.map((x) => ops[x.index]), opts);
    return positions(e.result || e); // the ones sent again are not new: the other server made them
  }
}

const positions = (r) => new Set(Object.keys(r?.upsertedIds || {}).map(Number));
