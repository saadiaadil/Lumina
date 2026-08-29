import { NextResponse } from "next/server";
import {
  sendEmail,
  verifyEmailConnection,
} from "@/lib/email";

export async function GET() {
  try {
    console.log("=================================");
    console.log("HOSTINGER SMTP TEST STARTED");
    console.log("=================================");

    await verifyEmailConnection();

    console.log("SMTP CONNECTION VERIFIED");

    const result = await sendEmail({
      to: "saadia@pacesyncsystems.com",
      subject: "Lumina SMTP Test",

      text:
        "This is a test email from Lumina using Hostinger SMTP.",

      html: `
        <div
          style="
            font-family: Arial, sans-serif;
            max-width: 560px;
            margin: 0 auto;
            padding: 30px;
            color: #12231d;
          "
        >

          <h1>Lumina SMTP Test</h1>

          <p>
            This email confirms that Lumina can successfully
            send emails through Hostinger SMTP.
          </p>

          <p>
            <strong>SMTP:</strong> Connected
          </p>

          <p>
            <strong>TLS:</strong> Enabled
          </p>

          <p>
            <strong>Provider:</strong> Hostinger
          </p>

          <hr />

          <p>
            This is only a test email.
          </p>

        </div>
      `,
    });

    console.log("EMAIL SENT");
    console.log("Message ID:", result.messageId);

    return NextResponse.json({
      success: true,
      message: "Test email sent successfully.",
      messageId: result.messageId,
    });
  } catch (error) {
    console.error("=================================");
    console.error("HOSTINGER SMTP TEST FAILED");
    console.error(error);
    console.error("=================================");

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : String(error),
      },
      {
        status: 500,
      }
    );
  }
}