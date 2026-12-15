import { useEffect, useState } from 'react';
import { Award, BarChart3, Target, TrendingUp } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type {
  Assessment,
  AssessmentAnalyticsResponse,
  StudentAnalyticsResponse,
} from '../types/campus';

export function AnalyticsPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'COORDINATOR' || user?.role === 'RECRUITER';

  const [studentData, setStudentData] = useState<StudentAnalyticsResponse | null>(null);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<string>('');
  const [cohortData, setCohortData] = useState<AssessmentAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    if (!isStaff) {
      void apiFetch<StudentAnalyticsResponse>('/api/analytics/student')
        .then(setStudentData)
        .finally(() => setLoading(false));
    } else {
      void apiFetch<{ assessments: Assessment[] }>('/api/assessments')
        .then((res) => {
          setAssessments(res.assessments);
          if (res.assessments.length > 0) {
            setSelectedAssessmentId(res.assessments[0].id);
          }
        })
        .finally(() => setLoading(false));
    }
  }, [user, isStaff]);

  useEffect(() => {
    if (!isStaff || !selectedAssessmentId) return;
    void apiFetch<AssessmentAnalyticsResponse>(
      `/api/analytics/assessments/${selectedAssessmentId}`
    ).then(setCohortData);
  }, [isStaff, selectedAssessmentId]);

  return (
    <AppShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-white">
            {isStaff ? 'Cohort Assessment Analytics' : 'Readiness & Topic Analytics'}
          </h1>
          <p className="text-sm text-slate-400">
            {isStaff
              ? 'Cohort percentiles, branch performance breakdowns, and rankings.'
              : 'Topic-level accuracy breakdowns, weak area identification, and cohort percentiles.'}
          </p>
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            Computing analytics...
          </div>
        ) : !isStaff && studentData ? (
          <>
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-400">Completed OAs</p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {studentData.summary.totalAttempts}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-400">Average Score</p>
                <p className="mt-1 text-2xl font-bold text-indigo-400">
                  {studentData.summary.averagePercentage}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-400">MCQ Accuracy</p>
                <p className="mt-1 text-2xl font-bold text-emerald-400">
                  {studentData.summary.mcqAccuracyPct}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                <p className="text-xs text-slate-400">Coding Accuracy</p>
                <p className="mt-1 text-2xl font-bold text-amber-400">
                  {studentData.summary.codingAccuracyPct}%
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <Target className="h-4 w-4 text-indigo-400" />
                  Topic Mastery Breakdown
                </h2>
                {studentData.topicMastery.length === 0 ? (
                  <p className="text-xs text-slate-500">Complete an OA to unlock topic insights.</p>
                ) : (
                  <div className="space-y-3">
                    {studentData.topicMastery.map((t) => (
                      <div key={t.topic} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-white">{t.topic}</span>
                          <span className="text-slate-400">
                            {t.accuracyPct}% ·{' '}
                            <span
                              className={
                                t.status === 'STRONG'
                                  ? 'text-emerald-400'
                                  : t.status === 'MODERATE'
                                    ? 'text-amber-400'
                                    : 'text-rose-400'
                              }
                            >
                              {t.status}
                            </span>
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-800">
                          <div
                            className={`h-2 rounded-full ${
                              t.status === 'STRONG'
                                ? 'bg-emerald-500'
                                : t.status === 'MODERATE'
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                            }`}
                            style={{ width: `${Math.min(100, t.accuracyPct)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
                <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                  <TrendingUp className="h-4 w-4 text-emerald-400" />
                  Recent Score & Cohort Percentile Trend
                </h2>
                {studentData.recentTrend.length === 0 ? (
                  <p className="text-xs text-slate-500">No finalized attempts yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {studentData.recentTrend.map((r) => (
                      <div
                        key={r.attemptId}
                        className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-3.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">{r.assessmentTitle}</p>
                          <p className="text-slate-400">
                            {r.score}/{r.maxScore} ({r.percentage}%)
                          </p>
                        </div>
                        <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 font-semibold text-indigo-300">
                          {r.cohortPercentile}th %ile
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        ) : isStaff ? (
          <div className="space-y-6">
            <div className="flex items-center gap-3">
              <label className="text-xs font-medium text-slate-400">Select Assessment:</label>
              <select
                value={selectedAssessmentId}
                onChange={(e) => setSelectedAssessmentId(e.target.value)}
                className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-white"
              >
                {assessments.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.title}
                  </option>
                ))}
              </select>
            </div>

            {cohortData && (
              <>
                <div className="grid gap-4 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <p className="text-xs text-slate-400">Submissions</p>
                    <p className="mt-1 text-2xl font-bold text-white">
                      {cohortData.summary.submittedCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <p className="text-xs text-slate-400">Average / Median</p>
                    <p className="mt-1 text-2xl font-bold text-indigo-400">
                      {cohortData.summary.averagePercentage}% / {cohortData.summary.medianPercentage}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <p className="text-xs text-slate-400">Pass Rate (&ge; 50%)</p>
                    <p className="mt-1 text-2xl font-bold text-emerald-400">
                      {cohortData.summary.passRatePct}%
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
                    <p className="text-xs text-slate-400">Flagged Attempts</p>
                    <p className="mt-1 text-2xl font-bold text-rose-400">
                      {cohortData.summary.flaggedAttemptsCount}
                    </p>
                  </div>
                </div>

                <div className="grid gap-6 lg:grid-cols-3">
                  <section className="lg:col-span-2 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
                    <h2 className="flex items-center gap-2 text-base font-semibold text-white mb-4">
                      <Award className="h-4 w-4 text-amber-400" />
                      Cohort Leaderboard
                    </h2>
                    {cohortData.leaderboard.length === 0 ? (
                      <p className="text-xs text-slate-500">No submissions yet.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead>
                            <tr className="border-b border-slate-800 text-slate-400">
                              <th className="py-2 pr-3">#</th>
                              <th className="py-2 pr-3">Candidate</th>
                              <th className="py-2 pr-3">Branch</th>
                              <th className="py-2 pr-3">Score</th>
                              <th className="py-2 pr-3">%ile</th>
                              <th className="py-2">Tabs</th>
                            </tr>
                          </thead>
                          <tbody>
                            {cohortData.leaderboard.map((row) => (
                              <tr key={row.attemptId} className="border-b border-slate-900">
                                <td className="py-2 pr-3 font-semibold text-slate-300">
                                  {row.rank}
                                </td>
                                <td className="py-2 pr-3">
                                  <div className="font-medium text-white">{row.name}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {row.rollNumber ?? row.email}
                                  </div>
                                </td>
                                <td className="py-2 pr-3 text-slate-300">{row.branch}</td>
                                <td className="py-2 pr-3 text-emerald-300 font-semibold">
                                  {row.score}/{row.maxScore} ({row.percentage}%)
                                </td>
                                <td className="py-2 pr-3 text-indigo-300">{row.percentile}</td>
                                <td className="py-2 text-slate-400">{row.tabSwitchCount}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
                    <h2 className="flex items-center gap-2 text-base font-semibold text-white">
                      <BarChart3 className="h-4 w-4 text-indigo-400" />
                      Branch Breakdown
                    </h2>
                    {cohortData.branchBreakdown.map((b) => (
                      <div key={b.branch} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-medium text-white">
                            {b.branch} ({b.participants})
                          </span>
                          <span className="text-slate-400">{b.averagePercentage}%</span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-800">
                          <div
                            className="h-2 rounded-full bg-indigo-500"
                            style={{ width: `${Math.min(100, b.averagePercentage)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </section>
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
