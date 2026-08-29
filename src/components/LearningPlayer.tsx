"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { courses, lessons } from "@/lib/data";

const duration = 160;
const REQUIRED_LECTURES = 3;

const lessonItems = lessons.flatMap((module) =>
  module.items.filter((item) => !item.locked)
);

const defaultLesson = Math.max(
  0,
  lessonItems.findIndex((item) => item.active)
);

const learningGoals = [
  "Identify the point of view only you can bring to a story",
  "Turn broad ideas into a focused, memorable angle",
  "Pressure-test an angle against a real audience need",
];

const transcript = [
  {
    at: 0,
    label: "00:00",
    text: "A strong story does not begin with more information. It begins with a clear point of view.",
  },
  {
    at: 34,
    label: "00:34",
    text: "Your unique angle sits where your experience, your audience, and the change you want to create overlap.",
  },
  {
    at: 78,
    label: "01:18",
    text: "Start with the familiar idea, then ask what you believe about it that others may have missed.",
  },
  {
    at: 121,
    label: "02:01",
    text: "The best test is simple: can someone repeat your angle after hearing it once?",
  },
];

const starterDiscussion = [
  {
    initials: "NK",
    name: "Nora K.",
    text: "The overlap exercise helped me move from a topic to an actual point of view.",
  },
  {
    initials: "JM",
    name: "Jay M.",
    text: "I used the repeat-it-once test on my portfolio intro. It made the edit much easier.",
  },
];

type Tab =
  | "Overview"
  | "Notes"
  | "Resources"
  | "Transcript"
  | "Discussion";

type SaveState = "idle" | "saving" | "saved";

type ProgressRecord = {
  lessonId?: string;
  courseSlug?: string;
  completed?: boolean;
  percent?: number;
  ranges?: [number, number][];
};

type ProgressResponse = {
  progress?: ProgressRecord | ProgressRecord[] | null;
};

type DiscussionPost = {
  initials: string;
  name: string;
  text: string;
};

type AISummary = {
  summary: string;
  keyPoints: string[];
  takeaway: string;
};

function formatTime(value: number) {
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(
    2,
    "0"
  )}`;
}

function makeLessonId(title: string) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

export default function LearningPlayer() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const courseSlug =
    searchParams.get("course") || "brand-storytelling";

  const course =
    courses.find((item) => item.slug === courseSlug) || courses[0];

  const [selectedLesson, setSelectedLesson] =
    useState(defaultLesson);

  const [completedLessons, setCompletedLessons] = useState(0);

  const [totalLessons, setTotalLessons] =
    useState(lessonItems.length);

  const [playing, setPlaying] = useState(false);

  const [seconds, setSeconds] = useState(0);

  const [percent, setPercent] = useState(0);

  const [tab, setTab] = useState<Tab>("Overview");

  const [notes, setNotes] = useState("");

  const [saveState, setSaveState] =
    useState<SaveState>("idle");

  const [curriculumOpen, setCurriculumOpen] =
    useState(false);

  const [playbackRate, setPlaybackRate] =
    useState(1);

  const [muted, setMuted] = useState(false);

  const [captions, setCaptions] = useState(true);

  const [goals, setGoals] = useState<boolean[]>([
    false,
    false,
    false,
  ]);

  const [discussionText, setDiscussionText] =
    useState("");

  const [discussionPosts, setDiscussionPosts] =
    useState<DiscussionPost[]>(starterDiscussion);

  /*
   * --------------------------------------------------
   * LUMI AI SUMMARY
   * --------------------------------------------------
   */

  const [aiSummary, setAiSummary] =
    useState<AISummary | null>(null);

  const [summaryLoading, setSummaryLoading] =
    useState(false);

  const [summaryError, setSummaryError] =
    useState("");

  const ranges =
    useRef<[number, number][]>([]);

  const cursor = useRef(0);

  const notesReady = useRef(false);

  const videoRef =
    useRef<HTMLDivElement>(null);

  const currentLesson =
    lessonItems[selectedLesson] ||
    lessonItems[0];

  const lessonId = currentLesson
    ? makeLessonId(currentLesson.title)
    : "";

  const progressWidth = Math.min(
    100,
    Math.round((seconds / duration) * 100)
  );

  const lessonComplete = percent >= 70;

  /*
   * --------------------------------------------------
   * LOAD COURSE COMPLETION
   * --------------------------------------------------
   */

  const refreshCourseProgress =
    useCallback(async () => {
      try {
        const response = await fetch(
          `/api/progress?courseSlug=${encodeURIComponent(
            course.slug
          )}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }
        );

        if (!response.ok) {
          return;
        }

        const data =
          (await response.json()) as ProgressResponse;

        const records = Array.isArray(data.progress)
          ? data.progress
          : [];

        const completed = records.filter(
          (item: ProgressRecord) =>
            item.completed === true
        ).length;

        setCompletedLessons(completed);
        setTotalLessons(lessonItems.length);
      } catch (error) {
        console.error(
          "Unable to refresh course progress:",
          error
        );
      }
    }, [course.slug]);

  /*
   * --------------------------------------------------
   * SAVE CURRENT LESSON PROGRESS
   * --------------------------------------------------
   */

  const saveProgress = useCallback(
    async (nextRanges: [number, number][]) => {
      try {
        const response = await fetch(
          "/api/progress",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            credentials: "same-origin",
            body: JSON.stringify({
              courseSlug: course.slug,
              lessonId,
              duration,
              ranges: nextRanges,
            }),
          }
        );

        if (!response.ok) {
          return;
        }

        const data = await response.json();

        const savedProgress =
          data?.progress;

        setPercent(
          Number(savedProgress?.percent || 0)
        );

        ranges.current =
          Array.isArray(savedProgress?.ranges)
            ? savedProgress.ranges
            : nextRanges;

        if (
          savedProgress?.completed === true
        ) {
          await refreshCourseProgress();
        }
      } catch (error) {
        console.error(
          "Unable to save progress:",
          error
        );
      }
    },
    [
      course.slug,
      lessonId,
      refreshCourseProgress,
    ]
  );

  /*
   * --------------------------------------------------
   * LUMI AI VIDEO SUMMARY
   * --------------------------------------------------
   */

  async function generateAISummary() {
    if (seconds < 5) {
      setSummaryError(
        "Play the lesson for a few seconds before asking Lumi to summarize it."
      );
      return;
    }

    setSummaryLoading(true);
    setSummaryError("");

    try {
      /*
       * Only send transcript content that has already
       * been reached by the student.
       */
      const watchedTranscript =
        transcript.filter(
          (line) => line.at <= seconds
        );

      const response = await fetch(
        "/api/lumi/summarize",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          credentials: "same-origin",
          body: JSON.stringify({
            courseSlug: course.slug,
            lessonId,
            lessonTitle: currentLesson.title,
            currentTime: seconds,
            transcript: watchedTranscript,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data?.error ||
            "Unable to generate summary."
        );
      }

      setAiSummary({
        summary: data.summary || "",
        keyPoints: Array.isArray(
          data.keyPoints
        )
          ? data.keyPoints
          : [],
        takeaway: data.takeaway || "",
      });
    } catch (error) {
      console.error(
        "AI summary error:",
        error
      );

      setSummaryError(
        error instanceof Error
          ? error.message
          : "Unable to generate summary."
      );
    } finally {
      setSummaryLoading(false);
    }
  }

  /*
   * --------------------------------------------------
   * INITIAL COURSE PROGRESS
   * --------------------------------------------------
   */

  useEffect(() => {
    void refreshCourseProgress();
  }, [refreshCourseProgress]);

  /*
   * --------------------------------------------------
   * LOAD CURRENT LESSON PROGRESS
   * --------------------------------------------------
   */

  useEffect(() => {
    let cancelled = false;

    notesReady.current = false;

    setAiSummary(null);
    setSummaryError("");
    setSummaryLoading(false);

    window.queueMicrotask(() => {
      if (cancelled) {
        return;
      }

      const savedNotes =
        window.localStorage.getItem(
          `lumina-notes:${course.slug}:${lessonId}`
        ) || "";

      setNotes(savedNotes);
      setSaveState("idle");

      notesReady.current = true;
    });

    async function loadLessonProgress() {
      if (!lessonId) {
        return;
      }

      try {
        const response = await fetch(
          `/api/progress?courseSlug=${encodeURIComponent(
            course.slug
          )}&lessonId=${encodeURIComponent(
            lessonId
          )}`,
          {
            method: "GET",
            credentials: "same-origin",
            cache: "no-store",
          }
        );

        if (!response.ok) {
          return;
        }

        const data =
          (await response.json()) as ProgressResponse;

        if (
          cancelled ||
          !data.progress ||
          Array.isArray(data.progress)
        ) {
          return;
        }

        const savedRanges =
          Array.isArray(
            data.progress.ranges
          )
            ? data.progress.ranges
            : [];

        const lastRange =
          savedRanges[
            savedRanges.length - 1
          ];

        const end = Array.isArray(lastRange)
          ? Number(lastRange[1] || 0)
          : 0;

        ranges.current = savedRanges;

        cursor.current = end;

        setSeconds(end);

        setPercent(
          Number(
            data.progress.percent || 0
          )
        );
      } catch (error) {
        console.error(
          "Unable to load lesson progress:",
          error
        );
      }
    }

    void loadLessonProgress();

    return () => {
      cancelled = true;
    };
  }, [course.slug, lessonId]);

  /*
   * --------------------------------------------------
   * PLAYBACK TIMER
   * --------------------------------------------------
   */

  useEffect(() => {
    if (!playing) {
      return;
    }

    const delay = 1000 / playbackRate;

    const timer = window.setInterval(() => {
      const next = Math.min(
        duration,
        cursor.current + 1
      );

      cursor.current = next;

      setSeconds(next);

      ranges.current = [
        ...ranges.current,
        [
          Math.max(0, next - 1),
          next,
        ],
      ];

      /*
       * Save every 5 seconds.
       */

      if (
        next % 5 === 0 ||
        next === duration
      ) {
        void saveProgress(
          ranges.current
        );
      }

      /*
       * Stop when video reaches the end.
       */

      if (next === duration) {
        setPlaying(false);
      }
    }, delay);

    return () =>
      window.clearInterval(timer);
  }, [
    playing,
    playbackRate,
    saveProgress,
  ]);

  /*
   * --------------------------------------------------
   * NOTES
   * --------------------------------------------------
   */

  useEffect(() => {
    if (!notesReady.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      window.localStorage.setItem(
        `lumina-notes:${course.slug}:${lessonId}`,
        notes
      );

      setSaveState("saved");
    }, 650);

    return () =>
      window.clearTimeout(timer);
  }, [
    course.slug,
    lessonId,
    notes,
  ]);

  /*
   * --------------------------------------------------
   * RESET LESSON
   * --------------------------------------------------
   */

  function resetLessonState() {
    setPlaying(false);

    setSeconds(0);

    setPercent(0);

    setTab("Overview");

    setSaveState("idle");

    setGoals([
      false,
      false,
      false,
    ]);

    setAiSummary(null);
    setSummaryError("");
    setSummaryLoading(false);

    notesReady.current = false;

    cursor.current = 0;

    ranges.current = [];
  }

  /*
   * --------------------------------------------------
   * SELECT LESSON
   * --------------------------------------------------
   */

  function selectLesson(index: number) {
    resetLessonState();

    setSelectedLesson(index);

    setCurriculumOpen(false);
  }

  /*
   * --------------------------------------------------
   * CHANGE COURSE
   * --------------------------------------------------
   */

  function changeCourse(
    nextCourseSlug: string
  ) {
    resetLessonState();

    setSelectedLesson(defaultLesson);

    router.push(
      `/learn?course=${encodeURIComponent(
        nextCourseSlug
      )}`,
      {
        scroll: false,
      }
    );
  }

  /*
   * --------------------------------------------------
   * NOTES
   * --------------------------------------------------
   */

  function updateNotes(nextNotes: string) {
    notesReady.current = true;

    setNotes(nextNotes);

    setSaveState("saving");
  }

  /*
   * --------------------------------------------------
   * SEEK
   * --------------------------------------------------
   */

  function seek(next: number) {
    const bounded = Math.max(
      0,
      Math.min(duration, next)
    );

    cursor.current = bounded;

    setSeconds(bounded);
  }

  /*
   * --------------------------------------------------
   * DOWNLOAD RESOURCE
   * --------------------------------------------------
   */

  function downloadResource() {
    const worksheet = [
      "LUMINA - UNIQUE ANGLE WORKSHEET",
      "",
      "1. What subject are you exploring?",
      "",
      "2. What lived experience shapes your view?",
      "",
      "3. What does your audience need to see differently?",
      "",
      "4. Complete: Most people think ____, but I believe ____.",
      "",
      "5. Write your angle in one repeatable sentence.",
    ].join("\n");

    const url =
      URL.createObjectURL(
        new Blob(
          [worksheet],
          {
            type: "text/plain",
          }
        )
      );

    const anchor =
      document.createElement("a");

    anchor.href = url;

    anchor.download =
      "lumina-unique-angle-worksheet.txt";

    anchor.click();

    URL.revokeObjectURL(url);
  }

  /*
   * --------------------------------------------------
   * DISCUSSION
   * --------------------------------------------------
   */

  function addDiscussionPost(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const text =
      discussionText.trim();

    if (!text) {
      return;
    }

    setDiscussionPosts(
      (posts) => [
        {
          initials: "YO",
          name: "You",
          text,
        },
        ...posts,
      ]
    );

    setDiscussionText("");
  }

  /*
   * --------------------------------------------------
   * FULLSCREEN
   * --------------------------------------------------
   */

  async function toggleFullscreen() {
    if (!videoRef.current) {
      return;
    }

    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await videoRef.current.requestFullscreen();
    }
  }

  /*
   * --------------------------------------------------
   * QUIZ STATUS
   * --------------------------------------------------
   */

  const quizUnlocked =
    completedLessons >=
    REQUIRED_LECTURES;

  /*
   * --------------------------------------------------
   * UI
   * --------------------------------------------------
   */

  return (
    <div className="player-shell">
      <header className="player-top">
        <div className="player-top-left">
          <button
            type="button"
            className="player-icon-button curriculum-toggle"
            onClick={() =>
              setCurriculumOpen(
                (open) => !open
              )
            }
            aria-label="Toggle curriculum"
            aria-expanded={
              curriculumOpen
            }
            title="Curriculum"
          >
            <span aria-hidden="true">
              {curriculumOpen
                ? "×"
                : "☰"}
            </span>
          </button>

          <Link
            href="/dashboard"
            className="player-back-link"
          >
            <span aria-hidden="true">
              ←
            </span>

            <span>
              My learning
            </span>
          </Link>
        </div>

        <div className="player-course-select">
          <label htmlFor="course-select">
            Current course
          </label>

          <select
            id="course-select"
            value={course.slug}
            onChange={(event) =>
              changeCourse(
                event.target.value
              )
            }
          >
            {courses.map((item) => (
              <option
                key={item.slug}
                value={item.slug}
              >
                {item.title}
              </option>
            ))}
          </select>
        </div>

        <div
          className={`player-save-status ${
            lessonComplete
              ? "complete"
              : ""
          }`}
        >
          <span
            className="status-dot"
            aria-hidden="true"
          />

          <span>
            {lessonComplete
              ? "Lesson complete"
              : "Progress saved"}
          </span>

          <strong>
            {percent}%
          </strong>
        </div>
      </header>

      <div className="player-layout">
        <button
          type="button"
          aria-label="Close curriculum"
          className={`player-backdrop ${
            curriculumOpen
              ? "open"
              : ""
          }`}
          onClick={() =>
            setCurriculumOpen(false)
          }
        />

        <aside
          className={`lesson-sidebar ${
            curriculumOpen
              ? "open"
              : ""
          }`}
        >
          <div className="lesson-course">
            <span
              className="course-mini-art"
              style={{
                background:
                  course.color,
              }}
            >
              {course.glyph}
            </span>

            <div>
              <span className="lesson-course-label">
                Course
              </span>

              <b>
                {course.title}
              </b>

              <small>
                By{" "}
                {course.teacher}
              </small>
            </div>
          </div>

          <div className="course-overall">
            <div>
              <span>
                Your progress
              </span>

              <b>
                {completedLessons}{" "}
                of{" "}
                {totalLessons ||
                  course.lessons}{" "}
                lessons
              </b>
            </div>

            <div
              className="progress-bar"
              aria-label="Course progress"
            >
              <span
                style={{
                  width: `${
                    totalLessons
                      ? Math.round(
                          (completedLessons /
                            totalLessons) *
                            100
                        )
                      : 0
                  }%`,
                  background:
                    course.color,
                }}
              />
            </div>
          </div>

          <div
            style={{
              margin: "16px 18px",
              padding: "14px 16px",
              border:
                "1px solid rgba(255,255,255,.08)",
              borderRadius: 12,
              background:
                quizUnlocked
                  ? "rgba(190,255,70,.08)"
                  : "rgba(255,255,255,.03)",
            }}
          >
            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                marginBottom: 6,
              }}
            >
              {quizUnlocked
                ? "✓ Quiz unlocked"
                : "🔒 Quiz locked"}
            </div>

            <div
              style={{
                fontSize: 11,
                opacity: 0.75,
                lineHeight: 1.5,
              }}
            >
              {quizUnlocked
                ? "You completed the required 3 lectures."
                : `Complete ${
                    Math.max(
                      0,
                      REQUIRED_LECTURES -
                        completedLessons
                    )
                  } more lecture${
                    Math.max(
                      0,
                      REQUIRED_LECTURES -
                        completedLessons
                    ) === 1
                      ? ""
                      : "s"
                  } to unlock the quiz.`}
            </div>
          </div>

          <nav
            className="lesson-navigation"
            aria-label="Course curriculum"
          >
            {lessons.map((module) => (
              <section
                className="lesson-module"
                key={module.module}
              >
                <h2>
                  {module.module}
                </h2>

                {module.items.map(
                  (item) => {
                    const index =
                      lessonItems.findIndex(
                        (lesson) =>
                          lesson.title ===
                          item.title
                      );

                    const selected =
                      index ===
                      selectedLesson;

                    return (
                      <button
                        type="button"
                        disabled={
                          item.locked
                        }
                        onClick={() =>
                          index >= 0 &&
                          selectLesson(
                            index
                          )
                        }
                        className={`lesson-item ${
                          selected
                            ? "active"
                            : ""
                        } ${
                          item.done
                            ? "done"
                            : ""
                        }`}
                        key={item.title}
                        aria-current={
                          selected
                            ? "step"
                            : undefined
                        }
                      >
                        <span
                          className="lesson-state"
                          aria-hidden="true"
                        >
                          {item.done
                            ? "✓"
                            : item.locked
                            ? "•"
                            : selected
                            ? "▶"
                            : index + 1}
                        </span>

                        <span className="lesson-item-copy">
                          <strong>
                            {item.title}
                          </strong>

                          <small>
                            {item.time}
                          </small>
                        </span>

                        {item.locked && (
                          <span
                            className="lesson-lock"
                            aria-label="Locked"
                          >
                            Lock
                          </span>
                        )}
                      </button>
                    );
                  }
                )}
              </section>
            ))}
          </nav>
        </aside>

        <main className="video-area">
          <div className="lesson-workspace">
            <section
              ref={videoRef}
              className="video-box"
              style={
                {
                  "--course-accent":
                    course.color,
                } as React.CSSProperties
              }
              aria-label={`${currentLesson.title} lesson player`}
            >
              <div className="video-topline">
                <span>
                  {course.category}
                </span>

                <span>
                  Lesson{" "}
                  {selectedLesson + 1}
                </span>
              </div>

              <div className="video-stage-copy">
                <span className="video-stage-mark">
                  {course.glyph}
                </span>

                <p>
                  {currentLesson.title}
                </p>
              </div>

              <button
                type="button"
                aria-label={
                  playing
                    ? "Pause lesson"
                    : "Play lesson"
                }
                title={
                  playing
                    ? "Pause"
                    : "Play"
                }
                className="video-button"
                onClick={() =>
                  setPlaying(
                    (value) => !value
                  )
                }
              >
                <span aria-hidden="true">
                  {playing
                    ? "II"
                    : "▶"}
                </span>
              </button>

              {captions &&
                playing && (
                  <div className="video-caption">
                    A memorable
                    angle gives
                    your audience
                    one clear idea
                    to carry
                    forward.
                  </div>
                )}

              <div className="video-controls">
                <input
                  className="video-scrubber"
                  type="range"
                  min="0"
                  max={duration}
                  value={seconds}
                  onChange={(event) =>
                    seek(
                      Number(
                        event.target.value
                      )
                    )
                  }
                  aria-label="Lesson position"
                  style={
                    {
                      "--played": `${progressWidth}%`,
                    } as React.CSSProperties
                  }
                />

                <div className="video-control-row">
                  <div className="video-control-group">
                    <button
                      type="button"
                      className="control-button"
                      onClick={() =>
                        setPlaying(
                          (value) =>
                            !value
                        )
                      }
                      title={
                        playing
                          ? "Pause"
                          : "Play"
                      }
                      aria-label={
                        playing
                          ? "Pause"
                          : "Play"
                      }
                    >
                      {playing
                        ? "II"
                        : "▶"}
                    </button>

                    <button
                      type="button"
                      className="control-button"
                      onClick={() =>
                        seek(
                          seconds - 10
                        )
                      }
                      title="Back 10 seconds"
                      aria-label="Back 10 seconds"
                    >
                      10
                    </button>

                    <button
                      type="button"
                      className={`control-button ${
                        muted
                          ? "active"
                          : ""
                      }`}
                      onClick={() =>
                        setMuted(
                          (value) =>
                            !value
                        )
                      }
                      title={
                        muted
                          ? "Unmute"
                          : "Mute"
                      }
                      aria-label={
                        muted
                          ? "Unmute"
                          : "Mute"
                      }
                    >
                      {muted
                        ? "Mute"
                        : "Vol"}
                    </button>

                    <span className="video-time">
                      {formatTime(
                        seconds
                      )}{" "}
                      /{" "}
                      {formatTime(
                        duration
                      )}
                    </span>
                  </div>

                  <div className="video-control-group">
                    <select
                      value={
                        playbackRate
                      }
                      onChange={(event) =>
                        setPlaybackRate(
                          Number(
                            event.target.value
                          )
                        )
                      }
                      aria-label="Playback speed"
                      title="Playback speed"
                    >
                      {[
                        0.75,
                        1,
                        1.25,
                        1.5,
                        2,
                      ].map((rate) => (
                        <option
                          key={rate}
                          value={rate}
                        >
                          {rate}x
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      className={`control-button text-control ${
                        captions
                          ? "active"
                          : ""
                      }`}
                      onClick={() =>
                        setCaptions(
                          (value) =>
                            !value
                        )
                      }
                      title="Captions"
                      aria-label="Toggle captions"
                    >
                      CC
                    </button>

                    <button
                      type="button"
                      className="control-button"
                      onClick={
                        toggleFullscreen
                      }
                      title="Full screen"
                      aria-label="Full screen"
                    >
                      ⛶
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {/* ==================================================
                LUMI AI SUMMARY
               ================================================== */}

            <section
              style={{
                marginTop: 18,
                marginBottom: 18,
                padding: 18,
                borderRadius: 16,
                border:
                  "1px solid rgba(190,255,70,.15)",
                background:
                  "rgba(190,255,70,.025)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent:
                    "space-between",
                  gap: 16,
                  flexWrap: "wrap",
                }}
              >
                <div>
                  <span
                    className="content-label"
                  >
                    Lumi AI
                  </span>

                  <h3
                    style={{
                      margin:
                        "5px 0 4px",
                    }}
                  >
                    Understand what you watched
                  </h3>

                  <p
                    style={{
                      margin: 0,
                      fontSize: 13,
                      opacity: 0.65,
                    }}
                  >
                    Get a concise summary
                    of the lesson content
                    you've watched.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={
                    generateAISummary
                  }
                  disabled={
                    summaryLoading ||
                    seconds < 5
                  }
                  style={{
                    border: 0,
                    borderRadius: 10,
                    padding:
                      "11px 16px",
                    fontWeight: 700,
                    cursor:
                      summaryLoading ||
                      seconds < 5
                        ? "not-allowed"
                        : "pointer",
                    opacity:
                      summaryLoading ||
                      seconds < 5
                        ? 0.5
                        : 1,
                    background:
                      "#bfff46",
                    color:
                      "#101410",
                  }}
                >
                  {summaryLoading
                    ? "✨ Lumi is summarizing..."
                    : "✨ Summarize what I watched"}
                </button>
              </div>

              {seconds < 5 &&
                !aiSummary && (
                  <p
                    style={{
                      margin:
                        "10px 0 0",
                      fontSize: 12,
                      opacity: 0.55,
                    }}
                  >
                    Play the lesson for
                    at least 5 seconds to
                    enable the summary.
                  </p>
                )}

              {summaryError && (
                <div
                  style={{
                    marginTop: 14,
                    padding:
                      "11px 13px",
                    borderRadius: 10,
                    background:
                      "rgba(255,80,80,.08)",
                    border:
                      "1px solid rgba(255,80,80,.18)",
                    fontSize: 13,
                  }}
                >
                  {summaryError}
                </div>
              )}

              {aiSummary && (
                <div
                  style={{
                    marginTop: 20,
                    paddingTop: 20,
                    borderTop:
                      "1px solid rgba(255,255,255,.08)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent:
                        "space-between",
                      alignItems:
                        "flex-start",
                      gap: 16,
                      flexWrap: "wrap",
                    }}
                  >
                    <div>
                      <span
                        className="content-label"
                      >
                        AI GENERATED
                      </span>

                      <h3
                        style={{
                          margin:
                            "5px 0 0",
                        }}
                      >
                        Your lesson summary
                      </h3>
                    </div>

                    <span
                      style={{
                        fontSize: 12,
                        opacity: 0.55,
                      }}
                    >
                      Based on
                      watched content
                      up to{" "}
                      {formatTime(
                        seconds
                      )}
                    </span>
                  </div>

                  <div
                    style={{
                      marginTop: 18,
                    }}
                  >
                    <h4
                      style={{
                        margin:
                          "0 0 8px",
                      }}
                    >
                      Summary
                    </h4>

                    <p
                      style={{
                        margin: 0,
                        lineHeight:
                          1.7,
                      }}
                    >
                      {
                        aiSummary.summary
                      }
                    </p>
                  </div>

                  {aiSummary.keyPoints
                    .length > 0 && (
                    <div
                      style={{
                        marginTop: 20,
                      }}
                    >
                      <h4
                        style={{
                          margin:
                            "0 0 8px",
                        }}
                      >
                        Key points
                      </h4>

                      <ul
                        style={{
                          margin: 0,
                          paddingLeft: 20,
                        }}
                      >
                        {aiSummary.keyPoints.map(
                          (
                            point,
                            index
                          ) => (
                            <li
                              key={
                                index
                              }
                              style={{
                                marginBottom:
                                  8,
                                lineHeight:
                                  1.5,
                              }}
                            >
                              {point}
                            </li>
                          )
                        )}
                      </ul>
                    </div>
                  )}

                  {aiSummary.takeaway && (
                    <div
                      style={{
                        marginTop: 20,
                        padding:
                          "15px 17px",
                        borderRadius: 12,
                        background:
                          "rgba(255,255,255,.04)",
                      }}
                    >
                      <span
                        style={{
                          display:
                            "block",
                          fontSize: 11,
                          fontWeight: 800,
                          textTransform:
                            "uppercase",
                          letterSpacing:
                            ".08em",
                          opacity: 0.55,
                          marginBottom:
                            6,
                        }}
                      >
                        Key takeaway
                      </span>

                      <p
                        style={{
                          margin: 0,
                          lineHeight:
                            1.6,
                        }}
                      >
                        {
                          aiSummary.takeaway
                        }
                      </p>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={
                      generateAISummary
                    }
                    disabled={
                      summaryLoading
                    }
                    style={{
                      marginTop: 18,
                      padding:
                        "8px 12px",
                      border:
                        "1px solid rgba(255,255,255,.12)",
                      borderRadius: 8,
                      background:
                        "transparent",
                      color:
                        "inherit",
                      cursor:
                        summaryLoading
                          ? "not-allowed"
                          : "pointer",
                      opacity:
                        summaryLoading
                          ? 0.5
                          : 1,
                    }}
                  >
                    {summaryLoading
                      ? "Generating..."
                      : "↻ Regenerate summary"}
                  </button>
                </div>
              )}
            </section>

            <header className="player-heading">
              <div>
                <div className="lesson-breadcrumb">
                  Module 1{" "}
                  <span>/</span>{" "}
                  Foundations
                </div>

                <h1>
                  {currentLesson.title}
                </h1>

                <p>
                  {currentLesson.time}{" "}
                  lesson{" "}
                  <span aria-hidden="true">
                    ·
                  </span>{" "}
                  Progress saves
                  automatically
                </p>
              </div>

              <button
                type="button"
                className="notes-shortcut"
                onClick={() =>
                  setTab("Notes")
                }
              >
                <span aria-hidden="true">
                  +
                </span>

                Add a note
              </button>
            </header>

            <div
              className="player-tabs"
              role="tablist"
              aria-label="Lesson workspace"
            >
              {(
                [
                  "Overview",
                  "Notes",
                  "Resources",
                  "Transcript",
                  "Discussion",
                ] as Tab[]
              ).map((item) => (
                <button
                  type="button"
                  role="tab"
                  aria-selected={
                    tab === item
                  }
                  onClick={() =>
                    setTab(item)
                  }
                  className={`player-tab ${
                    tab === item
                      ? "active"
                      : ""
                  }`}
                  key={item}
                >
                  {item}

                  {item ===
                    "Notes" &&
                    notes.trim() && (
                      <span
                        className="tab-indicator"
                        aria-label="Has notes"
                      />
                    )}
                </button>
              ))}
            </div>

            <section
              className="player-content"
              role="tabpanel"
            >
              {tab ===
                "Overview" && (
                <div className="overview-layout">
                  <div className="lesson-summary">
                    <span className="content-label">
                      About this lesson
                    </span>

                    <h2>
                      Find the idea people
                      will remember.
                    </h2>

                    <p>
                      A clear angle is
                      the lens that makes
                      a familiar topic feel
                      distinct. In this
                      lesson, you will
                      shape one strong
                      point of view and
                      test whether it is
                      useful, specific,
                      and easy to repeat.
                    </p>

                    <div className="lesson-callout">
                      <span>
                        Key idea
                      </span>

                      <blockquote>
                        Specificity makes
                        a story feel
                        personal. A clear
                        point of view makes
                        it memorable.
                      </blockquote>
                    </div>
                  </div>

                  <div className="learning-goals">
                    <div className="goals-heading">
                      <div>
                        <span className="content-label">
                          Learning goals
                        </span>

                        <h3>
                          Before you
                          move on
                        </h3>
                      </div>

                      <strong>
                        {
                          goals.filter(
                            Boolean
                          ).length
                        }
                        /3
                      </strong>
                    </div>

                    {learningGoals.map(
                      (
                        goal,
                        index
                      ) => (
                        <label
                          className="goal-item"
                          key={goal}
                        >
                          <input
                            type="checkbox"
                            checked={
                              goals[
                                index
                              ]
                            }
                            onChange={() =>
                              setGoals(
                                (
                                  current
                                ) =>
                                  current.map(
                                    (
                                      value,
                                      itemIndex
                                    ) =>
                                      itemIndex ===
                                      index
                                        ? !value
                                        : value
                                  )
                              )
                            }
                          />

                          <span aria-hidden="true">
                            {goals[
                              index
                            ]
                              ? "✓"
                              : ""}
                          </span>

                          <b>
                            {goal}
                          </b>
                        </label>
                      )
                    )}
                  </div>
                </div>
              )}

              {tab === "Notes" && (
                <div className="notes-layout">
                  <div className="notes-heading">
                    <div>
                      <span className="content-label">
                        Private workspace
                      </span>

                      <h2>
                        Your lesson
                        notes
                      </h2>
                    </div>

                    <span
                      className={`note-save-state ${saveState}`}
                    >
                      {saveState ===
                      "saving"
                        ? "Saving..."
                        : saveState ===
                          "saved"
                        ? "Saved on this device"
                        : "Ready"}
                    </span>
                  </div>

                  <textarea
                    className="lesson-notes"
                    value={notes}
                    onChange={(event) =>
                      updateNotes(
                        event.target.value
                      )
                    }
                    placeholder="Capture an idea, question, or example while it is fresh..."
                  />

                  <div className="notes-footer">
                    <span>
                      {notes.length}{" "}
                      characters
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        updateNotes(
                          `${notes}${
                            notes
                              ? "\n\n"
                              : ""
                          }My angle: `
                        )
                      }
                    >
                      Insert reflection
                      prompt
                    </button>
                  </div>
                </div>
              )}

              {tab ===
                "Resources" && (
                <div className="resources-layout">
                  <div>
                    <span className="content-label">
                      Lesson materials
                    </span>

                    <h2>
                      Put the idea into
                      practice.
                    </h2>

                    <p>
                      Use the worksheet
                      to move from a broad
                      topic to one focused
                      angle you can test.
                    </p>
                  </div>

                  <div className="resource-row">
                    <span className="resource-type">
                      TXT
                    </span>

                    <div>
                      <b>
                        Unique angle
                        worksheet
                      </b>

                      <small>
                        5 prompts ·
                        Editable text
                        file
                      </small>
                    </div>

                    <button
                      type="button"
                      onClick={
                        downloadResource
                      }
                    >
                      Download ↓
                    </button>
                  </div>

                  <div className="resource-row">
                    <span className="resource-type">
                      TIP
                    </span>

                    <div>
                      <b>
                        The one-sentence
                        test
                      </b>

                      <small>
                        Complete: Most
                        people think
                        ____, but I
                        believe ____.
                      </small>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        setTab("Notes")
                      }
                    >
                      Try in notes →
                    </button>
                  </div>
                </div>
              )}

              {tab ===
                "Transcript" && (
                <div className="transcript-layout">
                  <div className="transcript-heading">
                    <div>
                      <span className="content-label">
                        Read along
                      </span>

                      <h2>
                        Lesson
                        transcript
                      </h2>
                    </div>

                    <span>
                      {
                        transcript.length
                      }{" "}
                      key moments
                    </span>
                  </div>

                  {transcript.map(
                    (line) => (
                      <button
                        type="button"
                        className={`transcript-line ${
                          seconds >=
                            line.at &&
                          seconds <
                            line.at +
                              34
                            ? "active"
                            : ""
                        }`}
                        onClick={() =>
                          seek(line.at)
                        }
                        key={line.at}
                      >
                        <time>
                          {line.label}
                        </time>

                        <span>
                          {line.text}
                        </span>
                      </button>
                    )
                  )}
                </div>
              )}

              {tab ===
                "Discussion" && (
                <div className="discussion-layout">
                  <div className="discussion-heading">
                    <div>
                      <span className="content-label">
                        Learning together
                      </span>

                      <h2>
                        Lesson
                        discussion
                      </h2>
                    </div>

                    <span>
                      {
                        discussionPosts.length
                      }{" "}
                      contributions
                    </span>
                  </div>

                  <form
                    className="discussion-form"
                    onSubmit={
                      addDiscussionPost
                    }
                  >
                    <textarea
                      value={
                        discussionText
                      }
                      onChange={(event) =>
                        setDiscussionText(
                          event.target
                            .value
                        )
                      }
                      maxLength={500}
                      placeholder="Share an insight or ask a thoughtful question..."
                    />

                    <div>
                      <span>
                        {
                          discussionText.length
                        }
                        /500
                      </span>

                      <button
                        type="submit"
                        disabled={
                          !discussionText.trim()
                        }
                      >
                        Post to
                        discussion
                      </button>
                    </div>
                  </form>

                  <div className="discussion-posts">
                    {discussionPosts.map(
                      (
                        post,
                        index
                      ) => (
                        <article
                          className="discussion-post"
                          key={`${post.name}-${index}`}
                        >
                          <span className="discussion-avatar">
                            {
                              post.initials
                            }
                          </span>

                          <div>
                            <b>
                              {post.name}
                            </b>

                            <small>
                              {index ===
                                0 &&
                              post.name ===
                                "You"
                                ? "Just now"
                                : "Earlier today"}
                            </small>

                            <p>
                              {post.text}
                            </p>
                          </div>
                        </article>
                      )
                    )}
                  </div>
                </div>
              )}
            </section>

            <footer className="player-next">
              <button
                type="button"
                className="lesson-nav-button previous"
                disabled={
                  selectedLesson ===
                  0
                }
                onClick={() =>
                  selectLesson(
                    selectedLesson - 1
                  )
                }
              >
                <span aria-hidden="true">
                  ←
                </span>

                <span>
                  <small>
                    Previous lesson
                  </small>

                  <b>
                    {selectedLesson >
                    0
                      ? lessonItems[
                          selectedLesson -
                            1
                        ].title
                      : "Course introduction"}
                  </b>
                </span>
              </button>

              <button
                type="button"
                className="lesson-nav-button next"
                disabled={
                  selectedLesson >=
                    lessonItems.length -
                      1 ||
                  !lessonComplete
                }
                onClick={() =>
                  selectLesson(
                    selectedLesson + 1
                  )
                }
              >
                <span>
                  <small>
                    {lessonComplete
                      ? "Up next"
                      : `Watch ${Math.max(
                          0,
                          70 - percent
                        )}% more to continue`}
                  </small>

                  <b>
                    {selectedLesson <
                    lessonItems.length -
                      1
                      ? lessonItems[
                          selectedLesson +
                            1
                        ].title
                      : "Module complete"}
                  </b>
                </span>

                <span aria-hidden="true">
                  →
                </span>
              </button>
            </footer>
          </div>
        </main>
      </div>
    </div>
  );
}