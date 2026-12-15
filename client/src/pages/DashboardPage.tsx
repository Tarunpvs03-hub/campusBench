import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Clock,
  Code2,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { Attempt, Assessment, PlacementDrive, StudentAnalyticsResponse } from '../types/campus';

interface CampusOverview {
  studentsCount: number;
  totalDrives: number;
  openDrives: number;
  totalAssessments: number;
  publishedAssessments: number;
  completedAttempts: number;
  flaggedAttempts: number;
  averageReadinessPct: number;
}

export function DashboardPage() {
  const { user } = useAuth();
  const [drives, setDrives] = useState<PlacementDrive[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [studentAnalytics, setStudentAnalytics] = useState<StudentAnalyticsResponse | null>(null);
  const [overview, setOverview] = useState<CampusOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function load() {
      setLoading(true);
      try {
        const [drivesRes, assessmentsRes] = await Promise.all([
          apiFetch<{ drives: PlacementDrive[] }>('/api/drives'),
          apiFetch<{ assessments: Assessment[] }>('/api/assessments'),
        ]);
        if (!active) return;
        setDrives(drivesRes.drives);
        setAssessments(assessmentsRes.assessments);

        if (user?.role === 'STUDENT') {
          const [attemptsRes, analyticsRes] = await Promise.all([
            apiFetch<{ attempts: Attempt[] }>('/api/attempts/mine'),
            apiFetch<StudentAnalyticsResponse>('/api/analytics/student'),
          ]);
          if (!active) return;
          setAttempts(attemptsRes.attempts);
          setStudentAnalytics(analyticsRes);
        } else {
          const overviewRes = await apiFetch<CampusOverview>('/api/analytics/overview');
          if (!active) return;
          setOverview(overviewRes);
        }
      } catch {
        // Keep partial view resilient
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [user]);

  if (!user) return null;

  const isStudent = user.role === 'STUDENT';

  return (
    <AppShell>
      <div className="space-y-8">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">Welcome back, {user.name}</h1>
              <p className="mt-1 text-sm text-slate-400">
                {isStudent
                  ? 'Track eligible placement drives, practice timed OAs, and monitor your readiness score.'
                  : 'Manage placement drives, author multi-section OAs, and monitor live proctoring telemetry.'}
              </p>
            </div>
            <div className="flex gap-2">
              <Link
                to="/drives"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-slate-600"
              >
                <Briefcase className="h-3.5 w-3.5 text-indigo-400" />
                Browse Drives
              </Link>
              <Link
                to="/assessments"
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                <Code2 className="h-3.5 w-3.5" />
                {isStudent ? 'Start Mock OA' : 'Assessment Builder'}
              </Link>
            </div>
          </div>

          {isStudent && user.studentProfile && (
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Branch & Batch</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {user.studentProfile.branch} · {user.studentProfile.graduationYear}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">CGPA / Backlogs</p>
                <p className="mt-1 text-lg font-semibold text-emerald-400">
                  {user.studentProfile.cgpa.toFixed(2)}{' '}
                  <span className="text-xs font-normal text-slate-400">
                    ({user.studentProfile.activeBacklogs} backlogs)
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Eligible Open Drives</p>
                <p className="mt-1 text-lg font-semibold text-indigo-400">
                  {studentAnalytics?.summary.eligibleDrivesCount ??
                    drives.filter((d) => d.eligibility?.eligible).length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Avg OA Readiness</p>
                <p className="mt-1 text-lg font-semibold text-amber-400">
                  {studentAnalytics ? `${studentAnalytics.summary.averagePercentage}%` : '—'}
                </p>
              </div>
            </div>
          )}

          {!isStudent && overview && (
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Open Placement Drives</p>
                <p className="mt-1 text-lg font-semibold text-indigo-400">
                  {overview.openDrives}{' '}
                  <span className="text-xs font-normal text-slate-500">/ {overview.totalDrives}</span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Published Assessments</p>
                <p className="mt-1 text-lg font-semibold text-emerald-400">
                  {overview.publishedAssessments}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    / {overview.totalAssessments}
                  </span>
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Completed Attempts</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {overview.completedAttempts}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Flagged Proctoring</p>
                <p className="mt-1 text-lg font-semibold text-rose-400">
                  {overview.flaggedAttempts}
                </p>
              </div>
            </div>
          )}
        </section>

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            Loading workspace overview...
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Briefcase className="h-4 w-4 text-indigo-400" />
                  Upcoming Placement Drives
                </h2>
                <Link
                  to="/drives"
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                >
                  View all <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
              <div className="mt-4 space-y-3">
                {drives.slice(0, 4).map((drive) => (
                  <div
                    key={drive.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {drive.companyName} — {drive.roleTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-400">
                        Min CGPA {drive.minCgpa.toFixed(1)} ·{' '}
                        {drive.allowedBranches.length ? drive.allowedBranches.join(', ') : 'All Branches'}
                        {drive.packageLpa ? ` · ${drive.packageLpa} LPA` : ''}
                      </p>
                    </div>
                    {isStudent ? (
                      drive.myRegistration ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          {drive.myRegistration.status}
                        </span>
                      ) : (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            drive.eligibility?.eligible
                              ? 'border border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                              : 'border border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {drive.eligibility?.eligible ? 'Eligible' : 'Ineligible'}
                        </span>
                      )
                    ) : (
                      <span className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                        {drive.status} · {drive.registrationCount} reg
                      </span>
                    )}
                  </div>
                ))}
                {drives.length === 0 && (
                  <p className="text-xs text-slate-500">No placement drives available yet.</p>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6">
              <div className="flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  {isStudent ? (
                    <>
                      <TrendingUp className="h-4 w-4 text-emerald-400" />
                      Recent OA Attempts & Available Tests
                    </>
                  ) : (
                    <>
                      <BarChart3 className="h-4 w-4 text-emerald-400" />
                      Active Assessments
                    </>
                  )}
                </h2>
                <Link
                  to="/assessments"
                  className="inline-flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
                >
                  Open <ArrowRight className="h-3 w-3" />
                </Link>
              </div>

              <div className="mt-4 space-y-3">
                {isStudent &&
                  attempts.slice(0, 3).map((att) => (
                    <Link
                      key={att.id}
                      to={
                        att.status === 'IN_PROGRESS'
                          ? `/attempts/${att.id}`
                          : `/attempts/${att.id}/result`
                      }
                      className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 transition hover:border-slate-700"
                    >
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {att.assessment?.title ?? 'Assessment Attempt'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {att.status === 'IN_PROGRESS'
                            ? 'In progress — resume now'
                            : `Score: ${att.totalScore} / ${att.maxScore}`}
                        </p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          att.status === 'IN_PROGRESS'
                            ? 'border border-amber-500/30 bg-amber-500/10 text-amber-300'
                            : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        }`}
                      >
                        {att.status}
                      </span>
                    </Link>
                  ))}

                {assessments.slice(0, isStudent ? 2 : 4).map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-3.5"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">{a.title}</p>
                      <p className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                        <Clock className="h-3 w-3" /> {a.durationMinutes}m · {a.totalMarks} marks
                        {a.isMock ? ' · Mock Practice' : ''}
                      </p>
                    </div>
                    {isStudent ? (
                      <Link
                        to={`/oa/${a.id}`}
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        Start OA
                      </Link>
                    ) : (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          a.isPublished
                            ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                            : 'border border-slate-700 bg-slate-900 text-slate-400'
                        }`}
                      >
                        {a.isPublished ? 'Published' : 'Draft'}
                      </span>
                    )}
                  </div>
                ))}

                {!isStudent && (
                  <Link
                    to="/proctoring"
                    className="flex items-center justify-between rounded-xl border border-amber-500/20 bg-amber-500/5 p-3.5 text-xs text-amber-200 hover:border-amber-500/40"
                  >
                    <span className="flex items-center gap-2 font-medium">
                      <ShieldAlert className="h-4 w-4 text-amber-400" />
                      Open Live Proctoring Telemetry Console
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
