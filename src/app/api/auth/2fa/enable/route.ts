import { NextResponse } from "next/server";
import { z } from "zod";
import { ObjectId } from "mongodb";

import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import { verifyTwoFactorCode } from "@/lib/2fa";

const schema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Code must be 6 digits"),
});

export async function POST(req: Request) {
  try {
    // --------------------------------------------------
    // GET CURRENT LOGGED-IN USER
    // --------------------------------------------------

    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    // --------------------------------------------------
    // READ REQUEST BODY
    // --------------------------------------------------

    const body = await req.json();

    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Enter the 6-digit verification code.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // GET USER FROM DATABASE
    // --------------------------------------------------

    if (!ObjectId.isValid(user.id)) {
      return NextResponse.json(
        { error: "Invalid user account." },
        { status: 400 }
      );
    }

    const db = await getDb();

    const existingUser =
      await db.collection("users").findOne({
        _id: new ObjectId(user.id),
        status: "active",
      });

    if (!existingUser) {
      return NextResponse.json(
        { error: "User not found." },
        { status: 404 }
      );
    }

    // --------------------------------------------------
    // GET TEMPORARY 2FA SECRET
    // --------------------------------------------------

    const pendingSecret =
      existingUser.twoFactorPendingSecret;

    if (!pendingSecret) {
      return NextResponse.json(
        {
          error:
            "Two-factor setup has not been started. Please scan the QR code first.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // VERIFY AUTHENTICATOR CODE
    // --------------------------------------------------

    const valid = await verifyTwoFactorCode(
      String(pendingSecret),
      parsed.data.code
    );

    if (!valid) {
      return NextResponse.json(
        {
          error:
            "Invalid verification code. Please check your authenticator app and try again.",
        },
        { status: 400 }
      );
    }

    // --------------------------------------------------
    // ENABLE 2FA
    // --------------------------------------------------

    await db.collection("users").updateOne(
      {
        _id: new ObjectId(user.id),
        status: "active",
      },
      {
        $set: {
          twoFactorEnabled: true,
          twoFactorSecret: String(pendingSecret),
          twoFactorEnabledAt: new Date(),
        },
        $unset: {
          twoFactorPendingSecret: "",
          twoFactorSetupStartedAt: "",
        },
      }
    );

    return NextResponse.json({
      success: true,
      message:
        "Two-factor authentication enabled successfully.",
    });
  } catch (error) {
    console.error("2FA enable failed:", error);

    return NextResponse.json(
      {
        error:
          "Unable to enable two-factor authentication.",
      },
      { status: 500 }
    );
  }
}