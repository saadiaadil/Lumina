import {
  Db,
  MongoClient,
  ServerApiVersion,
} from "mongodb";

const uri = process.env.MONGODB_URI;

const databaseName =
  process.env.MONGODB_DB || "lumina";

let clientPromise:
  | Promise<MongoClient>
  | undefined;

// --------------------------------------------------
// DATABASE CONNECTION
// --------------------------------------------------

export async function getDb(): Promise<Db> {
  if (!uri) {
    throw new Error(
      "MONGODB_URI is not configured"
    );
  }

  if (!clientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 1,

      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 20000,

      // Prefer IPv4 for local development.
      family: 4,

      // Atlas uses TLS.
      tls: true,

      serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
      },
    });

    clientPromise = client.connect();
  }

  const client =
    await clientPromise;

  return client.db(databaseName);
}

// --------------------------------------------------
// DATABASE INDEXES
// --------------------------------------------------

export async function ensureIndexes() {
  const db = await getDb();

  await Promise.all([
    // -----------------------------------------------
    // USERS
    // -----------------------------------------------

    db.collection("users").createIndex(
      {
        email: 1,
      },
      {
        unique: true,
      }
    ),

    // -----------------------------------------------
    // SESSIONS
    // -----------------------------------------------

    db.collection("sessions").createIndex(
      {
        expiresAt: 1,
      },
      {
        expireAfterSeconds: 0,
      }
    ),

    // -----------------------------------------------
    // COURSE PROGRESS
    // -----------------------------------------------

    db.collection("progress").createIndex(
      {
        userId: 1,
        courseSlug: 1,
        lessonId: 1,
      },
      {
        unique: true,
      }
    ),

    // -----------------------------------------------
    // QUIZ ATTEMPTS
    // -----------------------------------------------

    db.collection("quizAttempts").createIndex(
      {
        userId: 1,
        quizId: 1,
        createdAt: -1,
      }
    ),

    // -----------------------------------------------
    // SUBMISSIONS
    // -----------------------------------------------

    db.collection("submissions").createIndex(
      {
        userId: 1,
        assignmentId: 1,
        createdAt: -1,
      }
    ),

    // -----------------------------------------------
    // CONTACTS
    // -----------------------------------------------

    db.collection("contacts").createIndex({
      createdAt: -1,
    }),

    // -----------------------------------------------
    // LUMI — CONVERSATION HISTORY
    // -----------------------------------------------
    //
    // Supports:
    //
    // find({
    //   userId,
    //   conversationId
    // })
    //
    // .sort({
    //   createdAt: -1
    // })
    //
    // .limit(5)
    //
    // -----------------------------------------------

    db.collection("aiMessages").createIndex({
      userId: 1,
      conversationId: 1,
      createdAt: -1,
    }),

    // -----------------------------------------------
    // LUMI — USER MEMORY
    // -----------------------------------------------
    //
    // One memory document per user.
    //
    // userId must therefore be unique.
    //
    // -----------------------------------------------

    db.collection("aiUserMemory").createIndex(
      {
        userId: 1,
      },
      {
        unique: true,
      }
    ),
  ]);
}