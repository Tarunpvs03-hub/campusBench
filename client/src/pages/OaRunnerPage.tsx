import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Maximize2,
  Play,
  Send,
  Terminal,
} from 'lucide-react';
import { ApiError, apiFetch, getAccessToken } from '../lib/api';
import type {
  AttemptDetailResponse,
  CodeEvaluationSummary,
  ProctoringEventType,
  Question,
  Submission,
} from '../types/campus';

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function OaRunnerPage() {
  const { assessmentId, attemptId: routeAttemptId } = useParams<{
    assessmentId?: string;
    attemptId?: string;
  }>();
  const navigate = useNavigate();

  const [data, setData] = useState<AttemptDetailResponse | null>(null);
  const [submissions, setSubmissions] = useState<Map<string, Submission>>(new Map());
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [activeQuestionIdx, setActiveQuestionIdx] = useState(0);
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [codeDraft, setCodeDraft] = useState('');
  const [language, setLanguage] = useState<'javascript' | 'python'>('javascript');
  const [evalOutput, setEvalOutput] = useState<CodeEvaluationSummary | null>(null);
  const [runningCode, setRunningCode] = useState(false);
  const [savingMsg, setSavingMsg] = useState<string | null>(null);
  const [proctoringWarning, setProctoringWarning] = useState<string | null>(null);
  const [tabSwitches, setTabSwitches] = useState(0);

  const socketRef = useRef<Socket | null>(null);
  const autoSubmittedRef = useRef(false);

  const loadAttempt = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = routeAttemptId
        ? await apiFetch<AttemptDetailResponse>(`/api/attempts/${routeAttemptId}`)
        : await apiFetch<AttemptDetailResponse>(
            `/api/attempts/assessments/${assessmentId}/start`,
            { method: 'POST' }
          );

      if (res.attempt.status !== 'IN_PROGRESS') {
        navigate(`/attempts/${res.attempt.id}/result`, { replace: true });
        return;
      }

      setData(res);
      setTabSwitches(res.attempt.tabSwitchCount);
      const subMap = new Map<string, Submission>();
      for (const s of res.submissions) {
        subMap.set(s.questionId, s);
      }
      setSubmissions(subMap);

      const serverNow = new Date(res.serverNow).getTime();
      const expiresAt = new Date(res.attempt.expiresAt).getTime();
      setRemainingMs(Math.max(0, expiresAt - serverNow));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to start assessment');
    } finally {
      setLoading(false);
    }
  }, [assessmentId, routeAttemptId, navigate]);

  useEffect(() => {
    void loadAttempt();
  }, [loadAttempt]);

  const sections = data?.assessment.sections ?? [];
  const currentSection = sections[activeSectionIdx];
  const currentQuestion: Question | undefined = currentSection?.questions[activeQuestionIdx];

  useEffect(() => {
    if (!currentQuestion || currentQuestion.type !== 'CODING') return;
    const existing = submissions.get(currentQuestion.id);
    const nextLang = (existing?.language as 'javascript' | 'python' | undefined) ?? 'javascript';
    setLanguage(nextLang);
    setCodeDraft(
      existing?.submittedCode ??
        currentQuestion.starterCode?.[nextLang] ??
        (nextLang === 'javascript'
          ? 'function solve(input) {\n  return "";\n}\n'
          : 'import sys\ndata = sys.stdin.read()\n')
    );
    setEvalOutput(null);
  }, [currentQuestion?.id]);

  const handleSubmitAssessment = useCallback(async () => {
    if (!data || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    try {
      await apiFetch(`/api/attempts/${data.attempt.id}/submit`, { method: 'POST' });
      navigate(`/attempts/${data.attempt.id}/result`, { replace: true });
    } catch (err) {
      autoSubmittedRef.current = false;
      setError(err instanceof ApiError ? err.message : 'Failed to submit attempt');
    }
  }, [data, navigate]);

  // Socket.io timer sync + 1s local countdown
  useEffect(() => {
    if (!data) return;
    const token = getAccessToken();
    if (!token) return;

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('attempt:join', data.attempt.id);
    });

    socket.on(
      'attempt:timer_sync',
      (payload: { attemptId: string; remainingMs: number; status: string }) => {
        if (payload.attemptId !== data.attempt.id) return;
        setRemainingMs(payload.remainingMs);
        if (payload.remainingMs <= 0 || payload.status !== 'IN_PROGRESS') {
          void handleSubmitAssessment();
        }
      }
    );

    const syncInterval = setInterval(() => {
      socket.emit('attempt:ping', data.attempt.id);
    }, 30_000);

    return () => {
      clearInterval(syncInterval);
      socket.disconnect();
      socketRef.current = null;
    };
  }, [data?.attempt.id, handleSubmitAssessment]);

  useEffect(() => {
    if (remainingMs === null) return;
    if (remainingMs <= 0) {
      void handleSubmitAssessment();
      return;
    }
    const tick = setInterval(() => {
      setRemainingMs((prev) => {
        if (prev === null) return null;
        const next = Math.max(0, prev - 1000);
        if (next === 0) {
          void handleSubmitAssessment();
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [remainingMs !== null, handleSubmitAssessment]);

  // Proctoring telemetry listeners
  const reportProctoringEvent = useCallback(
    async (eventType: ProctoringEventType, metadata?: Record<string, unknown>) => {
      if (!data) return;
      try {
        const res = await apiFetch<{ tabSwitchCount: number }>(
          `/api/proctoring/attempts/${data.attempt.id}/events`,
          {
            method: 'POST',
            body: JSON.stringify({ eventType, metadata }),
          }
        );
        setTabSwitches(res.tabSwitchCount);
        setProctoringWarning(
          `Proctoring notice: ${eventType.replace('_', ' ')} logged (tab switches: ${res.tabSwitchCount}).`
        );
      } catch {
        // Ignore network failure during blur
      }
    },
    [data]
  );

  useEffect(() => {
    if (!data) return;

    const onVisibilityChange = () => {
      if (document.hidden) {
        void reportProctoringEvent('TAB_SWITCH', { hiddenAt: new Date().toISOString() });
      }
    };
    const onBlur = () => {
      void reportProctoringEvent('WINDOW_BLUR');
    };
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        void reportProctoringEvent('FULLSCREEN_EXIT');
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('blur', onBlur);
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [data, reportProctoringEvent]);

  const currentSubmission = useMemo(
    () => (currentQuestion ? submissions.get(currentQuestion.id) : undefined),
    [currentQuestion, submissions]
  );

  async function handleSelectMcq(optionId: string) {
    if (!data || !currentQuestion) return;
    setSavingMsg('Saving...');
    try {
      const res = await apiFetch<{ submission: Submission }>(
        `/api/attempts/${data.attempt.id}/answers`,
        {
          method: 'PUT',
          body: JSON.stringify({
            questionId: currentQuestion.id,
            selectedOption: optionId,
          }),
        }
      );
      setSubmissions((prev) => {
        const next = new Map(prev);
        next.set(currentQuestion.id, res.submission);
        return next;
      });
      setSavingMsg('Saved');
    } catch {
      setSavingMsg('Save failed');
    }
  }

  async function handleRunSample() {
    if (!data || !currentQuestion) return;
    setRunningCode(true);
    setEvalOutput(null);
    try {
      const res = await apiFetch<{ evaluation: CodeEvaluationSummary }>(
        `/api/attempts/${data.attempt.id}/run`,
        {
          method: 'POST',
          body: JSON.stringify({
            questionId: currentQuestion.id,
            code: codeDraft,
            language,
          }),
        }
      );
      setEvalOutput(res.evaluation);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Execution failed');
    } finally {
      setRunningCode(false);
    }
  }

  async function handleSubmitCode() {
    if (!data || !currentQuestion) return;
    setRunningCode(true);
    setSavingMsg('Evaluating all test cases...');
    try {
      const res = await apiFetch<{
        submission: Submission;
        evaluation?: CodeEvaluationSummary;
      }>(`/api/attempts/${data.attempt.id}/answers`, {
        method: 'PUT',
        body: JSON.stringify({
          questionId: currentQuestion.id,
          submittedCode: codeDraft,
          language,
          runEvaluation: true,
        }),
      });
      setSubmissions((prev) => {
        const next = new Map(prev);
        next.set(currentQuestion.id, res.submission);
        return next;
      });
      if (res.evaluation) setEvalOutput(res.evaluation);
      setSavingMsg(
        `Saved (${res.submission.passedCases}/${res.submission.totalCases} test cases passed)`
      );
    } catch (err) {
      setSavingMsg(err instanceof ApiError ? err.message : 'Evaluation failed');
    } finally {
      setRunningCode(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-400 text-sm">
        Initializing secure assessment environment...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-950 px-4 text-center">
        <p className="text-sm text-rose-300">{error ?? 'Assessment unavailable'}</p>
        <button
          onClick={() => navigate('/assessments')}
          className="rounded-lg border border-slate-700 bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
        >
          Back to Assessments
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-900/95 backdrop-blur px-6 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Terminal className="h-5 w-5 text-indigo-400" />
            <div>
              <h1 className="text-sm font-bold text-white">{data.assessment.title}</h1>
              <p className="text-[11px] text-slate-400">
                Tab switches: {tabSwitches} {savingMsg ? `· ${savingMsg}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => void document.documentElement.requestFullscreen?.()}
              className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-300 hover:border-slate-600"
              title="Enter fullscreen"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Fullscreen
            </button>

            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm font-bold ${
                (remainingMs ?? 0) < 120_000
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                  : 'border-indigo-500/40 bg-indigo-500/10 text-indigo-200'
              }`}
            >
              <Clock className="h-4 w-4" />
              {formatCountdown(remainingMs ?? 0)}
            </div>

            <button
              onClick={() => void handleSubmitAssessment()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
            >
              <Send className="h-3.5 w-3.5" />
              Submit OA
            </button>
          </div>
        </div>
      </header>

      {proctoringWarning && (
        <div className="border-b border-amber-500/30 bg-amber-500/10 px-6 py-2 text-xs text-amber-200 flex items-center justify-center gap-2">
          <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
          {proctoringWarning}
        </div>
      )}

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-6 py-6 lg:flex-row">
        <aside className="w-full lg:w-64 shrink-0 space-y-4">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Sections
            </p>
            <div className="space-y-1.5">
              {sections.map((sec, idx) => (
                <button
                  key={sec.id}
                  onClick={() => {
                    setActiveSectionIdx(idx);
                    setActiveQuestionIdx(0);
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                    idx === activeSectionIdx
                      ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                  }`}
                >
                  <div>{sec.title}</div>
                  <div className="text-[10px] text-slate-500">
                    {sec.type} · {sec.questions.length} Qs
                  </div>
                </button>
              ))}
            </div>
          </div>

          {currentSection && (
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Question Palette
              </p>
              <div className="grid grid-cols-5 gap-2">
                {currentSection.questions.map((q, qIdx) => {
                  const answered = Boolean(
                    submissions.get(q.id)?.selectedOption || submissions.get(q.id)?.submittedCode
                  );
                  return (
                    <button
                      key={q.id}
                      onClick={() => setActiveQuestionIdx(qIdx)}
                      className={`h-8 rounded-lg border text-xs font-semibold transition ${
                        qIdx === activeQuestionIdx
                          ? 'border-indigo-400 bg-indigo-600 text-white'
                          : answered
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600'
                      }`}
                    >
                      {qIdx + 1}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        <section className="flex-1 rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          {!currentQuestion ? (
            <p className="text-sm text-slate-400">No questions in this section.</p>
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
                <div>
                  <span className="text-xs font-medium text-indigo-400">
                    {currentSection.title} · Question {activeQuestionIdx + 1}
                  </span>
                  <h2 className="mt-1 text-xl font-bold text-white">{currentQuestion.title}</h2>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded bg-slate-800 px-2.5 py-1 text-slate-300">
                    {currentQuestion.topic}
                  </span>
                  <span className="rounded bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 text-emerald-300">
                    +{currentQuestion.marks} marks
                  </span>
                  {currentQuestion.negativeMarks > 0 && (
                    <span className="rounded bg-rose-500/10 border border-rose-500/30 px-2.5 py-1 text-rose-300">
                      -{currentQuestion.negativeMarks}
                    </span>
                  )}
                </div>
              </div>

              <div className="whitespace-pre-wrap text-sm leading-relaxed text-slate-200">
                {currentQuestion.prompt}
              </div>

              {currentQuestion.type === 'MCQ' ? (
                <div className="space-y-3">
                  {(currentQuestion.options ?? []).map((opt) => {
                    const selected = currentSubmission?.selectedOption === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void handleSelectMcq(opt.id)}
                        className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                          selected
                            ? 'border-indigo-500 bg-indigo-500/15 text-white'
                            : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${
                            selected
                              ? 'border-indigo-400 bg-indigo-600 text-white'
                              : 'border-slate-700 text-slate-400'
                          }`}
                        >
                          {opt.id}
                        </span>
                        <span>{opt.text}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-4">
                  {currentQuestion.testCases && currentQuestion.testCases.length > 0 && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                        Sample Test Cases ({currentQuestion.hiddenTestCaseCount ?? 0} hidden cases
                        will run on submit)
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {currentQuestion.testCases.map((tc, i) => (
                          <div
                            key={i}
                            className="rounded-lg border border-slate-800 bg-slate-900/60 p-3 font-mono text-xs"
                          >
                            <div className="text-slate-400">Input:</div>
                            <pre className="mt-0.5 text-slate-200 whitespace-pre-wrap">{tc.input}</pre>
                            <div className="mt-2 text-slate-400">Expected:</div>
                            <pre className="mt-0.5 text-emerald-300 whitespace-pre-wrap">
                              {tc.expectedOutput}
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={language}
                      onChange={(e) => {
                        const next = e.target.value as 'javascript' | 'python';
                        setLanguage(next);
                        if (currentQuestion.starterCode?.[next]) {
                          setCodeDraft(currentQuestion.starterCode[next]);
                        }
                      }}
                      className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200"
                    >
                      <option value="javascript">JavaScript (Node)</option>
                      <option value="python">Python 3</option>
                    </select>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={runningCode}
                        onClick={() => void handleRunSample()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-1.5 text-xs font-semibold text-slate-200 hover:border-slate-500 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5 text-indigo-400" />
                        Run Sample
                      </button>
                      <button
                        type="button"
                        disabled={runningCode}
                        onClick={() => void handleSubmitCode()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Save & Evaluate All
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={12}
                    value={codeDraft}
                    onChange={(e) => setCodeDraft(e.target.value)}
                    onPaste={() => void reportProctoringEvent('PASTE_ATTEMPT')}
                    spellCheck={false}
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100 focus:border-indigo-500 focus:outline-none"
                  />

                  {evalOutput && (
                    <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className={evalOutput.allPassed ? 'text-emerald-400' : 'text-amber-300'}>
                          Passed {evalOutput.passedCases} / {evalOutput.totalCases} test cases
                        </span>
                      </div>
                      <div className="space-y-2">
                        {evalOutput.results.map((r) => (
                          <div
                            key={r.index}
                            className={`rounded-lg border p-2.5 font-mono text-xs ${
                              r.passed
                                ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-200'
                                : 'border-rose-500/30 bg-rose-500/5 text-rose-200'
                            }`}
                          >
                            <div className="flex justify-between">
                              <span>
                                Case #{r.index + 1} {r.isHidden ? '(Hidden)' : '(Sample)'}:{' '}
                                {r.passed ? 'PASSED' : 'FAILED'}
                              </span>
                              <span>{r.runtimeMs}ms</span>
                            </div>
                            {!r.isHidden && !r.passed && (
                              <div className="mt-1 text-[11px] text-slate-300">
                                Expected: {r.expectedOutput} | Actual: {r.actualOutput ?? r.error}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-800 pt-4">
                <button
                  type="button"
                  disabled={activeQuestionIdx === 0}
                  onClick={() => setActiveQuestionIdx((i) => Math.max(0, i - 1))}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-1.5 text-xs font-medium text-slate-300 disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={activeQuestionIdx >= currentSection.questions.length - 1}
                  onClick={() =>
                    setActiveQuestionIdx((i) =>
                      Math.min(currentSection.questions.length - 1, i + 1)
                    )
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-1.5 text-xs font-medium text-slate-300 disabled:opacity-40"
                >
                  Next Question
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
