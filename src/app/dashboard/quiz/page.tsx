"use client";

import { useEffect, useState } from "react";
import { DashboardShell } from "@/components/DashboardShell";

const qs = [
  {
    q: "What makes a brand story memorable?",
    a: [
      "A long list of features",
      "A clear human truth and emotional tension",
      "Complicated language",
      "Following every trend",
    ],
  },
  {
    q: "A useful unique-angle prompt is…",
    a: [
      "What does everyone say?",
      "How can I sound formal?",
      "Most people believe __, but I’ve learned __",
      "Which logo should I copy?",
    ],
  },
  {
    q: "The audience should be positioned as…",
    a: [
      "The hero of the story",
      "A passive observer",
      "The competitor",
      "The narrator",
    ],
  },
];

type Result = {
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  attempt: number;
};

type QuizStatus = {
  unlocked: boolean;
  completedLectures: number;
  requiredLectures: number;
  remainingLectures: number;
};

export default function Quiz() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  const [status, setStatus] =
    useState<QuizStatus | null>(null);

  const [loadingStatus, setLoadingStatus] =
    useState(true);

  const [submitting, setSubmitting] =
    useState(false);

  useEffect(() => {
    async function loadQuizStatus() {
      try {
        setLoadingStatus(true);
        setError("");

        const response = await fetch(
          "/api/quiz/status",
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.error ||
              "Unable to check quiz availability."
          );
        }

        setStatus({
          unlocked: data.unlocked === true,
          completedLectures:
            Number(data.completedLectures) || 0,
          requiredLectures:
            Number(data.requiredLectures) || 3,
          remainingLectures:
            Number(data.remainingLectures) || 0,
        });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to check quiz availability."
        );
      } finally {
        setLoadingStatus(false);
      }
    }

    loadQuizStatus();
  }, []);

  async function answer(value: number) {
    if (submitting) return;

    const nextAnswers = [
      ...answers,
      value,
    ];

    setAnswers(nextAnswers);

    if (step < qs.length - 1) {
      setStep(step + 1);
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const response = await fetch(
        "/api/quiz",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({
            quizId: "story-foundations",
            answers: nextAnswers,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error ||
            "Unable to submit quiz."
        );
      }

      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to submit quiz."
      );
    } finally {
      setSubmitting(false);
    }
  }

  function retry() {
    setStep(0);
    setAnswers([]);
    setResult(null);
    setError("");
  }

  return (
    <DashboardShell active="Quizzes">
      <main className="dash-main">

        <div className="dash-top">
          <div>
            <div className="eyebrow">
              Module 1 assessment
            </div>

            <h1>
              Story foundations quiz
            </h1>
          </div>

          <span className="tag">
            3 attempts maximum
          </span>
        </div>

        <div
          className="content-card"
          style={{
            maxWidth: 720,
            margin: "40px auto",
          }}
        >

          {/* LOADING */}

          {loadingStatus && (
            <div
              style={{
                textAlign: "center",
                padding: 50,
              }}
            >
              <div className="eyebrow">
                Checking access
              </div>

              <h2
                className="display"
                style={{
                  fontSize: 32,
                  marginTop: 10,
                }}
              >
                Checking your progress...
              </h2>
            </div>
          )}

          {/* ERROR */}

          {!loadingStatus &&
            error &&
            !result && (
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

          {/* LOCKED */}

          {!loadingStatus &&
            !error &&
            status &&
            status.unlocked === false &&
            !result && (
              <div
                style={{
                  textAlign: "center",
                  padding: 45,
                }}
              >
                <div
                  style={{
                    fontSize: 55,
                    marginBottom: 15,
                  }}
                >
                  🔒
                </div>

                <div className="eyebrow">
                  Quiz locked
                </div>

                <h2
                  className="display"
                  style={{
                    fontSize: 40,
                    marginTop: 10,
                  }}
                >
                  Keep learning.
                </h2>

                <p
                  className="section-desc"
                  style={{
                    maxWidth: 500,
                    margin: "15px auto",
                  }}
                >
                  Complete{" "}
                  <b>
                    {status.remainingLectures}
                  </b>{" "}
                  more lecture
                  {status.remainingLectures !== 1
                    ? "s"
                    : ""}{" "}
                  to unlock this quiz.
                </p>

                <div
                  style={{
                    marginTop: 30,
                    padding: 20,
                    borderRadius: 14,
                    background: "#f5f3ff",
                  }}
                >
                  <strong>
                    {status.completedLectures} /{" "}
                    {status.requiredLectures}
                  </strong>

                  <div
                    style={{
                      marginTop: 12,
                      height: 8,
                      background: "#e5e1ff",
                      borderRadius: 10,
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${
                          Math.min(
                            100,
                            (status.completedLectures /
                              status.requiredLectures) *
                              100
                          )
                        }%`,
                        height: "100%",
                        background: "#7759ff",
                        borderRadius: 10,
                      }}
                    />
                  </div>

                  <p
                    style={{
                      marginTop: 10,
                      fontSize: 13,
                    }}
                  >
                    lectures completed
                  </p>
                </div>
              </div>
            )}

          {/* UNLOCKED */}

          {!loadingStatus &&
            !error &&
            status?.unlocked === true &&
            !result && (
              <>
                <div
                  style={{
                    marginBottom: 25,
                    padding: "12px 16px",
                    borderRadius: 12,
                    background: "#e6f7ec",
                    color: "#14532d",
                    fontSize: 13,
                  }}
                >
                  ✓ Quiz unlocked — you have
                  completed{" "}
                  <b>
                    {status.completedLectures}
                  </b>{" "}
                  of{" "}
                  <b>
                    {status.requiredLectures}
                  </b>{" "}
                  required lectures.
                </div>

                <b
                  style={{
                    fontSize: 11,
                  }}
                >
                  QUESTION {step + 1} OF{" "}
                  {qs.length}
                </b>

                <div
                  className="progress-bar"
                  style={{
                    marginTop: 10,
                  }}
                >
                  <span
                    style={{
                      width: `${
                        ((step + 1) /
                          qs.length) *
                        100
                      }%`,
                      background: "#7759ff",
                    }}
                  />
                </div>

                <h2
                  className="display"
                  style={{
                    fontSize: 34,
                    marginTop: 35,
                  }}
                >
                  {qs[step].q}
                </h2>

                <div
                  style={{
                    marginTop: 25,
                  }}
                >
                  {qs[step].a.map(
                    (option, index) => (
                      <button
                        key={option}
                        className="quiz-option"
                        style={{
                          width: "100%",
                          textAlign: "left",
                        }}
                        onClick={() =>
                          answer(index)
                        }
                        disabled={submitting}
                      >
                        <b>
                          {String.fromCharCode(
                            65 + index
                          )}
                        </b>

                        &nbsp; {option}
                      </button>
                    )
                  )}
                </div>

                {submitting && (
                  <p
                    style={{
                      textAlign: "center",
                      marginTop: 20,
                      fontSize: 13,
                    }}
                  >
                    Submitting your answers...
                  </p>
                )}
              </>
            )}

          {/* RESULT */}

          {!loadingStatus &&
            result && (
              <div
                style={{
                  textAlign: "center",
                  padding: 30,
                }}
              >
                <div
                  style={{
                    fontSize: 55,
                  }}
                >
                  {result.passed
                    ? "✦"
                    : "↻"}
                </div>

                <h2
                  className="display"
                  style={{
                    fontSize: 40,
                  }}
                >
                  {result.passed
                    ? "Beautiful work!"
                    : "Almost there."}
                </h2>

                <p>
                  Your server-verified score is{" "}
                  <b>
                    {result.score} /{" "}
                    {result.total} (
                    {result.percent}%)
                  </b>
                  .
                </p>

                <p
                  style={{
                    marginTop: 8,
                    fontSize: 13,
                  }}
                >
                  Attempt {result.attempt} of 3
                </p>

                {result.attempt < 3 && (
                  <button
                    onClick={retry}
                    className="btn btn-dark"
                    style={{
                      marginTop: 25,
                    }}
                  >
                    Try another attempt
                  </button>
                )}
              </div>
            )}

        </div>
      </main>
    </DashboardShell>
  );
}