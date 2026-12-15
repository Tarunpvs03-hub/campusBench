import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, Clock, Code2, Eye, Layers, Play, Plus } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import type { Assessment, PlacementDrive, Question, SectionType } from '../types/campus';

export function AssessmentsPage() {
  const { user } = useAuth();
  const isStaff = user?.role === 'COORDINATOR' || user?.role === 'RECRUITER';

  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [drives, setDrives] = useState<PlacementDrive[]>([]);
  const [bankQuestions, setBankQuestions] = useState<Question[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [durationMinutes, setDurationMinutes] = useState('45');
  const [isMock, setIsMock] = useState(true);
  const [driveId, setDriveId] = useState('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Assessment | null>(null);
  const [secTitle, setSecTitle] = useState('');
  const [secType, setSecType] = useState<SectionType>('APTITUDE');
  const [selectedSectionId, setSelectedSectionId] = useState<string>('');
  const [selectedQuestionId, setSelectedQuestionId] = useState<string>('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [assRes, drivesRes] = await Promise.all([
        apiFetch<{ assessments: Assessment[] }>('/api/assessments'),
        apiFetch<{ drives: PlacementDrive[] }>('/api/drives'),
      ]);
      setAssessments(assRes.assessments);
      setDrives(drivesRes.drives);
      if (isStaff) {
        const qRes = await apiFetch<{ questions: Question[] }>('/api/questions');
        setBankQuestions(qRes.questions);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to load assessments',
      });
    } finally {
      setLoading(false);
    }
  }, [isStaff]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function openBuilder(id: string) {
    if (editingId === id) {
      setEditingId(null);
      setDetail(null);
      return;
    }
    const res = await apiFetch<{ assessment: Assessment }>(`/api/assessments/${id}`);
    setDetail(res.assessment);
    setEditingId(id);
    if (res.assessment.sections?.length) {
      setSelectedSectionId(res.assessment.sections[0].id);
    }
  }

  async function handleCreateAssessment(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await apiFetch<{ assessment: Assessment }>('/api/assessments', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          durationMinutes: Number(durationMinutes),
          isMock,
          driveId: driveId || null,
        }),
      });
      setTitle('');
      setDescription('');
      setShowCreate(false);
      setFeedback({ type: 'ok', text: 'Assessment created. Add sections & questions below.' });
      await loadData();
      await openBuilder(res.assessment.id);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to create assessment',
      });
    }
  }

  async function handleAddSection(e: FormEvent) {
    e.preventDefault();
    if (!detail) return;
    try {
      await apiFetch(`/api/assessments/${detail.id}/sections`, {
        method: 'POST',
        body: JSON.stringify({
          title: secTitle,
          type: secType,
          orderIndex: detail.sections?.length ?? 0,
        }),
      });
      setSecTitle('');
      const refreshed = await apiFetch<{ assessment: Assessment }>(`/api/assessments/${detail.id}`);
      setDetail(refreshed.assessment);
      if (refreshed.assessment.sections?.length) {
        setSelectedSectionId(
          refreshed.assessment.sections[refreshed.assessment.sections.length - 1].id
        );
      }
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to add section',
      });
    }
  }

  async function handleAttachBankQuestion() {
    if (!detail || !selectedSectionId || !selectedQuestionId) return;
    try {
      await apiFetch(`/api/assessments/${detail.id}/sections/${selectedSectionId}/questions`, {
        method: 'POST',
        body: JSON.stringify({ questionId: selectedQuestionId }),
      });
      const refreshed = await apiFetch<{ assessment: Assessment }>(`/api/assessments/${detail.id}`);
      setDetail(refreshed.assessment);
      setFeedback({ type: 'ok', text: 'Question attached to section.' });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to attach question',
      });
    }
  }

  async function togglePublish(assessment: Assessment) {
    setFeedback(null);
    try {
      await apiFetch(`/api/assessments/${assessment.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPublished: !assessment.isPublished }),
      });
      setFeedback({
        type: 'ok',
        text: !assessment.isPublished ? 'Assessment published!' : 'Assessment unpublished.',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Publish update failed',
      });
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">
              {isStaff ? 'Assessment Builder & OAs' : 'Online Assessments & Mock Tests'}
            </h1>
            <p className="text-sm text-slate-400">
              {isStaff
                ? 'Assemble timed multi-section tests (Aptitude, CS Core, Coding) from the question bank.'
                : 'Practice company-style mock OAs or attempt live drive assessments.'}
            </p>
          </div>
          {isStaff && (
            <button
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              {showCreate ? 'Close' : 'New Assessment'}
            </button>
          )}
        </div>

        {feedback && (
          <div
            className={`rounded-xl border px-4 py-3 text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        {showCreate && isStaff && (
          <form
            onSubmit={handleCreateAssessment}
            className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 sm:grid-cols-2"
          >
            <div>
              <label className="block text-xs font-medium text-slate-400">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Product Engineering Mock OA #1"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">Duration (minutes)</label>
              <input
                type="number"
                min="5"
                max="360"
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400">Description</label>
              <textarea
                required
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Multi-section OA covering CS Core MCQs and DSA coding problems."
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">
                Link to Placement Drive (optional)
              </label>
              <select
                value={driveId}
                onChange={(e) => setDriveId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="">Standalone / Practice</option>
                {drives.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.companyName} — {d.roleTitle}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2 pt-5">
              <input
                id="isMock"
                type="checkbox"
                checked={isMock}
                onChange={(e) => setIsMock(e.target.checked)}
                className="h-4 w-4 rounded border-slate-700 bg-slate-950"
              />
              <label htmlFor="isMock" className="text-sm text-slate-200">
                Practice Mock OA (allows retakes)
              </label>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Create Assessment Shell
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            Loading assessments...
          </div>
        ) : (
          <div className="space-y-4">
            {assessments.map((a) => (
              <div
                key={a.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Code2 className="h-4 w-4 text-emerald-400" />
                      <h2 className="text-lg font-bold text-white">{a.title}</h2>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          a.isMock
                            ? 'border border-indigo-500/30 bg-indigo-500/10 text-indigo-300'
                            : 'border border-amber-500/30 bg-amber-500/10 text-amber-300'
                        }`}
                      >
                        {a.isMock ? 'Mock OA' : 'Official Drive OA'}
                      </span>
                      {a.drive && (
                        <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[11px] text-slate-300">
                          {a.drive.companyName}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-300">{a.description}</p>
                    <div className="flex flex-wrap items-center gap-4 pt-1 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" /> {a.durationMinutes} min
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Layers className="h-3.5 w-3.5" /> {a.sectionCount ?? a.sections?.length ?? 0}{' '}
                        sections
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <BookOpen className="h-3.5 w-3.5" /> {a.questionCount ?? 0} questions ·{' '}
                        {a.totalMarks} marks
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isStaff ? (
                      <Link
                        to={`/oa/${a.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        <Play className="h-3.5 w-3.5" />
                        Start / Resume OA
                      </Link>
                    ) : (
                      <>
                        <button
                          onClick={() => void togglePublish(a)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            a.isPublished
                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                              : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-indigo-500'
                          }`}
                        >
                          {a.isPublished ? 'Published' : 'Publish'}
                        </button>
                        <button
                          onClick={() => void openBuilder(a.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {editingId === a.id ? 'Close Builder' : 'Configure Sections'}
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {isStaff && editingId === a.id && detail && (
                  <div className="mt-5 space-y-4 rounded-xl border border-slate-800 bg-slate-950 p-4">
                    <form onSubmit={handleAddSection} className="flex flex-wrap items-end gap-3">
                      <div className="flex-1 min-w-[200px]">
                        <label className="block text-[11px] font-medium text-slate-400">
                          New Section Title
                        </label>
                        <input
                          required
                          value={secTitle}
                          onChange={(e) => setSecTitle(e.target.value)}
                          placeholder="DSA & Problem Solving"
                          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-400">Type</label>
                        <select
                          value={secType}
                          onChange={(e) => setSecType(e.target.value as SectionType)}
                          className="mt-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                        >
                          <option value="APTITUDE">APTITUDE</option>
                          <option value="CS_CORE">CS_CORE</option>
                          <option value="CODING">CODING</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
                      >
                        Add Section
                      </button>
                    </form>

                    {detail.sections && detail.sections.length > 0 && bankQuestions.length > 0 && (
                      <div className="flex flex-wrap items-end gap-3 border-t border-slate-800 pt-4">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-400">
                            Target Section
                          </label>
                          <select
                            value={selectedSectionId}
                            onChange={(e) => setSelectedSectionId(e.target.value)}
                            className="mt-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                          >
                            {detail.sections.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.title} ({s.type})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="flex-1 min-w-[240px]">
                          <label className="block text-[11px] font-medium text-slate-400">
                            Attach Question from Bank
                          </label>
                          <select
                            value={selectedQuestionId}
                            onChange={(e) => setSelectedQuestionId(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                          >
                            <option value="">Select a bank question...</option>
                            {bankQuestions.map((q) => (
                              <option key={q.id} value={q.id}>
                                [{q.type} · {q.difficulty}] {q.title} ({q.marks}m)
                              </option>
                            ))}
                          </select>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleAttachBankQuestion()}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          Attach Question
                        </button>
                      </div>
                    )}

                    <div className="space-y-3 pt-2">
                      {detail.sections?.map((sec) => (
                        <div
                          key={sec.id}
                          className="rounded-lg border border-slate-800 bg-slate-900/60 p-3"
                        >
                          <p className="text-xs font-semibold text-indigo-300">
                            {sec.title} · {sec.type} ({sec.questions.length} questions)
                          </p>
                          <ul className="mt-2 space-y-1">
                            {sec.questions.map((q, idx) => (
                              <li key={q.id} className="text-xs text-slate-300">
                                {idx + 1}. {q.title} ({q.type} · {q.topic} · {q.marks}m)
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
