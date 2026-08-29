import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { courses, lessons } from "@/lib/data";
import { getDb } from "@/lib/mongodb";

type ProgressRecord = {
  courseSlug?: string;
  lessonId?: string;
  percent?: number;
  completed?: boolean;
  watchedSeconds?: number;
  updatedAt?: Date;
};

type AttemptRecord = { percent?: number; createdAt?: Date };
type SubmissionRecord = { createdAt?: Date };

const validPeriods = new Set([7, 30, 90]);
const lessonTitles = new Map(
  lessons.flatMap((module) => module.items).map((lesson) => [
    lesson.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, ""),
    lesson.title,
  ]),
);

function dayKey(value: Date | string | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function startOfUtcDay(value = new Date()) {
  return new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
}

export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const requestedDays = Number(new URL(request.url).searchParams.get("days") || 7);
  const days = validPeriods.has(requestedDays) ? requestedDays : 7;
  const db = await getDb();
  const [progress, attempts, submissions] = await Promise.all([
    db.collection<ProgressRecord>("progress").find({ userId: user.id }).sort({ updatedAt: -1 }).toArray(),
    db.collection<AttemptRecord>("quizAttempts").find({ userId: user.id }).sort({ createdAt: 1 }).toArray(),
    db.collection<SubmissionRecord>("submissions").find({ userId: user.id }).sort({ createdAt: 1 }).toArray(),
  ]);

  const learningMinutes = Math.round(progress.reduce((sum, item) => sum + Number(item.watchedSeconds || 0), 0) / 60);
  const quizAverage = attempts.length
    ? Math.round(attempts.reduce((sum, attempt) => sum + Number(attempt.percent || 0), 0) / attempts.length)
    : 0;
  const completedLessons = progress.filter((item) => item.completed).length;
  const hasActivity = progress.length + attempts.length + submissions.length > 0;

  const progressByCourse = new Map<string, ProgressRecord[]>();
  for (const item of progress) {
    if (!item.courseSlug) continue;
    progressByCourse.set(item.courseSlug, [...(progressByCourse.get(item.courseSlug) || []), item]);
  }

  const courseProgress = courses.slice(0, 4).map((course) => {
    const records = progressByCourse.get(course.slug) || [];
    const latest = records[0];
    const completion = Math.min(100, Math.round(records.reduce((sum, record) => sum + Number(record.percent || 0), 0) / course.lessons));
    const nextLesson = latest?.lessonId ? lessonTitles.get(latest.lessonId) || "Continue your next lesson" : "Start with the course introduction";
    return {
      slug: course.slug,
      title: course.title,
      teacher: course.teacher,
      color: course.color,
      glyph: course.glyph,
      totalLessons: course.lessons,
      lessonsCompleted: records.filter((record) => record.completed).length,
      completion,
      started: records.length > 0,
      nextLesson,
      lastPercent: Number(latest?.percent || 0),
      resumeSeconds: Number(latest?.watchedSeconds || 0),
    };
  });

  const startedCourses = courseProgress.filter((course) => course.started);
  const overallCompletion = startedCourses.length
    ? Math.round(startedCourses.reduce((sum, course) => sum + course.completion, 0) / startedCourses.length)
    : 0;

  const today = startOfUtcDay();
  const activity = Array.from({ length: days }, (_, index) => {
    const date = new Date(today);
    date.setUTCDate(today.getUTCDate() - (days - 1 - index));
    return {
      date: date.toISOString().slice(0, 10),
      label: date.toLocaleDateString("en", { weekday: days === 7 ? "short" : undefined, month: days === 7 ? undefined : "short", day: days === 7 ? undefined : "numeric", timeZone: "UTC" }),
      watchMinutes: 0,
      lessons: 0,
      quizzes: 0,
      assignments: 0,
    };
  });
  const activityByDate = new Map(activity.map((point) => [point.date, point]));

  for (const item of progress) {
    const point = activityByDate.get(dayKey(item.updatedAt) || "");
    if (!point) continue;
    point.watchMinutes += Math.round(Number(item.watchedSeconds || 0) / 60);
    if (item.completed) point.lessons += 1;
  }
  for (const attempt of attempts) {
    const point = activityByDate.get(dayKey(attempt.createdAt) || "");
    if (point) point.quizzes += 1;
  }
  for (const submission of submissions) {
    const point = activityByDate.get(dayKey(submission.createdAt) || "");
    if (point) point.assignments += 1;
  }

  const activeDays = new Set([
    ...progress.map((item) => dayKey(item.updatedAt)),
    ...attempts.map((item) => dayKey(item.createdAt)),
    ...submissions.map((item) => dayKey(item.createdAt)),
  ].filter((value): value is string => Boolean(value)));
  let streak = 0;
  const streakCursor = new Date(today);
  if (!activeDays.has(streakCursor.toISOString().slice(0, 10))) streakCursor.setUTCDate(streakCursor.getUTCDate() - 1);
  while (activeDays.has(streakCursor.toISOString().slice(0, 10))) {
    streak += 1;
    streakCursor.setUTCDate(streakCursor.getUTCDate() - 1);
  }

  const skillBase = hasActivity ? Math.max(12, Math.round((overallCompletion + quizAverage) / 2)) : 0;
  return NextResponse.json({
    user: { name: user.name },
    hasActivity,
    summary: {
      completion: overallCompletion,
      quizAverage,
      lessonsCompleted: completedLessons,
      assignmentsSubmitted: submissions.length,
      learningMinutes,
      streak,
    },
    activity,
    courses: courseProgress,
    quizTrend: attempts.slice(-6).map((attempt) => Number(attempt.percent || 0)),
    skills: [
      { name: "Story structure", value: Math.min(100, skillBase + 8) },
      { name: "Audience insight", value: Math.min(100, skillBase + 2) },
      { name: "Writing clarity", value: Math.min(100, skillBase + 5) },
      { name: "Visual thinking", value: skillBase },
    ],
  });
}
