"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Logo } from "./Site";

export function AuthForm({
  signup = false,
}: {
  signup?: boolean;
}) {
  const router = useRouter();

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (busy) return;

    setBusy(true);
    setError("");

    try {
      const body = Object.fromEntries(
        new FormData(event.currentTarget)
      );

      const response = await fetch(
        `/api/auth/${signup ? "signup" : "login"}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify(body),
        }
      );

      const contentType =
        response.headers.get("content-type") || "";

      const data = contentType.includes("application/json")
        ? await response.json()
        : null;

      console.log("AUTH RESPONSE:", data);

      // --------------------------------------------
      // SERVER ERROR
      // --------------------------------------------
      if (!response.ok) {
        throw new Error(
          data?.error ||
            `Request failed (${response.status})`
        );
      }

      // --------------------------------------------
      // 2FA LOGIN FLOW
      // --------------------------------------------
      //
      // The login API returns:
      //
      // {
      //   requiresTwoFactor: true
      // }
      //
      // when the user's account has 2FA enabled.
      //
      // At this point the password has already been
      // verified, but the normal session has NOT been
      // created yet.
      //
      // The backend has created the temporary:
      //
      // lumina_2fa_pending
      //
      // cookie.
      //
      if (
        !signup &&
        data?.requiresTwoFactor === true
      ) {
        console.log(
          "2FA required → redirecting to /verify-2fa"
        );

        router.push("/verify-2fa");

        return;
      }

      // --------------------------------------------
      // NORMAL LOGIN / SIGNUP FLOW
      // --------------------------------------------
      //
      // Users without 2FA come directly here.
      //
      const next = new URLSearchParams(
        window.location.search
      ).get("next");

      const destination =
        next?.startsWith("/")
          ? next
          : "/dashboard";

      console.log(
        "Authentication successful →",
        destination
      );

      router.push(destination);
      router.refresh();
    } catch (err) {
      console.error("AUTH ERROR:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the server. Please try again."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      {/* ------------------------------------------ */}
      {/* LEFT SIDE */}
      {/* ------------------------------------------ */}

      <aside className="auth-art">
        <Logo light />

        <div className="auth-quote">
          The beautiful thing about learning is that
          nobody can take it away from you.

          <small
            style={{
              display: "block",
              fontFamily: "var(--font-manrope)",
              fontSize: 12,
              marginTop: 18,
              color: "#b9c5bf",
            }}
          >
            - B.B. King
          </small>
        </div>

        <div
          style={{
            position: "relative",
            zIndex: 2,
            fontSize: 12,
          }}
        >
          Join 24,000+ curious minds
        </div>
      </aside>

      {/* ------------------------------------------ */}
      {/* FORM */}
      {/* ------------------------------------------ */}

      <main className="auth-form">
        <form
          className="form-box"
          onSubmit={submit}
        >
          {/* -------------------------------------- */}
          {/* HEADER */}
          {/* -------------------------------------- */}

          <div className="eyebrow">
            {signup
              ? "Your next chapter"
              : "Welcome back"}
          </div>

          <h1>
            {signup
              ? "Start learning."
              : "Good to see you."}
          </h1>

          <p>
            {signup
              ? "Create your secure Lumina account - no card needed."
              : "Pick up right where your curiosity left off."}
          </p>

          {/* -------------------------------------- */}
          {/* NAME - SIGNUP ONLY */}
          {/* -------------------------------------- */}

          {signup && (
            <div className="field">
              <label htmlFor="name">
                FULL NAME
              </label>

              <input
                id="name"
                name="name"
                required
                minLength={2}
                autoComplete="name"
                placeholder="Amina Khalid"
              />
            </div>
          )}

          {/* -------------------------------------- */}
          {/* EMAIL */}
          {/* -------------------------------------- */}

          <div className="field">
            <label htmlFor="email">
              EMAIL ADDRESS
            </label>

            <input
              id="email"
              name="email"
              required
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
            />
          </div>

          {/* -------------------------------------- */}
          {/* PASSWORD */}
          {/* -------------------------------------- */}

          <div className="field">
            <label htmlFor="password">
              PASSWORD
            </label>

            <input
              id="password"
              name="password"
              required
              minLength={signup ? 8 : 1}
              type="password"
              autoComplete={
                signup
                  ? "new-password"
                  : "current-password"
              }
              placeholder={
                signup
                  ? "At least 8 characters"
                  : "Your password"
              }
            />
          </div>

          {/* -------------------------------------- */}
          {/* ERROR */}
          {/* -------------------------------------- */}

          {error && (
            <div
              className="notice"
              style={{
                background: "#ffe5e0",
              }}
              role="alert"
            >
              {error}
            </div>
          )}

          {/* -------------------------------------- */}
          {/* SUBMIT */}
          {/* -------------------------------------- */}

          <button
            disabled={busy}
            className="btn btn-dark"
            type="submit"
          >
            {busy
              ? "Please wait..."
              : signup
                ? "Create my account"
                : "Continue learning"}
          </button>

          {/* -------------------------------------- */}
          {/* SWITCH LOGIN / SIGNUP */}
          {/* -------------------------------------- */}

          <p
            style={{
              fontSize: 12,
              textAlign: "center",
            }}
          >
            {signup ? (
              <>
                Already have an account?{" "}
                <Link href="/login">
                  Log in
                </Link>
              </>
            ) : (
              <>
                New to Lumina?{" "}
                <Link href="/signup">
                  Create an account
                </Link>
              </>
            )}
          </p>
        </form>
      </main>
    </div>
  );
}