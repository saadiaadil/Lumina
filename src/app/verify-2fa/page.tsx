"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function VerifyTwoFactorPage() {
  const router = useRouter();

  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (busy) return;

    setError("");

    if (!/^\d{6}$/.test(code)) {
      setError("Please enter the 6-digit authentication code.");
      return;
    }

    setBusy(true);

    try {
      const response = await fetch(
        "/api/auth/2fa/verify",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({ code }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error ||
            "Unable to verify your authentication code."
        );
      }

      router.replace("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to verify your code."
      );

      setCode("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main
      style={{
        maxWidth: 480,
        margin: "100px auto",
        padding: 24,
      }}
    >
      <h1>Two-factor authentication</h1>

      <p>
        Enter the 6-digit code from your
        authenticator app.
      </p>

      <form onSubmit={submit}>
        <label htmlFor="code">
          Authentication code
        </label>

        <input
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(event) =>
            setCode(
              event.target.value
                .replace(/\D/g, "")
                .slice(0, 6)
            )
          }
          placeholder="000000"
          autoFocus
          required
        />

        {error && (
          <p style={{ color: "red" }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy || code.length !== 6}
        >
          {busy
            ? "Verifying..."
            : "Verify & Continue"}
        </button>
      </form>

      <button
        type="button"
        onClick={() => router.replace("/login")}
      >
        Back to login
      </button>
    </main>
  );
}