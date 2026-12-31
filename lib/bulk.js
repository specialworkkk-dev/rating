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

/**
 * Add numbers to records, once per group of waiting counts: rows [{ id, inc, first }] (`first`: what a new record starts with). The record remembers the
 * last group added to it, so when a group is saved again because the server stopped halfway, what was already added is not added twice.
 */
export async function addOnce(Model, rows, batch) {
  if (!rows.length) return;
  const op = ({ id, inc, first }, upsert) => ({ updateOne: { filter: { _id: id, batch: { $ne: batch } }, update: { $inc: inc, $set: { batch }, ...(upsert ? { $setOnInsert: first } : {}) }, upsert } });
  const opts = { ordered: false, throwOnValidationError: true };
  try {
    await Model.bulkWrite(rows.map((r) => op(r, true)), opts);
  } catch (e) {
    const there = [].concat(e?.writeErrors || []);
    if (!there.length || there.some((x) => x.code !== 11000)) throw e;
    // The record is there already: either this group is in it (then nothing matches now), or another server has just made it (then it is added now).
    await Model.bulkWrite(there.map((x) => op(rows[x.index], false)), opts);
  }
}

const positions = (r) => new Set(Object.keys(r?.upsertedIds || {}).map(Number));
