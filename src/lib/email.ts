import nodemailer from "nodemailer";

function getTransporter() {
  const smtpHost = process.env.SMTP_HOST;
  const smtpPort = Number(process.env.SMTP_PORT || 465);
  const smtpSecure = process.env.SMTP_SECURE !== "false";
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;

  if (!smtpHost) {
    throw new Error("SMTP_HOST is not configured");
  }

  if (!smtpUser) {
    throw new Error("SMTP_USER is not configured");
  }

  if (!smtpPass) {
    throw new Error("SMTP_PASS is not configured");
  }

  return nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpSecure,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });
}

export async function verifyEmailConnection() {
  const transporter = getTransporter();

  await transporter.verify();

  return true;
}

export async function sendEmail({
  to,
  subject,
  html,
  text,
}: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}) {
  const transporter = getTransporter();

  const smtpUser = process.env.SMTP_USER;

  const result = await transporter.sendMail({
    from: `"Lumina" <${smtpUser}>`,
    to,
    subject,
    text,
    html,
  });

  return result;
}

export function verificationEmail(
  name: string,
  url: string
) {
  return {
    subject: "Verify your Lumina email",

    html: `
      <div
        style="
          font-family: Arial, sans-serif;
          max-width: 560px;
          margin: 0 auto;
          padding: 24px;
          color: #12231d;
        "
      >
        <h1>Welcome to Lumina, ${name}</h1>

        <p>
          Confirm your email to activate learning progress,
          certificates, and account recovery.
        </p>

        <p>
          <a
            style="
              display: inline-block;
              background: #12231d;
              color: white;
              padding: 14px 20px;
              border-radius: 10px;
              text-decoration: none;
            "
            href="${url}"
          >
            Verify my email
          </a>
        </p>

        <p>This link expires in 24 hours.</p>
      </div>
    `,
  };
}

export function quizUnlockedEmail(
  name: string,
  quizUrl: string
) {
  return {
    subject: "Your Lumina quiz is now unlocked",

    html: `
      <div
        style="
          font-family: Arial, sans-serif;
          max-width: 560px;
          margin: 0 auto;
          padding: 24px;
          color: #12231d;
        "
      >
        <h1>Your quiz is unlocked, ${name}!</h1>

        <p>
          Great work. You've completed the required
          lectures for this module.
        </p>

        <p>
          Your <strong>Story Foundations Quiz</strong>
          is now available.
        </p>

        <p>
          <a
            style="
              display: inline-block;
              background: #12231d;
              color: white;
              padding: 14px 20px;
              border-radius: 10px;
              text-decoration: none;
            "
            href="${quizUrl}"
          >
            Take the quiz
          </a>
        </p>

        <p>
          Keep going — you're making great progress!
        </p>

        <p>— Lumina</p>
      </div>
    `,
  };
}