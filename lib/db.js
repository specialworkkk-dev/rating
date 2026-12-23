import mongoose from "mongoose";

// One cached connection per server instance. On Vercel, opening a new
// connection per request exhausts the free Atlas cluster's connection limit.
let cached = globalThis._mongoose;
if (!cached) cached = globalThis._mongoose = { conn: null, promise: null };

export async function connectDB() {
  if (cached.conn) return cached.conn;

  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set (see .env.example)");

  if (!cached.promise) {
    cached.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        // Many server instances each hold their own pool, and the database allows only so many connections in all:
        // a smaller pool per instance, closed again when idle, lets far more instances run side by side.
        maxPoolSize: 6,
        minPoolSize: 0,
        maxIdleTimeMS: 30_000,
        // Under overload fail fast with an error instead of hanging until the function times out (which only piles more work up).
        serverSelectionTimeoutMS: 8_000,
        socketTimeoutMS: 25_000,
        // Production does not re-check every index on every cold start; lib/ensureIndexes.js does it nightly (see there).
        autoIndex: process.env.NODE_ENV !== "production",
        autoCreate: process.env.NODE_ENV !== "production",
      })
      .then((m) => m);
  }

  try {
    cached.conn = await cached.promise;
  } catch (err) {
    cached.promise = null;
    throw err;
  }
  return cached.conn;
}
