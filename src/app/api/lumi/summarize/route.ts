import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { rateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/logger";

const schema = z.object({
  courseSlug: z
    .string()
    .max(100)
    .default("brand-storytelling"),

  lessonId: z
    .string()
    .max(150),

  lessonTitle: z
    .string()
    .max(150)
    .optional(),

  currentTime: z
    .number()
    .min(0),

  transcript: z
    .array(
      z.object({
        at: z.number().min(0),
        label: z.string().max(20).optional(),
        text: z.string().trim().min(1).max(2000),
      })
    )
    .min(1)
    .max(500),
});

type GeminiResponse = {
  candidates?: {
    content?: {
      parts?: {
        text?: string;
      }[];
    };
  }[];

  promptFeedback?: {
    blockReason?: string;
  };
};

type SummaryResult = {
  summary: string;
  keyPoints: string[];
  takeaway: string;
};

export async function POST(req: Request) {
  /*
   * --------------------------------------------------
   * AUTHENTICATION
   * --------------------------------------------------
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
   * --------------------------------------------------
   * RATE LIMIT
   * --------------------------------------------------
   */

  const rl = await rateLimit(
    req,
    `lumi-summary:${user.id}`,
    10,
    3600
  );

  if (!rl.allowed) {
    return NextResponse.json(
      {
        error:
          "Lumi has reached the summary limit. Try again later.",
      },
      {
        status: 429,
      }
    );
  }

  /*
   * --------------------------------------------------
   * READ REQUEST
   * --------------------------------------------------
   */

  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        error: "Invalid request body.",
      },
      {
        status: 400,
      }
    );
  }

  /*
   * --------------------------------------------------
   * VALIDATE REQUEST
   * --------------------------------------------------
   */

  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "Invalid video summary request.",
      },
      {
        status: 400,
      }
    );
  }

  const {
    courseSlug,
    lessonId,
    lessonTitle,
    currentTime,
    transcript,
  } = parsed.data;

  /*
   * --------------------------------------------------
   * GEMINI API KEY
   * --------------------------------------------------
   */

  const apiKey =
    process.env.GEMINI_API_KEY;

  /*
   * --------------------------------------------------
   * DEVELOPMENT FALLBACK
   * --------------------------------------------------
   */

  if (!apiKey) {
    if (
      process.env.NODE_ENV ===
      "production"
    ) {
      return NextResponse.json(
        {
          error:
            "Lumi is not configured.",
        },
        {
          status: 503,
        }
      );
    }

    const watchedTranscript =
      transcript.filter(
        (item) =>
          item.at <= currentTime
      );

    const db = await getDb();

    const developmentSummary: SummaryResult = {
      summary:
        "This lesson explains how a clear point of view can make a familiar topic more specific, memorable, and useful to an audience.",

      keyPoints: [
        "Start with a clear point of view.",
        "Connect your experience to the audience.",
        "Turn a broad topic into a focused angle.",
      ],

      takeaway:
        "A strong angle gives your audience one clear idea to remember.",
    };

    await db
      .collection("aiSummaries")
      .insertOne({
        userId: user.id,
        courseSlug,
        lessonId,
        lessonTitle,
        currentTime,
        transcriptLines:
          watchedTranscript.length,
        ...developmentSummary,
        provider: "development",
        createdAt: new Date(),
      });

    return NextResponse.json({
      ...developmentSummary,
      remaining: rl.remaining,
    });
  }

  /*
   * --------------------------------------------------
   * ONLY USE CONTENT THE STUDENT HAS WATCHED
   * --------------------------------------------------
   */

  const watchedTranscript =
    transcript
      .filter(
        (item) =>
          item.at <= currentTime
      )
      .slice(-30);

  if (
    watchedTranscript.length ===
    0
  ) {
    return NextResponse.json(
      {
        error:
          "Play a little of the lesson first, then ask Lumi to summarize it.",
      },
      {
        status: 400,
      }
    );
  }

  /*
   * --------------------------------------------------
   * BUILD TRANSCRIPT
   * --------------------------------------------------
   */

  const transcriptText =
    watchedTranscript
      .map(
        (item) =>
          `[${item.label || formatTime(item.at)}] ${item.text}`
      )
      .join("\n");

  /*
   * --------------------------------------------------
   * GEMINI MODEL
   * --------------------------------------------------
   */

  const model =
    process.env.GEMINI_MODEL ||
    "gemini-2.5-flash";

  /*
   * --------------------------------------------------
   * PROMPT
   * --------------------------------------------------
   */

  const prompt = `
Course: ${courseSlug}

Lesson:
${lessonTitle || "Current lesson"}

Lesson ID:
${lessonId}

The student has watched the lesson up to:
${formatTime(currentTime)}

Here is ONLY the transcript content that the
student has reached:

${transcriptText}

Create a concise learning summary.

Return ONLY valid JSON in exactly this structure:

{
  "summary": "2-4 concise sentences explaining what the student watched.",
  "keyPoints": [
    "Important point 1",
    "Important point 2",
    "Important point 3"
  ],
  "takeaway": "One practical takeaway from the watched content."
}

Rules:

1. Use ONLY the supplied transcript.
2. Do not invent information.
3. Do not summarize content after the student's current playback position.
4. Keep the language simple and student-friendly.
5. Focus on concepts and learning points.
6. Do not answer or reveal answers to graded assessments.
7. Keep the response concise.
`;

  /*
   * --------------------------------------------------
   * CALL GEMINI
   * --------------------------------------------------
   */

  try {
    const response =
      await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent`,
        {
          method: "POST",

          signal:
            AbortSignal.timeout(
              20000
            ),

          headers: {
            "x-goog-api-key":
              apiKey,

            "Content-Type":
              "application/json",
          },

          body: JSON.stringify({
            systemInstruction: {
              parts: [
                {
                  text:
                    "You are Lumi, an LMS learning assistant. Summarize only the lesson transcript supplied by the application. Never invent information. Never use content that the student has not watched.",
                },
              ],
            },

            contents: [
              {
                role: "user",

                parts: [
                  {
                    text: prompt,
                  },
                ],
              },
            ],

            generationConfig: {
              temperature: 0.3,

              maxOutputTokens: 500,

              responseMimeType:
                "application/json",
            },
          }),
        }
      );

    const data =
      (await response.json()) as GeminiResponse;

    /*
     * --------------------------------------------------
     * GEMINI ERROR
     * --------------------------------------------------
     */

    if (!response.ok) {
      log(
        "error",
        "gemini.summary.failed",
        {
          status:
            response.status,
        }
      );

      return NextResponse.json(
        {
          error:
            "Lumi is temporarily unavailable.",
        },
        {
          status: 502,
        }
      );
    }

    /*
     * --------------------------------------------------
     * GET GEMINI TEXT
     * --------------------------------------------------
     */

    const rawAnswer =
      data.candidates?.[0]?.content?.parts
        ?.map(
          (part) =>
            part.text || ""
        )
        .join("")
        .trim();

    if (!rawAnswer) {
      return NextResponse.json(
        {
          error:
            "Lumi could not create a summary.",
        },
        {
          status: 502,
        }
      );
    }

    /*
     * --------------------------------------------------
     * PARSE JSON
     * --------------------------------------------------
     */

    let result: SummaryResult;

    try {
      result =
        JSON.parse(
          rawAnswer
        ) as SummaryResult;
    } catch (error) {
      log(
        "error",
        "gemini.summary.invalid_json",
        {
          error: String(error),
        }
      );

      return NextResponse.json(
        {
          error:
            "Lumi returned an invalid summary.",
        },
        {
          status: 502,
        }
      );
    }

    /*
     * --------------------------------------------------
     * VALIDATE GEMINI RESULT
     * --------------------------------------------------
     */

    if (
      typeof result.summary !==
        "string" ||
      !Array.isArray(
        result.keyPoints
      ) ||
      typeof result.takeaway !==
        "string"
    ) {
      return NextResponse.json(
        {
          error:
            "Lumi returned an incomplete summary.",
        },
        {
          status: 502,
        }
      );
    }

    /*
     * --------------------------------------------------
     * SAVE SUMMARY
     * --------------------------------------------------
     */

    const db = await getDb();

    await db
      .collection("aiSummaries")
      .insertOne({
        userId: user.id,

        courseSlug,

        lessonId,

        lessonTitle,

        currentTime,

        transcriptLines:
          watchedTranscript.length,

        summary:
          result.summary,

        keyPoints:
          result.keyPoints,

        takeaway:
          result.takeaway,

        provider: "gemini",

        createdAt: new Date(),
      });

    /*
     * --------------------------------------------------
     * RETURN TO FRONTEND
     * --------------------------------------------------
     */

    return NextResponse.json({
      summary:
        result.summary,

      keyPoints:
        result.keyPoints,

      takeaway:
        result.takeaway,

      remaining:
        rl.remaining,
    });
  } catch (error) {
    log(
      "error",
      "gemini.summary.exception",
      {
        error: String(error),
      }
    );

    return NextResponse.json(
      {
        error:
          "Lumi is temporarily unavailable.",
      },
      {
        status: 502,
      }
    );
  }
}

/*
 * --------------------------------------------------
 * FORMAT VIDEO TIME
 * --------------------------------------------------
 */

function formatTime(
  seconds: number
) {
  const minutes =
    Math.floor(
      seconds / 60
    );

  const remaining =
    Math.floor(
      seconds % 60
    );

  return `${minutes}:${String(
    remaining
  ).padStart(2, "0")}`;
}