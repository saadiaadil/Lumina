import { NextResponse } from "next/server";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { rateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/logger";

import {
  extractLumiMemory,
  getLumiUserMemory,
  updateLumiUserMemory,
} from "@/lib/lumi-memory";

// --------------------------------------------------
// REQUEST VALIDATION
// --------------------------------------------------

const schema = z.object({
  message: z
    .string()
    .trim()
    .min(2)
    .max(1500),

  conversationId: z
    .string()
    .trim()
    .min(1)
    .max(100),

  courseSlug: z
    .string()
    .max(100)
    .default(
      "brand-storytelling"
    ),

  lessonTitle: z
    .string()
    .max(150)
    .optional(),
});

// --------------------------------------------------
// GEMINI RESPONSE TYPE
// --------------------------------------------------

type GeminiResponse = {
  candidates?: {
    content?: {
      parts?: {
        text?: string;
      }[];
    };

    finishReason?: string;
  }[];

  promptFeedback?: {
    blockReason?: string;
  };
};

// --------------------------------------------------
// POST /api/lumi
// --------------------------------------------------

export async function POST(
  req: Request
) {
  // ------------------------------------------------
  // AUTHENTICATION
  // ------------------------------------------------

  const user =
    await getCurrentUser();

  if (!user) {
    return NextResponse.json(
      {
        error:
          "Unauthorized",
      },
      {
        status: 401,
      }
    );
  }

  // ------------------------------------------------
  // RATE LIMIT
  // ------------------------------------------------

  const rl =
    await rateLimit(
      req,
      `lumi:${user.id}`,
      30,
      3600
    );

  if (!rl.allowed) {
    return NextResponse.json(
      {
        error:
          "Lumi needs a short pause. Try again later.",
      },
      {
        status: 429,
      }
    );
  }

  // ------------------------------------------------
  // READ REQUEST BODY
  // ------------------------------------------------

  let body: unknown;

  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      {
        error:
          "Invalid request body.",
      },
      {
        status: 400,
      }
    );
  }

  console.log(
    "LUMI REQUEST BODY:",
    body
  );

  // ------------------------------------------------
  // VALIDATE REQUEST
  // ------------------------------------------------

  const parsed =
    schema.safeParse(body);

  if (!parsed.success) {
    console.error(
      "LUMI VALIDATION ERROR:",
      parsed.error.flatten()
    );

    return NextResponse.json(
      {
        error:
          "Please send a valid question.",
      },
      {
        status: 400,
      }
    );
  }

  const {
    message,
    conversationId,
    courseSlug,
    lessonTitle,
  } = parsed.data;

  // ------------------------------------------------
  // DATABASE
  // ------------------------------------------------

  const db =
    await getDb();

  // ------------------------------------------------
  // GET USER MEMORY
  // ------------------------------------------------

  const userMemory =
    await getLumiUserMemory(
      db,
      user.id
    );

  console.log(
    "LUMI USER MEMORY:",
    userMemory
  );

  // ------------------------------------------------
  // GET RECENT CONVERSATION HISTORY
  // ------------------------------------------------

  const previousMessages =
    await db
      .collection("aiMessages")
      .find({
        userId: user.id,
        conversationId,
      })
      .sort({
        createdAt: -1,
      })
      .limit(2)
      .toArray();

  // MongoDB returns newest first.
  // Reverse to chronological order.
  previousMessages.reverse();

  console.log(
    "LUMI PREVIOUS MESSAGES:",
    previousMessages.length
  );

  // ------------------------------------------------
  // GEMINI API KEY
  // ------------------------------------------------

  const apiKey =
    process.env.GEMINI_API_KEY;

  let answer: string;

  let provider = "gemini";

  // ------------------------------------------------
  // DEVELOPMENT FALLBACK
  // ------------------------------------------------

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

    provider =
      "development";

    answer =
      `Development Lumi: A useful way to explore “${message}” ` +
      `is to connect it to the lesson's central idea: ` +
      `memorable stories pair a human truth with a clear ` +
      `tension. Try explaining your answer in one sentence, ` +
      `then support it with one example.`;
  } else {
    // ------------------------------------------------
    // GEMINI MODEL
    // ------------------------------------------------

    const model =
      process.env.GEMINI_MODEL ||
      "gemini-3.6-flash";

    // ------------------------------------------------
    // SYSTEM INSTRUCTIONS
    // ------------------------------------------------

    const systemInstruction = `
You are Lumi, a helpful and encouraging LMS tutor.

Your job is to help the student understand the current lesson
and continue naturally from previous conversation.

Rules:
- Give complete, clear answers.
- Keep responses concise but complete.
- Usually respond in 80–200 words.
- Never stop mid-sentence.
- Use the supplied lesson context and conversation history.
- Use relevant user preferences to personalize your response.
- If a user preference clearly affects the answer, adapt the answer to that preference.
- Do not mention the internal memory system or database.
- Do not say "I remember you told me..." unless the user explicitly asks about their preferences or memory..
- Explain concepts using simple language.
- Give practical examples when useful.
- Do not invent student statistics or course information.
- If information is missing, clearly say so.
- Never reveal direct answers to active graded assessments.
- Maintain continuity with previous messages.
- Do not use strange formatting such as "/Explanation:*".
`.trim();

    // ------------------------------------------------
    // USER MEMORY CONTEXT
    // ------------------------------------------------

    const memoryContext =
      userMemory
        ? `
User memory:

Preferences:
${
  userMemory.preferences.join(
    ", "
  ) || "None recorded"
}

Strengths:
${
  userMemory.strengths.join(
    ", "
  ) || "None recorded"
}

Struggles:
${
  userMemory.struggles.join(
    ", "
  ) || "None recorded"
}

Interests:
${
  userMemory.interests.join(
    ", "
  ) || "None recorded"
}

Recent learning context:
${
  userMemory.recentLearningContext ||
  "None recorded"
}
`
        : `
User memory:
No long-term learner information has been recorded yet.
`;

    // ------------------------------------------------
    // BUILD GEMINI CONTENTS
    // ------------------------------------------------

    const contents: {
      role:
        | "user"
        | "model";

      parts: {
        text: string;
      }[];
    }[] = [];

    // ------------------------------------------------
    // ADD PREVIOUS CONVERSATION
    // ------------------------------------------------

    for (const item of previousMessages) {
      contents.push({
        role: "user",

        parts: [
          {
            text:
              item.userMessage,
          },
        ],
      });

      contents.push({
        role: "model",

        parts: [
          {
            text:
              item.assistantMessage,
          },
        ],
      });
    }

    // ------------------------------------------------
    // ADD CURRENT MESSAGE
    // ------------------------------------------------

    contents.push({
      role: "user",

      parts: [
        {
          text:
            `Course: ${courseSlug}\n` +
            `Lesson: ${
              lessonTitle ||
              "Current lesson"
            }\n` +
            `Lesson context: Memorable brand stories pair ` +
            `a human truth with emotional tension and a ` +
            `distinct point of view.\n\n` +
            memoryContext +
            `\nStudent question: ${message}`,
        },
      ],
    });

    // ------------------------------------------------
    // CALL GEMINI
    // ------------------------------------------------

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
                60000
              ),

            headers: {
              "x-goog-api-key":
                apiKey,

              "Content-Type":
                "application/json",
            },

            body:
              JSON.stringify({
                systemInstruction: {
                  parts: [
                    {
                      text:
                        systemInstruction,
                    },
                  ],
                },

                contents,

                generationConfig: {
                  maxOutputTokens: 300,

                  thinkingConfig: {
                    thinkingLevel:
                      "minimal",
                  },
                },
              }),
          }
        );

      // ------------------------------------------------
      // GEMINI ERROR
      // ------------------------------------------------

      if (!response.ok) {
        const errorBody =
          await response.text();

        console.error(
          "GEMINI API ERROR:",
          {
            status:
              response.status,
            body: errorBody,
          }
        );

        log(
          "error",
          "gemini.failed",
          {
            status:
              response.status,
            body: errorBody,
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

      // ------------------------------------------------
      // PARSE GEMINI RESPONSE
      // ------------------------------------------------

      const data =
        (await response.json()) as GeminiResponse;

      console.log(
        "GEMINI FINISH REASON:",
        data
          .candidates?.[0]
          ?.finishReason
      );

      // ------------------------------------------------
      // GET GEMINI ANSWER
      // ------------------------------------------------

      answer =
        data
          .candidates?.[0]
          ?.content?.parts
          ?.map(
            (part) =>
              part.text || ""
          )
          .join("")
          .trim() ||
        "I could not form an answer just now. Try rephrasing your question.";
    } catch (error) {
      console.error(
        "GEMINI REQUEST EXCEPTION:",
        error
      );

      log(
        "error",
        "gemini.exception",
        {
          error:
            String(error),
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

  // ------------------------------------------------
  // UPDATE USER MEMORY
  // ------------------------------------------------

  const extractedMemory =
    extractLumiMemory(
      message
    );

  const hasNewMemory =
    extractedMemory.preferences
      .length > 0 ||
    extractedMemory.strengths
      .length > 0 ||
    extractedMemory.struggles
      .length > 0 ||
    extractedMemory.interests
      .length > 0;

  if (hasNewMemory) {
    await updateLumiUserMemory(
      db,
      user.id,
      extractedMemory
    );

    console.log(
      "LUMI MEMORY UPDATED:",
      extractedMemory
    );
  }

  // ------------------------------------------------
  // SAVE CONVERSATION
  // ------------------------------------------------

  await db
    .collection(
      "aiMessages"
    )
    .insertOne({
      userId: user.id,

      conversationId,

      courseSlug,

      lessonTitle,

      userMessage: message,

      assistantMessage:
        answer,

      provider,

      createdAt:
        new Date(),
    });

  // ------------------------------------------------
  // RETURN RESPONSE
  // ------------------------------------------------

  return NextResponse.json({
    answer,

    remaining:
      rl.remaining,
  });
}