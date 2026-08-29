import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { ObjectId } from "mongodb";
import { getDb } from "./mongodb";

const cookieName = "lumina_session";
const pendingTwoFactorCookie = "lumina_2fa_pending";

const secret = new TextEncoder().encode(
  process.env.AUTH_SECRET ||
    "development-only-change-this-secret"
);

const duration = 60 * 60 * 24 * 7;

// Pending 2FA session is valid for only 5 minutes.
const twoFactorPendingDuration = 60 * 5;

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: "student" | "instructor" | "admin";
};

/**
 * Create the normal authenticated session.
 *
 * This should ONLY be called after:
 * - password authentication
 * - and, when enabled, 2FA verification
 */
export async function createSession(user: SessionUser) {
  const token = await new SignJWT(user)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${duration}s`)
    .sign(secret);

  const store = await cookies();

  store.set(cookieName, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: duration,
  });
}

/**
 * Create a short-lived session used while the user
 * is waiting to complete 2FA during login.
 *
 * IMPORTANT:
 * This is NOT an authenticated application session.
 */
export async function createPendingTwoFactorSession(
  userId: string
) {
  const token = await new SignJWT({
    userId,
    purpose: "2fa",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${twoFactorPendingDuration}s`)
    .sign(secret);

  const store = await cookies();

  store.set(pendingTwoFactorCookie, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: twoFactorPendingDuration,
  });
}

/**
 * Read the user ID from the temporary 2FA session.
 */
export async function getPendingTwoFactorUserId() {
  const token = (
    await cookies()
  ).get(pendingTwoFactorCookie)?.value;

  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(
      token,
      secret
    );

    if (payload.purpose !== "2fa") {
      return null;
    }

    if (!payload.userId) {
      return null;
    }

    return String(payload.userId);
  } catch {
    return null;
  }
}

/**
 * Remove the temporary 2FA session.
 */
export async function destroyPendingTwoFactorSession() {
  (
    await cookies()
  ).delete(pendingTwoFactorCookie);
}

/**
 * Remove the normal authenticated session.
 */
export async function destroySession() {
  (await cookies()).delete(cookieName);
}

/**
 * Get the current authenticated session.
 */
export async function getSession(): Promise<SessionUser | null> {
  const token = (
    await cookies()
  ).get(cookieName)?.value;

  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(
      token,
      secret
    );

    return {
      id: String(payload.id),
      name: String(payload.name),
      email: String(payload.email),
      role: payload.role as SessionUser["role"],
    };
  } catch {
    return null;
  }
}

/**
 * Get the current active user from MongoDB.
 */
export async function getCurrentUser() {
  const session = await getSession();

  if (
    !session ||
    !ObjectId.isValid(session.id)
  ) {
    return null;
  }

  const db = await getDb();

    const user = await db.collection("users").findOne(
    {
      _id: new ObjectId(session.id),
      status: "active",
    },
    {
      projection: {
        passwordHash: 0,
      },
    }
  );

  return user
    ? {
        id: user._id.toString(),
        name: String(user.name),
        email: String(user.email),
        role: user.role as SessionUser["role"],
        twoFactorEnabled:
          user.twoFactorEnabled === true,
      }
    : null;
}