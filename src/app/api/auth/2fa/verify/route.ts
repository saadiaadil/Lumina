import { NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { z } from "zod";

import {
  getPendingTwoFactorUserId,
  destroyPendingTwoFactorSession,
  createSession,
} from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { verifyTwoFactorCode } from "@/lib/2fa";
import { rateLimit } from "@/lib/rate-limit";

const schema = z.object({
  code: z.string().regex(/^\d{6}$/, "Code must be 6 digits"),
});

export async function POST(req: Request) {
  try {
    // Limit repeated 2FA attempts.
    const rl = await rateLimit(req, "2fa-verify", 5, 300);

    if (!rl.allowed) {
      return NextResponse.json(
        {
          error:
            "Too many verification attempts. Please try again in 5 minutes.",
        },
        { status: 429 }
      );
    }

    const parsed = schema.safeParse(await req.json());

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Enter a valid 6-digit code." },
        { status: 400 }
      );
    }

    // Get the user from the temporary login/2FA cookie.
    const userId = await getPendingTwoFactorUserId();

    if (!userId || !ObjectId.isValid(userId)) {
      return NextResponse.json(
        {
          error:
            "Your verification session has expired. Please log in again.",
        },
        { status: 401 }
      );
    }

    const db = await getDb();

    const user = await db.collection("users").findOne({
      _id: new ObjectId(userId),
      status: "active",
    });

    if (!user) {
      return NextResponse.json(
        { error: "User not found." },
        { status: 404 }
      );
    }

    if (
      user.twoFactorEnabled !== true ||
      !user.twoFactorSecret
    ) {
      return NextResponse.json(
        {
          error:
            "Two-factor authentication is not configured for this account.",
        },
        { status: 400 }
      );
    }

    // Verify the 6-digit authenticator code.
    const valid = await verifyTwoFactorCode(
      String(user.twoFactorSecret),
      parsed.data.code
    );

    if (!valid) {
      return NextResponse.json(
        { error: "Invalid authentication code." },
        { status: 401 }
      );
    }

    // The password AND 2FA are now both verified.
    // Remove the temporary 2FA cookie.
    await destroyPendingTwoFactorSession();

    // Create the real authenticated session.
    await createSession({
      id: user._id.toString(),
      name: String(user.name),
      email: String(user.email),
      role: user.role,
    });

    return NextResponse.json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("2FA verification failed:", error);

    return NextResponse.json(
      {
        error: "Two-factor verification failed.",
      },
      { status: 500 }
    );
  }
}