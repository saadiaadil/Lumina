import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";

export async function GET() {
  const started = Date.now();

  try {
    const db = await getDb();

    await db.command({
      ping: 1,
    });

    return NextResponse.json({
      status: "healthy",
      database: "connected",
      latencyMs: Date.now() - started,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("MongoDB health check failed:", error);

    return NextResponse.json(
      {
        status: "unhealthy",
        database: "disconnected",
        error:
          error instanceof Error
            ? error.message
            : String(error),
        timestamp: new Date().toISOString(),
      },
      {
        status: 503,
      }
    );
  }
}