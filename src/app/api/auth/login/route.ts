import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { loginSchema } from "@/lib/validation";
import { getDb } from "@/lib/mongodb";
import {
  createSession,
  createPendingTwoFactorSession,
  destroySession,
} from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { log } from "@/lib/logger";

export async function POST(req: Request) {
  try {
    const rl = await rateLimit(req, "login", 10, 900);

    if (!rl.allowed) {
      return NextResponse.json(
        {
          error:
            "Too many attempts. Try again in 15 minutes.",
        },
        { status: 429 }
      );
    }

    const parsed = loginSchema.safeParse(await req.json());

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid email or password.",
        },
        { status: 400 }
      );
    }

    const db = await getDb();

    const user = await db.collection("users").findOne({
      email: parsed.data.email,
      status: "active",
    });

    if (
      !user ||
      !(await bcrypt.compare(
        parsed.data.password,
        String(user.passwordHash)
      ))
    ) {
      log("warn", "auth.login_failed", {
        email: parsed.data.email,
      });

      return NextResponse.json(
        {
          error: "Invalid email or password.",
        },
        { status: 401 }
      );
    }

    const userId = user._id.toString();

    // --------------------------------------------------
    // 2FA LOGIN FLOW
    // --------------------------------------------------
    // Password is correct, but if 2FA is enabled,
    // do NOT create the real authenticated session yet.
    if (user.twoFactorEnabled === true) {
      // Remove any old authenticated session.
      await destroySession();

      // Create a short-lived session that only allows
      // the user to complete 2FA verification.
      await createPendingTwoFactorSession(userId);

      log("info", "auth.login_2fa_required", {
        userId,
      });

      return NextResponse.json({
        requiresTwoFactor: true,
      });
    }

    // --------------------------------------------------
    // NORMAL LOGIN FLOW
    // --------------------------------------------------
    // Users without 2FA receive the normal session.
    await createSession({
      id: userId,
      name: String(user.name),
      email: String(user.email),
      role: user.role,
    });

    log("info", "auth.login", {
      userId,
    });

    return NextResponse.json({
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      verificationRequired: !user.emailVerifiedAt,
    });
  } catch (error) {
    log("error", "login.failed", {
      message:
        error instanceof Error
          ? error.message
          : "unknown",
    });

    return NextResponse.json(
      {
        error:
          "Login is temporarily unavailable.",
      },
      { status: 500 }
    );
  }
}