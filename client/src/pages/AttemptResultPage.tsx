import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiFetch } from '../lib/api';
import type { AttemptDetailResponse } from '../types/campus';

export function AttemptResultPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [data, setData] = useState<AttemptDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!attemptId) return;
    void apiFetch<AttemptDetailResponse>(`/api/attempts/${attemptId}`)
      .then(setData)
      .finally(() => setLoading(false));
  }, [attemptId]);

  if (loading) {
    return (
      <AppShell>
        <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
          Loading assessment result...
        </div>
      </AppShell>
    );
  }

  if (!data) {
    return (
      <AppShell>
        <div className="text-sm text-rose-300">Attempt report unavailable.</div>
      </AppShell>
    );
  }

  const pct =
    data.attempt.maxScore > 0
      ? Math.round((data.attempt.totalScore / data.attempt.maxScore) * 1000) / 10
      : 0;
  const subByQ = new Map(data.submissions.map((s) => [s.questionId, s]));

  return (
    <AppShell>
      <div className="space-y-6">
        <Link
          to="/assessments"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-400 hover:text-indigo-300"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Assessments
        </Link>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white">{data.assessment.title} — Report</h1>
              <p className="mt-1 text-xs text-slate-400">
                Status: {data.attempt.status} · Tab switches: {data.attempt.tabSwitchCount}
              </p>
            </div>
            <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-5 py-3 text-right">
              <div className="text-xs text-indigo-300">Final Score</div>
              <div className="text-2xl font-bold text-white">
                {data.attempt.totalScore} / {data.attempt.maxScore}{' '}
                <span className="text-sm font-medium text-emerald-400">({pct}%)</span>
              </div>
            </div>
          </div>

          {data.topicBreakdown && data.topicBreakdown.length > 0 && (
            <div className="mt-6 grid gap-3 sm:grid-cols-3">
              {data.topicBreakdown.map((t) => (
                <div key={t.topic} className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-white">{t.topic}</span>
                    <span className="text-slate-400">
                      {t.earned}/{t.possible} ({t.accuracyPct}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 w-full rounded-full bg-slate-800">
                    <div
                      className="h-2 rounded-full bg-indigo-500"
                      style={{ width: `${Math.min(100, t.accuracyPct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-white">Question-by-Question Review</h2>
          {data.assessment.sections.map((sec) => (
            <div key={sec.id} className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                {sec.title} ({sec.type})
              </h3>
              {sec.questions.map((q) => {
                const sub = subByQ.get(q.id);
                return (
                  <div
                    key={q.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        {sub?.isCorrect ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <XCircle className="h-4 w-4 text-rose-400" />
                        )}
                        <span className="text-sm font-semibold text-white">{q.title}</span>
                      </div>
                      <span className="text-xs text-slate-300">
                        {sub?.score ?? 0} / {q.marks} marks
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">{q.prompt}</p>
                    {q.type === 'MCQ' ? (
                      <p className="text-xs text-slate-300">
                        Your answer:{' '}
                        <strong className="text-white">{sub?.selectedOption ?? 'Unanswered'}</strong>{' '}
                        · Correct answer:{' '}
                        <strong className="text-emerald-400">{q.correctOption}</strong>
                      </p>
                    ) : (
                      <p className="text-xs text-slate-300">
                        Test cases passed:{' '}
                        <strong className="text-white">
                          {sub?.passedCases ?? 0} / {sub?.totalCases ?? 0}
                        </strong>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          ))}
        </section>
      </div>
    </AppShell>
  );
}
