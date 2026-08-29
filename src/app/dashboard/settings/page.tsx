"use client";

import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";

type User = {
  name: string;
  email: string;
  role: string;
  twoFactorEnabled?: boolean;
};

export default function Settings() {
  const [user, setUser] = useState<User | null>(null);

  const [qrCode, setQrCode] = useState("");
  const [secret, setSecret] = useState("");

  const [code, setCode] = useState("");

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [loading2FA, setLoading2FA] = useState(false);
  const [enabling, setEnabling] = useState(false);

  // --------------------------------------------------
  // LOAD CURRENT USER
  // --------------------------------------------------

  useEffect(() => {
    async function loadUser() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "same-origin",
          cache: "no-store",
        });

        if (!response.ok) {
          return;
        }

        const data = await response.json();

        if (data?.user) {
          setUser(data.user);
        }
      } catch {
        // Ignore initial user-loading errors.
      }
    }

    loadUser();
  }, []);

  // --------------------------------------------------
  // SETUP 2FA
  // --------------------------------------------------

  async function setup2FA() {
    if (loading2FA) {
      return;
    }

    setLoading2FA(true);
    setError("");
    setMessage("");
    setCode("");

    try {
      const response = await fetch("/api/auth/2fa/setup", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
        },
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error || "Unable to setup two-factor authentication."
        );
      }

      setQrCode(String(data.qrCode || data.qr || ""));
      setSecret(String(data.secret || ""));

      if (!data.qrCode && !data.qr) {
        throw new Error("The server did not return a QR code.");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to setup two-factor authentication."
      );
    } finally {
      setLoading2FA(false);
    }
  }

  // --------------------------------------------------
  // ENABLE 2FA
  // --------------------------------------------------

  async function enable2FA() {
    setError("");
    setMessage("");

    // Always normalize the code before validation.
    const normalizedCode = code.replace(/\D/g, "").slice(0, 6);

    setCode(normalizedCode);

    if (!/^\d{6}$/.test(normalizedCode)) {
      setError("Enter the 6-digit verification code.");
      return;
    }

    if (enabling) {
      return;
    }

    setEnabling(true);

    try {
      const response = await fetch("/api/auth/2fa/enable", {
        method: "POST",
        credentials: "same-origin",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          code: normalizedCode,
        }),
      });

      const contentType =
        response.headers.get("content-type") || "";

      const data = contentType.includes("application/json")
        ? await response.json()
        : null;

      if (!response.ok) {
        throw new Error(
          data?.error ||
            `Unable to enable 2FA (${response.status}).`
        );
      }

      // 2FA successfully enabled.
      setUser((current) =>
        current
          ? {
              ...current,
              twoFactorEnabled: true,
            }
          : current
      );

      setMessage(
        "✓ Two-factor authentication is now enabled."
      );

      setQrCode("");
      setSecret("");
      setCode("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to enable two-factor authentication."
      );
    } finally {
      setEnabling(false);
    }
  }

  // --------------------------------------------------
  // RENDER
  // --------------------------------------------------

  return (
    <DashboardShell active="Settings">
      <main className="dash-main">

        {/* PAGE HEADER */}
        <div className="dash-top">
          <div>
            <div className="eyebrow">Your account</div>
            <h1>Settings</h1>
          </div>
        </div>

        {/* PROFILE */}
        <section
          className="content-card"
          style={{ maxWidth: 720 }}
        >
          <h2
            className="display"
            style={{ fontSize: 34 }}
          >
            Profile
          </h2>

          <p className="section-desc">
            Your account details are used to secure your
            learning progress and submissions.
          </p>

          <div className="field">
            <label htmlFor="fullName">
              FULL NAME
            </label>

            <input
              id="fullName"
              value={user?.name || "Loading..."}
              readOnly
            />
          </div>

          <div className="field">
            <label htmlFor="email">
              EMAIL ADDRESS
            </label>

            <input
              id="email"
              value={user?.email || "Loading..."}
              readOnly
            />
          </div>

          <div className="field">
            <label htmlFor="accountType">
              ACCOUNT TYPE
            </label>

            <input
              id="accountType"
              value={user?.role || "Loading..."}
              readOnly
            />
          </div>
        </section>

        {/* 2FA */}
        <section
          className="content-card"
          style={{
            maxWidth: 720,
            marginTop: 24,
          }}
        >
          <h2
            className="display"
            style={{ fontSize: 34 }}
          >
            Two-factor authentication
          </h2>

          <p className="section-desc">
            Add an extra layer of security to your Lumina
            account using an authenticator app.
          </p>

          {/* ALREADY ENABLED */}
          {user?.twoFactorEnabled ? (
            <div
              className="notice"
              style={{
                background: "#e6f7ec",
                color: "#14532d",
                marginTop: 20,
              }}
              role="status"
            >
              ✓ Two-factor authentication is enabled.
            </div>
          ) : (
            <>
              {/* SETUP BUTTON */}
              {!qrCode && (
                <button
                  type="button"
                  className="btn btn-dark"
                  onClick={setup2FA}
                  disabled={loading2FA}
                  style={{ marginTop: 10 }}
                >
                  {loading2FA
                    ? "Preparing..."
                    : "Set up 2FA"}
                </button>
              )}

              {/* QR + VERIFICATION */}
              {qrCode && (
                <div style={{ marginTop: 24 }}>

                  <h3>
                    1. Scan this QR code
                  </h3>

                  <p className="section-desc">
                    Open Google Authenticator,
                    Microsoft Authenticator, or another
                    TOTP authenticator and scan this code.
                  </p>

                  <img
                    src={qrCode}
                    alt="Two-factor authentication QR code"
                    style={{
                      width: 220,
                      height: 220,
                      marginTop: 16,
                      border: "1px solid #ddd",
                      borderRadius: 12,
                      display: "block",
                    }}
                  />

                  {/* MANUAL SECRET */}
                  {secret && (
                    <div style={{ marginTop: 20 }}>
                      <label htmlFor="manualSecret">
                        MANUAL SETUP KEY
                      </label>

                      <input
                        id="manualSecret"
                        value={secret}
                        readOnly
                        style={{ marginTop: 8 }}
                      />
                    </div>
                  )}

                  {/* CODE */}
                  <div
                    className="field"
                    style={{ marginTop: 24 }}
                  >
                    <label htmlFor="twoFactorCode">
                      2. ENTER THE 6-DIGIT CODE
                    </label>

                    <input
                      id="twoFactorCode"
                      name="twoFactorCode"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={code}
                      placeholder="123456"
                      onChange={(event) => {
                        const value = event.target.value
                          .replace(/\D/g, "")
                          .slice(0, 6);

                        setCode(value);
                        setError("");
                        setMessage("");
                      }}
                    />

                    <small
                      style={{
                        display: "block",
                        marginTop: 8,
                        opacity: 0.7,
                      }}
                    >
                      Enter the current 6-digit code
                      shown in your authenticator app.
                    </small>
                  </div>

                  {/* ENABLE */}
                  <button
                    type="button"
                    className="btn btn-dark"
                    onClick={enable2FA}
                    disabled={
                      enabling ||
                      !/^\d{6}$/.test(code)
                    }
                  >
                    {enabling
                      ? "Verifying..."
                      : "Verify & Enable 2FA"}
                  </button>
                </div>
              )}
            </>
          )}

          {/* ERROR */}
          {error && (
            <div
              className="notice"
              style={{
                background: "#ffe5e0",
                marginTop: 20,
              }}
              role="alert"
            >
              {error}
            </div>
          )}

          {/* SUCCESS */}
          {message && (
            <div
              className="notice"
              style={{
                background: "#e6f7ec",
                color: "#14532d",
                marginTop: 20,
              }}
              role="status"
            >
              {message}
            </div>
          )}
        </section>
      </main>
    </DashboardShell>
  );
}