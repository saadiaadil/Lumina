import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { ObjectId } from "mongodb";

import { getCurrentUser } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";
import {
  createTwoFactorSecret,
  createTwoFactorUri,
} from "@/lib/2fa";

export async function POST() {
  try {
    const user = await getCurrentUser();

    if (!user) {
      return NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 }
      );
    }

    const db = await getDb();

    const existingUser = await db.collection("users").findOne({
      _id: new ObjectId(user.id),
      status: "active",
    });

    if (!existingUser) {
      return NextResponse.json(
        { error: "User not found." },
        { status: 404 }
      );
    }

    if (existingUser.twoFactorEnabled === true) {
      return NextResponse.json(
        {
          error:
            "Two-factor authentication is already enabled.",
        },
        { status: 409 }
      );
    }

    const secret = createTwoFactorSecret();

    const uri = createTwoFactorUri(
      secret,
      String(existingUser.email)
    );

    const qrCode = await QRCode.toDataURL(uri);

    await db.collection("users").updateOne(
      {
        _id: new ObjectId(user.id),
      },
      {
        $set: {
          twoFactorPendingSecret: secret,
          twoFactorSetupStartedAt: new Date(),
        },
      }
    );

    return NextResponse.json({
      qrCode,
      secret,
      email: existingUser.email,
    });
  } catch (error) {
    console.error("2FA setup failed:", error);

    return NextResponse.json(
      {
        error:
          "Unable to set up two-factor authentication.",
      },
      { status: 500 }
    );
  }
}