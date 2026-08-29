import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";

const REQUIRED_LECTURES = 3;
const COURSE_SLUG = "brand-storytelling";

export async function GET() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const db = await getDb();

    const completedLectures =
      await db.collection("progress").countDocuments({
        userId: user.id,
        courseSlug: COURSE_SLUG,
        completed: true,
      });

    const unlocked =
      completedLectures >= REQUIRED_LECTURES;

    return NextResponse.json({
      unlocked,
      completedLectures,
      requiredLectures: REQUIRED_LECTURES,
      remainingLectures: Math.max(
        0,
        REQUIRED_LECTURES - completedLectures
      ),
    });
  } catch (error) {
    console.error("Quiz status error:", error);

    return NextResponse.json(
      {
        error: "Unable to check quiz availability.",
      },
      { status: 500 }
    );
  }
}