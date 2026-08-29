import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { z } from "zod";

const REQUIRED_LECTURES = 3;

const schema = z.object({
  quizId: z.literal("story-foundations"),
  answers: z
    .array(
      z
        .number()
        .int()
        .min(0)
        .max(3)
    )
    .length(3),
});

const correct = [1, 2, 0];

const QUIZ_COURSE_MAP: Record<
  string,
  string
> = {
  "story-foundations":
    "brand-storytelling",
};

export async function POST(req: Request) {
  try {
    // -----------------------------------------
    // 1. Authenticate the student
    // -----------------------------------------

    const user =
      await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        {
          error: "Unauthorized",
        },
        {
          status: 401,
        }
      );
    }

    // -----------------------------------------
    // 2. Validate quiz submission
    // -----------------------------------------

    const parsed =
      schema.safeParse(
        await req.json()
      );

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid answers",
        },
        {
          status: 400,
        }
      );
    }

    const {
      quizId,
      answers,
    } = parsed.data;

    // -----------------------------------------
    // 3. Determine which course owns the quiz
    // -----------------------------------------

    const courseSlug =
      QUIZ_COURSE_MAP[quizId];

    if (!courseSlug) {
      return NextResponse.json(
        {
          error: "Unknown quiz.",
        },
        {
          status: 404,
        }
      );
    }

    const db =
      await getDb();

    // -----------------------------------------
    // 4. SERVER-SIDE LECTURE CHECK
    // -----------------------------------------
    //
    // This is the important security check.
    //
    // The browser cannot bypass this because
    // the database is checked directly here.
    //

    const completedLectures =
      await db
        .collection("progress")
        .countDocuments({
          userId: user.id,
          courseSlug,
          completed: true,
        });

    if (
      completedLectures <
      REQUIRED_LECTURES
    ) {
      const remaining =
        REQUIRED_LECTURES -
        completedLectures;

      return NextResponse.json(
        {
          error:
            "Quiz is locked. Complete the required lectures first.",
          completedLectures,
          requiredLectures:
            REQUIRED_LECTURES,
          remainingLectures:
            remaining,
          unlocked: false,
        },
        {
          status: 403,
        }
      );
    }

    // -----------------------------------------
    // 5. Check attempt limit
    // -----------------------------------------

    const attempts =
      await db
        .collection("quizAttempts")
        .countDocuments({
          userId: user.id,
          quizId,
        });

    if (attempts >= 3) {
      return NextResponse.json(
        {
          error:
            "Attempt limit reached",
        },
        {
          status: 409,
        }
      );
    }

    // -----------------------------------------
    // 6. Calculate score
    // -----------------------------------------

    const score =
      answers.filter(
        (value, index) =>
          value === correct[index]
      ).length;

    const percent = Math.round(
      (score / correct.length) *
        100
    );

    const passed =
      percent >= 70;

    // -----------------------------------------
    // 7. Save attempt
    // -----------------------------------------

    await db
      .collection("quizAttempts")
      .insertOne({
        userId: user.id,
        quizId,
        courseSlug,
        answers,
        score,
        percent,
        passed,
        attempt: attempts + 1,
        createdAt: new Date(),
      });

    // -----------------------------------------
    // 8. Return result
    // -----------------------------------------

    return NextResponse.json({
      score,
      total: correct.length,
      percent,
      passed,
      attempt: attempts + 1,
    });
  } catch (error) {
    console.error(
      "Quiz submission error:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Unable to submit quiz.",
      },
      {
        status: 500,
      }
    );
  }
}