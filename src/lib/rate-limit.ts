import { createHash } from "crypto";
import { getDb } from "./mongodb";

type RateBucket = { _id: string; count: number; expiresAt: Date };

export async function rateLimit(req: Request, key: string, limit: number, windowSeconds: number) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  const bucket = Math.floor(Date.now() / (windowSeconds * 1000));
  const id = createHash("sha256").update(`${key}:${ip}:${bucket}`).digest("hex");
  const db = await getDb();
  const collection = db.collection<RateBucket>("rateLimits");
  const result = await collection.findOneAndUpdate(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date((bucket + 1) * windowSeconds * 1000) } },
    { upsert: true, returnDocument: "after" },
  );
  await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const count = Number(result?.count || 0);
  return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
}
