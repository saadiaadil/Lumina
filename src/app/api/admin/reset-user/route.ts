import { NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";

export async function DELETE(request: Request) {
  try {
    const url = new URL(request.url);
    const email = url.searchParams.get("email")?.trim().toLowerCase();

    if (!email) {
      return NextResponse.json(
        { error: "email is required" },
        { status: 400 }
      );
    }

    const db = await getDb();

    // Find the Lumina application user
    const user = await db.collection("users").findOne({ email });

    if (!user) {
      return NextResponse.json(
        {
          success: false,
          error: "User not found",
          email,
        },
        { status: 404 }
      );
    }

    const userId = user._id;

    // Delete all data belonging to this user.
    const progress = await db.collection("progress").deleteMany({
      userId,
    });

    const quizAttempts = await db
      .collection("quizAttempts")
      .deleteMany({
        userId,
      });

    const quizNotifications = await db
      .collection("quizNotifications")
      .deleteMany({
        userId,
      });

    const sessions = await db.collection("sessions").deleteMany({
      userId,
    });

    const tokens = await db.collection("tokens").deleteMany({
      userId,
    });

    // Finally delete the user.
    const deletedUser = await db.collection("users").deleteOne({
      _id: userId,
    });

    return NextResponse.json({
      success: true,
      message: "Demo user reset successfully.",
      email,
      deleted: {
        user: deletedUser.deletedCount,
        progress: progress.deletedCount,
        quizAttempts: quizAttempts.deletedCount,
        quizNotifications: quizNotifications.deletedCount,
        sessions: sessions.deletedCount,
        tokens: tokens.deletedCount,
      },
    });
  } catch (error) {
    console.error("Reset user error:", error);

    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error
          ? error.message
          : "Unknown error",
      },
      { status: 500 }
    );
  }
}