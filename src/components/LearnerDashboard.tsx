"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type ActivityPoint = {
  date: string;
  label: string;
  watchMinutes: number;
  lessons: number;
  quizzes: number;
  assignments: number;
};

type CourseProgress = {
  slug: string;
  title: string;
  teacher: string;
  color: string;
  glyph: string;
  totalLessons: number;
  lessonsCompleted: number;
  completion: number;
  started: boolean;
  nextLesson: string;
  lastPercent: number;
  resumeSeconds: number;
};

type DashboardData = {
  user: { name: string };
  hasActivity: boolean;
  summary: {
    completion: number;
    quizAverage: number;
    lessonsCompleted: number;
    assignmentsSubmitted: number;
    learningMinutes: number;
    streak: number;
  };
  activity: ActivityPoint[];
  courses: CourseProgress[];
  quizTrend: number[];
  skills: { name: string; value: number }[];
};

type Metric = "watchMinutes" | "lessons" | "quizzes" | "assignments";

const metricLabels: Record<Metric, { label: string; unit: string }> = {
  watchMinutes: { label: "Watch time", unit: "min" },
  lessons: { label: "Lessons completed", unit: "lessons" },
  quizzes: { label: "Quiz attempts", unit: "quizzes" },
  assignments: { label: "Assignments", unit: "submitted" },
};

function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}

function formatPosition(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export default function LearnerDashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [period, setPeriod] = useState(7);
  const [metric, setMetric] = useState<Metric>("watchMinutes");
  const [activePoint, setActivePoint] = useState<number | null>(null);
  const [goalMinutes, setGoalMinutes] = useState(300);
  const [goalDraft, setGoalDraft] = useState(300);
  const [editingGoal, setEditingGoal] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    fetch(`/api/analytics?days=${period}`)
      .then((response) => response.ok ? response.json() : Promise.reject())
      .then((nextData: DashboardData) => { if (!cancelled) setData(nextData); })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [period]);

  useEffect(() => {
    window.queueMicrotask(() => {
      const savedGoal = Number(window.localStorage.getItem("lumina-weekly-goal"));
      if (savedGoal >= 30 && savedGoal <= 1200) {
        setGoalMinutes(savedGoal);
        setGoalDraft(savedGoal);
      }
    });
  }, []);

  const activity = data?.activity || [];
  const values = activity.map((point) => point[metric]);
  const maxValue = Math.max(1, ...values);
  const weeklyMinutes = activity.slice(-7).reduce((sum, point) => sum + point.watchMinutes, 0);
  const goalPercent = Math.min(100, Math.round(weeklyMinutes / goalMinutes * 100));
  const startedCourses = data?.courses.filter((course) => course.started) || [];
  const activeCourse = startedCourses[0] || data?.courses[0];
  const firstName = data?.user.name.split(/\s+/)[0] || "learner";
  const hasChartActivity = values.some((value) => value > 0);

  const metricCards = useMemo(() => {
    if (!data) return [];
    const summary = data.summary;
    return [
      {
        label: "Overall completion",
        value: data.hasActivity ? `${summary.completion}%` : "Ready to begin",
        detail: data.hasActivity ? "Across your active courses" : "Start your first lesson",
        href: "/dashboard/analytics",
      },
      {
        label: "Quiz average",
        value: data.quizTrend.length ? `${summary.quizAverage}%` : "No attempts yet",
        detail: data.quizTrend.length ? "Your verified score" : "Take your first quiz",
        href: "/dashboard/quiz",
      },
      {
        label: "Lessons mastered",
        value: `${summary.lessonsCompleted} / ${activeCourse?.totalLessons || 24}`,
        detail: summary.lessonsCompleted ? "Completed at 70%+ watched" : "Master a lesson to begin",
        href: "/learn",
      },
      {
        label: "Focused learning",
        value: summary.learningMinutes ? formatMinutes(summary.learningMinutes) : "0 minutes",
        detail: summary.learningMinutes ? "Verified watch time" : "Your time will appear here",
        href: "/dashboard/analytics",
      },
      {
        label: "Learning streak",
        value: summary.streak ? `${summary.streak} day${summary.streak === 1 ? "" : "s"}` : "Start today",
        detail: summary.streak ? "Keep your rhythm going" : "One lesson starts a streak",
        href: "/learn",
      },
    ];
  }, [activeCourse?.totalLessons, data]);

  function saveGoal(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextGoal = Math.max(30, Math.min(1200, goalDraft));
    setGoalMinutes(nextGoal);
    setGoalDraft(nextGoal);
    setEditingGoal(false);
    window.localStorage.setItem("lumina-weekly-goal", String(nextGoal));
  }

  if (error) {
    return (
      <main className="dash-main overview-main">
        <section className="dashboard-error" role="alert">
          <span aria-hidden="true">!</span>
          <div><h1>We could not load your learning dashboard.</h1><p>Check the database connection, then refresh this page.</p></div>
          <button type="button" onClick={() => window.location.reload()}>Try again</button>
        </section>
      </main>
    );
  }

  return (
    <main className="dash-main overview-main">
      <header className="dash-top overview-header">
        <div>
          <div className="eyebrow">Your learning command center</div>
          <h1>{loading ? "Welcome back." : `Good to see you, ${firstName}.`}</h1>
          <p>Here is your clearest next step and the progress behind it.</p>
        </div>
        <div className="overview-live"><span aria-hidden="true" /> Live data</div>
      </header>

      {!loading && data && !data.hasActivity && (
        <section className="welcome-state">
          <div>
            <span className="section-kicker">Welcome to Lumina</span>
            <h2>Your first small win starts here.</h2>
            <p>Choose a course, complete one lesson, then test what you learned. Your dashboard will grow with every step.</p>
            <Link href="/courses" className="overview-primary-button">Explore courses <span aria-hidden="true">{"\u2192"}</span></Link>
          </div>
          <ol className="welcome-steps">
            <li><span>01</span><div><b>Choose a course</b><small>Follow the skill you want to build.</small></div></li>
            <li><span>02</span><div><b>Complete a lesson</b><small>Watch at least 70% to master it.</small></div></li>
            <li><span>03</span><div><b>Take your first quiz</b><small>Turn the lesson into evidence.</small></div></li>
          </ol>
        </section>
      )}

      <section className={`next-action-grid ${loading ? "is-loading" : ""}`} aria-label="Next learning action">
        <article className="next-action-card">
          <div className="next-action-copy">
            <span className="section-kicker">{activeCourse?.started ? "Continue learning" : "Your first course"}</span>
            <h2>{activeCourse?.nextLesson || "Finding your unique angle"}</h2>
            <p>{activeCourse?.title || "Brand Storytelling that People Remember"}</p>
            {activeCourse?.started ? (
              <div className="resume-detail">
                <span>{activeCourse.lastPercent}% watched</span>
                <span>Resume at {formatPosition(activeCourse.resumeSeconds)}</span>
              </div>
            ) : (
              <div className="resume-detail"><span>Beginner friendly</span><span>No prerequisites</span></div>
            )}
            <Link href={activeCourse?.started ? `/learn?course=${activeCourse.slug}` : "/courses"} className="overview-primary-button lime">
              {activeCourse?.started ? "Continue lesson" : "View course"} <span aria-hidden="true">{"\u2192"}</span>
            </Link>
          </div>
          <div className="next-action-art" style={{ background: activeCourse?.color || "#ff826f" }} aria-hidden="true">
            <span>{activeCourse?.glyph || "Aa"}</span>
            <small>{activeCourse?.started ? `${activeCourse.lastPercent}%` : "Start"}</small>
          </div>
        </article>

        <aside className="milestone-panel">
          <div className="milestone-heading">
            <div><span className="section-kicker">Next milestone</span><h3>Complete Module 1</h3></div>
            <strong>{activeCourse?.completion || 0}%</strong>
          </div>
          <div className="overview-progress"><span style={{ width: `${activeCourse?.completion || 0}%` }} /></div>
          <p>{activeCourse?.started ? `${Math.max(1, 4 - activeCourse.lessonsCompleted)} lessons remaining in this module.` : "Complete your first lesson to begin this milestone."}</p>
          <div className="milestone-rule"><span aria-hidden="true">70%</span><p>Watch threshold required for lesson mastery</p></div>
        </aside>
      </section>

      <section className="overview-metrics" aria-label="Learning summary">
        {metricCards.map((card, index) => (
          <Link className={`overview-metric metric-${index + 1}`} href={card.href} key={card.label}>
            <span>{card.label}</span>
            <strong>{card.value}</strong>
            <small>{card.detail}</small>
            <i aria-hidden="true">{"\u2197"}</i>
          </Link>
        ))}
      </section>

      <section className="overview-analytics-grid">
        <article className="activity-panel">
          <div className="overview-section-head">
            <div><span className="section-kicker">Learning activity</span><h2>{metricLabels[metric].label}</h2></div>
            <div className="chart-filters">
              <label>
                <span className="sr-only">Activity metric</span>
                <select value={metric} onChange={(event) => setMetric(event.target.value as Metric)}>
                  {(Object.keys(metricLabels) as Metric[]).map((key) => <option key={key} value={key}>{metricLabels[key].label}</option>)}
                </select>
              </label>
              <label>
                <span className="sr-only">Date range</span>
                <select value={period} onChange={(event) => setPeriod(Number(event.target.value))}>
                  <option value="7">Last 7 days</option>
                  <option value="30">Last 30 days</option>
                  <option value="90">Last 3 months</option>
                </select>
              </label>
            </div>
          </div>

          <div className="activity-chart" aria-label={`${metricLabels[metric].label} for the selected period`}>
            <div className="chart-scale"><span>{maxValue}</span><span>{Math.round(maxValue / 2)}</span><span>0</span></div>
            <div className="activity-bars">
              {activity.map((point, index) => {
                const value = point[metric];
                const showLabel = period === 7 || index % Math.ceil(period / 7) === 0 || index === activity.length - 1;
                return (
                  <button
                    type="button"
                    className={`activity-bar ${activePoint === index ? "active" : ""}`}
                    onMouseEnter={() => setActivePoint(index)}
                    onMouseLeave={() => setActivePoint(null)}
                    onFocus={() => setActivePoint(index)}
                    onBlur={() => setActivePoint(null)}
                    key={point.date}
                    aria-label={`${point.label}: ${value} ${metricLabels[metric].unit}`}
                  >
                    <span className="bar-tooltip"><b>{point.label}</b><strong>{value} {metricLabels[metric].unit}</strong><small>{point.lessons} lessons, {point.quizzes} quizzes</small></span>
                    <i style={{ height: `${value ? Math.max(8, value / maxValue * 100) : 2}%` }} />
                    <small>{showLabel ? point.label : ""}</small>
                  </button>
                );
              })}
            </div>
            {!loading && !hasChartActivity && <div className="chart-empty"><b>Your chart is ready.</b><span>Complete a lesson and today&apos;s activity will appear here.</span></div>}
          </div>
        </article>

        <aside className="goal-panel">
          <div className="goal-ring" style={{ "--goal-progress": `${goalPercent * 3.6}deg` } as React.CSSProperties}>
            <div><strong>{goalPercent}%</strong><span>of goal</span></div>
          </div>
          <span className="section-kicker">Your weekly goal</span>
          <h2>{formatMinutes(weeklyMinutes)} <small>/ {formatMinutes(goalMinutes)}</small></h2>
          <p>{weeklyMinutes >= goalMinutes ? "Goal reached. Keep learning at your pace." : `${formatMinutes(goalMinutes - weeklyMinutes)} remaining this week.`}</p>
          {editingGoal ? (
            <form className="goal-form" onSubmit={saveGoal}>
              <label htmlFor="goal-minutes">Minutes per week</label>
              <input id="goal-minutes" type="number" min="30" max="1200" step="15" value={goalDraft} onChange={(event) => setGoalDraft(Number(event.target.value))} />
              <div><button type="button" onClick={() => setEditingGoal(false)}>Cancel</button><button type="submit">Save goal</button></div>
            </form>
          ) : <button type="button" className="text-action" onClick={() => setEditingGoal(true)}>Adjust goal <span aria-hidden="true">{"\u2192"}</span></button>}
          <div className="week-dots" aria-label={`${data?.summary.streak || 0} day learning streak`}>
            {["M", "T", "W", "T", "F", "S", "S"].map((day, index) => <span className={index < Math.min(7, data?.summary.streak || 0) ? "done" : ""} key={`${day}-${index}`}><i />{day}</span>)}
          </div>
        </aside>
      </section>

      <section className="overview-courses-section">
        <div className="overview-section-head">
          <div><span className="section-kicker">My courses</span><h2>Keep moving forward.</h2></div>
          <Link href="/courses">Explore all courses <span aria-hidden="true">{"\u2192"}</span></Link>
        </div>
        <div className="overview-course-list">
          {(data?.courses || []).slice(0, 3).map((course) => (
            <article className="overview-course" key={course.slug}>
              <div className="course-color-bar" style={{ background: course.color }} />
              <div className="overview-course-top"><span style={{ background: course.color }}>{course.glyph}</span><small>{course.started ? "In progress" : "Recommended"}</small></div>
              <h3>{course.title}</h3>
              <p>{course.started ? `Next: ${course.nextLesson}` : `With ${course.teacher}`}</p>
              <div className="course-progress-copy"><span>{course.lessonsCompleted} / {course.totalLessons} lessons</span><b>{course.completion}%</b></div>
              <div className="overview-progress"><span style={{ width: `${course.completion}%`, background: course.color }} /></div>
              <Link href={course.started ? `/learn?course=${course.slug}` : `/courses/${course.slug}`}>{course.started ? "Continue" : "View course"} <span aria-hidden="true">{"\u2192"}</span></Link>
            </article>
          ))}
        </div>
      </section>

      <section className="overview-lower-grid">
        <article className="lumi-insight-panel">
          <span className="lumi-mark" aria-hidden="true">L</span>
          <div><span className="section-kicker">Lumi insight</span><h2>{data?.hasActivity ? "Consistency beats intensity." : "Start with one focused lesson."}</h2><p>{data?.hasActivity ? "Your next best move is to finish the lesson already in progress, then use its quiz to lock in the idea." : "A 20-minute first session is enough to begin building a useful learning rhythm."}</p></div>
          <Link href="/dashboard/lumi">Create a study plan <span aria-hidden="true">{"\u2192"}</span></Link>
        </article>
        <article className="recommendation-panel">
          <span className="section-kicker">Recommended next</span>
          <h2>Turn learning into evidence.</h2>
          <Link href="/dashboard/quiz"><span className="recommendation-type">Quiz</span><div><b>Story foundations</b><small>3 questions <span aria-hidden="true">{`\u00b7`}</span> about 5 min</small></div><i aria-hidden="true">{"\u2192"}</i></Link>
          <Link href="/dashboard/assignments"><span className="recommendation-type coral">Task</span><div><b>Write your story angle</b><small>Practice assignment <span aria-hidden="true">{`\u00b7`}</span> about 20 min</small></div><i aria-hidden="true">{"\u2192"}</i></Link>
        </article>
      </section>
    </main>
  );
}
