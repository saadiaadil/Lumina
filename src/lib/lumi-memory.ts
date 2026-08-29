import { Db } from "mongodb";

export type LumiUserMemory = {
  userId: string;

  preferences: string[];
  strengths: string[];
  struggles: string[];
  interests: string[];

  recentLearningContext?: string;

  createdAt: Date;
  updatedAt: Date;
};

const MAX_ITEMS_PER_CATEGORY = 10;

function cleanItems(items: unknown): string[] {
  if (!Array.isArray(items)) {
    return [];
  }

  return items
    .filter(
      (item): item is string =>
        typeof item === "string"
    )
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, MAX_ITEMS_PER_CATEGORY);
}

function mergeUnique(
  existing: string[],
  incoming: string[]
): string[] {
  const combined = [
    ...existing,
    ...incoming,
  ];

  const seen = new Set<string>();

  const result: string[] = [];

  for (const item of combined) {
    const normalized = item.toLowerCase();

    if (seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    result.push(item);
  }

  return result.slice(
    -MAX_ITEMS_PER_CATEGORY
  );
}

// --------------------------------------------------
// GET USER MEMORY
// --------------------------------------------------

export async function getLumiUserMemory(
  db: Db,
  userId: string
): Promise<LumiUserMemory | null> {
  return db
    .collection<LumiUserMemory>("aiUserMemory")
    .findOne({
      userId,
    });
}

// --------------------------------------------------
// UPDATE USER MEMORY
// --------------------------------------------------

export async function updateLumiUserMemory(
  db: Db,
  userId: string,
  memory: Partial<
    Pick<
      LumiUserMemory,
      | "preferences"
      | "strengths"
      | "struggles"
      | "interests"
      | "recentLearningContext"
    >
  >
) {
  const existing =
    await getLumiUserMemory(
      db,
      userId
    );

  const current = existing || {
    userId,

    preferences: [],
    strengths: [],
    struggles: [],
    interests: [],

    recentLearningContext:
      undefined,

    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const updated: LumiUserMemory = {
    ...current,

    preferences: mergeUnique(
      current.preferences,
      cleanItems(memory.preferences)
    ),

    strengths: mergeUnique(
      current.strengths,
      cleanItems(memory.strengths)
    ),

    struggles: mergeUnique(
      current.struggles,
      cleanItems(memory.struggles)
    ),

    interests: mergeUnique(
      current.interests,
      cleanItems(memory.interests)
    ),

    recentLearningContext:
      memory.recentLearningContext?.trim() ||
      current.recentLearningContext,

    updatedAt: new Date(),
  };

 await db
  .collection<LumiUserMemory>("aiUserMemory")
  .updateOne(
    { userId },
    {
      $set: {
        userId: updated.userId,
        preferences: updated.preferences,
        strengths: updated.strengths,
        struggles: updated.struggles,
        interests: updated.interests,
        recentLearningContext:
          updated.recentLearningContext,
        updatedAt: updated.updatedAt,
      },

      $setOnInsert: {
        createdAt: updated.createdAt,
      },
    },
    {
      upsert: true,
    }
  );

  return updated;
}

// --------------------------------------------------
// MVP MEMORY EXTRACTION
// --------------------------------------------------

export function extractLumiMemory(
  message: string
) {
  const text =
    message.trim();

  const memory: {
    preferences: string[];
    strengths: string[];
    struggles: string[];
    interests: string[];
  } = {
    preferences: [],
    strengths: [],
    struggles: [],
    interests: [],
  };

  // ----------------------------------------------
  // PREFERENCES
  // ----------------------------------------------

  const preferencePatterns = [
    /i prefer (.+)/i,
    /i like (.+)/i,
    /i learn better (.+)/i,
    /please give me (.+)/i,
  ];

  for (const pattern of preferencePatterns) {
    const match =
      text.match(pattern);

    if (match?.[1]) {
      memory.preferences.push(
        match[1]
          .replace(/[.!?]+$/, "")
          .trim()
      );

      break;
    }
  }

  // ----------------------------------------------
  // STRUGGLES
  // ----------------------------------------------

  const strugglePatterns = [
    /i struggle with (.+)/i,
    /i am struggling with (.+)/i,
    /i have difficulty with (.+)/i,
    /i find (.+) difficult/i,
    /i don't understand (.+)/i,
  ];

  for (const pattern of strugglePatterns) {
    const match =
      text.match(pattern);

    if (match?.[1]) {
      memory.struggles.push(
        match[1]
          .replace(/[.!?]+$/, "")
          .trim()
      );

      break;
    }
  }

  // ----------------------------------------------
  // STRENGTHS
  // ----------------------------------------------

  const strengthPatterns = [
    /i am good at (.+)/i,
    /i am strong at (.+)/i,
    /i understand (.+) well/i,
    /i already understand (.+)/i,
  ];

  for (const pattern of strengthPatterns) {
    const match =
      text.match(pattern);

    if (match?.[1]) {
      memory.strengths.push(
        match[1]
          .replace(/[.!?]+$/, "")
          .trim()
      );

      break;
    }
  }

  // ----------------------------------------------
  // INTERESTS
  // ----------------------------------------------

  const interestPatterns = [
    /i am interested in (.+)/i,
    /i'm interested in (.+)/i,
    /i want to learn (.+)/i,
    /i am learning (.+)/i,
    /i'm learning (.+)/i,
  ];

  for (const pattern of interestPatterns) {
    const match =
      text.match(pattern);

    if (match?.[1]) {
      memory.interests.push(
        match[1]
          .replace(/[.!?]+$/, "")
          .trim()
      );

      break;
    }
  }

  return memory;
}