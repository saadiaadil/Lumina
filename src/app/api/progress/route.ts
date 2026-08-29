import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { mergeRanges, progressSchema } from "@/lib/validation";
import {
  sendEmail,
  quizUnlockedEmail,
} from "@/lib/email";

const REQUIRED_LECTURES = 3;

const QUIZ_ID = "story-foundations";

const COURSE_SLUG = "brand-storytelling";

/*
 * ============================================================
 * GET /api/progress
 * ============================================================
 */

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();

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

    const url = new URL(req.url);

    const courseSlug =
      url.searchParams.get("courseSlug");

    const lessonId =
      url.searchParams.get("lessonId");

    const db = await getDb();

    /*
     * ----------------------------------------------------------
     * Get progress for an entire course
     * ----------------------------------------------------------
     *
     * Example:
     * /api/progress?courseSlug=brand-storytelling
     */

    if (courseSlug && !lessonId) {
      const records = await db
        .collection("progress")
        .find({
          userId: user.id,
          courseSlug,
        })
        .project({
          courseSlug: 1,
          lessonId: 1,
          percent: 1,
          completed: 1,
          watchedSeconds: 1,
          duration: 1,
          ranges: 1,
          createdAt: 1,
          updatedAt: 1,
        })
        .toArray();

      return NextResponse.json({
        progress: records,
      });
    }

    /*
     * ----------------------------------------------------------
     * Get all progress for the current user
     * ----------------------------------------------------------
     */

    if (!courseSlug && !lessonId) {
      const records = await db
        .collection("progress")
        .find({
          userId: user.id,
        })
        .project({
          courseSlug: 1,
          lessonId: 1,
          percent: 1,
          completed: 1,
          watchedSeconds: 1,
          duration: 1,
          ranges: 1,
          createdAt: 1,
          updatedAt: 1,
        })
        .toArray();

      return NextResponse.json({
        progress: records,
      });
    }

    /*
     * ----------------------------------------------------------
     * Get progress for one lesson
     * ----------------------------------------------------------
     */

    if (courseSlug && lessonId) {
      const record = await db
        .collection("progress")
        .findOne({
          userId: user.id,
          courseSlug,
          lessonId,
        });

      return NextResponse.json({
        progress: record || null,
      });
    }

    return NextResponse.json({
      progress: null,
    });
  } catch (error) {
    console.error(
      "Progress GET failed:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Unable to load learning progress.",
      },
      {
        status: 500,
      }
    );
  }
}

/*
 * ============================================================
 * POST /api/progress
 * ============================================================
 */

export async function POST(req: Request) {
  try {
    /*
     * ----------------------------------------------------------
     * 1. Authenticate
     * ----------------------------------------------------------
     */

    const user = await getCurrentUser();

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

    /*
     * ----------------------------------------------------------
     * 2. Validate request
     * ----------------------------------------------------------
     */

    const body = await req.json();

    const parsed =
      progressSchema.safeParse(body);

    if (!parsed.success) {
      console.error(
        "Invalid progress payload:",
        parsed.error
      );

      return NextResponse.json(
        {
          error: "Invalid progress data",
        },
        {
          status: 400,
        }
      );
    }

    const {
      courseSlug,
      lessonId,
      duration,
      ranges,
    } = parsed.data;

    /*
     * ----------------------------------------------------------
     * 3. Merge watched ranges
     * ----------------------------------------------------------
     */

    const merged = mergeRanges(
      ranges,
      duration
    );

    const watched = merged.reduce(
      (
        total: number,
        range: [number, number]
      ) => {
        const [start, end] = range;

        return (
          total +
          Math.max(0, end - start)
        );
      },
      0
    );

    /*
     * ----------------------------------------------------------
     * 4. Calculate progress
     * ----------------------------------------------------------
     */

    const percent =
      duration > 0
        ? Math.min(
            100,
            Math.round(
              (watched / duration) * 100
            )
          )
        : 0;

    /*
     * A lecture is completed at 70%.
     */

    const completed =
      percent >= 70;

    const db = await getDb();

    /*
     * ----------------------------------------------------------
     * 5. Save progress
     * ----------------------------------------------------------
     */

    await db
      .collection("progress")
      .updateOne(
        {
          userId: user.id,
          courseSlug,
          lessonId,
        },
        {
          $set: {
            userId: user.id,
            courseSlug,
            lessonId,
            duration,
            ranges: merged,
            watchedSeconds: watched,
            percent,
            completed,
            updatedAt: new Date(),
          },

          $setOnInsert: {
            createdAt: new Date(),
          },
        },
        {
          upsert: true,
        }
      );

    /*
     * ----------------------------------------------------------
     * 6. Debug information
     * ----------------------------------------------------------
     */

    console.log(
      "=== PROGRESS UPDATE ==="
    );

    console.log(
      "user:",
      user.email
    );

    console.log(
      "courseSlug:",
      courseSlug
    );

    console.log(
      "expected course:",
      COURSE_SLUG
    );

    console.log(
      "lessonId:",
      lessonId
    );

    console.log(
      "percent:",
      percent
    );

    console.log(
      "completed:",
      completed
    );

    console.log(
      "======================"
    );

    /*
     * ----------------------------------------------------------
     * 7. Check quiz unlock
     * ----------------------------------------------------------
     *
     * We check the TOTAL completed lectures every time.
     *
     * This is important because the student may have already
     * completed the third lecture before the email feature
     * was added.
     */

    let completedLectures = 0;
    let quizUnlocked = false;

    if (courseSlug === COURSE_SLUG) {
      completedLectures =
        await db
          .collection("progress")
          .countDocuments({
            userId: user.id,
            courseSlug: COURSE_SLUG,
            completed: true,
          });

      quizUnlocked =
        completedLectures >=
        REQUIRED_LECTURES;

      console.log(
        "Completed lectures:",
        completedLectures
      );

      console.log(
        "Quiz unlocked:",
        quizUnlocked
      );

      /*
       * --------------------------------------------------------
       * 8. Send quiz unlock email
       * --------------------------------------------------------
       */

      if (quizUnlocked) {
        console.log(
          "Quiz requirements completed."
        );

        /*
         * Check whether the email has already been sent.
         */

        const existingNotification =
          await db
            .collection(
              "quizNotifications"
            )
            .findOne({
              userId: user.id,
              quizId: QUIZ_ID,
              type: "quiz-unlocked",
            });

        if (existingNotification) {
          console.log(
            "Quiz unlock email already sent."
          );
        } else if (!user.email) {
          console.error(
            "Cannot send quiz unlock email: user email is missing."
          );
        } else {
          try {
            console.log(
              "Preparing quiz unlock email..."
            );

            const name =
              user.name ||
              user.email.split("@")[0];

            const appUrl =
              process.env
                .NEXT_PUBLIC_APP_URL ||
              "http://localhost:3000";

            const quizUrl =
              `${appUrl}/dashboard/quiz`;

            /*
             * Generate email content.
             */

            const email =
              quizUnlockedEmail(
                name,
                quizUrl
              );

            console.log(
              "Sending quiz unlock email to:",
              user.email
            );

            /*
             * Send through Nodemailer /
             * Hostinger SMTP.
             */

            const result =
              await sendEmail({
                to: user.email,
                subject:
                  email.subject,
                html: email.html,
              });

            /*
             * Nodemailer SentMessageInfo provides
             * messageId.
             */

            const messageId =
              result?.messageId || null;

            console.log(
              "Quiz unlock email sent successfully."
            );

            console.log(
              "Message ID:",
              messageId
            );

            /*
             * --------------------------------------------------
             * Save notification so the email is sent only once.
             * --------------------------------------------------
             */

            await db
              .collection(
                "quizNotifications"
              )
              .insertOne({
                userId: user.id,
                quizId: QUIZ_ID,
                type: "quiz-unlocked",
                email: user.email,
                messageId,
                sentAt: new Date(),
              });

            console.log(
              "Quiz unlock notification saved."
            );
          } catch (emailError) {
            /*
             * Email failure must NOT break progress saving.
             */

            console.error(
              "QUIZ UNLOCK EMAIL FAILED:"
            );

            console.error(
              emailError
            );
          }
        }
      } else {
        console.log(
          `Quiz still locked: ${completedLectures}/${REQUIRED_LECTURES} lectures completed.`
        );
      }
    }

    /*
     * ----------------------------------------------------------
     * 9. Return response
     * ----------------------------------------------------------
     */

    return NextResponse.json({
      progress: {
        courseSlug,
        lessonId,
        duration,
        ranges: merged,
        watchedSeconds: watched,
        percent,
        completed,
      },

      completedLectures:
        courseSlug === COURSE_SLUG
          ? completedLectures
          : undefined,

      quizUnlocked:
        courseSlug === COURSE_SLUG
          ? quizUnlocked
          : false,
    });
  } catch (error) {
    console.error(
      "Progress POST failed:",
      error
    );

    return NextResponse.json(
      {
        error:
          "Unable to save learning progress.",
      },
      {
        status: 500,
      }
    );
  }
}