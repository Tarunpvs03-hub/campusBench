import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Database, Plus, Trash2 } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { ApiError, apiFetch } from '../lib/api';
import type { Difficulty, Question, QuestionType } from '../types/campus';

export function QuestionBankPage() {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [type, setType] = useState<QuestionType>('MCQ');
  const [topic, setTopic] = useState('DBMS');
  const [difficulty, setDifficulty] = useState<Difficulty>('MEDIUM');
  const [title, setTitle] = useState('');
  const [prompt, setPrompt] = useState('');
  const [marks, setMarks] = useState('2');
  const [optA, setOptA] = useState('');
  const [optB, setOptB] = useState('');
  const [optC, setOptC] = useState('');
  const [optD, setOptD] = useState('');
  const [correctOption, setCorrectOption] = useState('A');
  const [sampleInput, setSampleInput] = useState('5\n1 2 3 4 5');
  const [sampleOutput, setSampleOutput] = useState('15');
  const [hiddenInput, setHiddenInput] = useState('3\n10 20 30');
  const [hiddenOutput, setHiddenOutput] = useState('60');

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (typeFilter) params.set('type', typeFilter);
      const res = await apiFetch<{ questions: Question[] }>(
        `/api/questions${params.toString() ? `?${params.toString()}` : ''}`
      );
      setQuestions(res.questions);
    } finally {
      setLoading(false);
    }
  }, [search, typeFilter]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const payload =
      type === 'MCQ'
        ? {
            type,
            topic,
            difficulty,
            title,
            prompt,
            marks: Number(marks),
            options: [
              { id: 'A', text: optA },
              { id: 'B', text: optB },
              ...(optC ? [{ id: 'C', text: optC }] : []),
              ...(optD ? [{ id: 'D', text: optD }] : []),
            ],
            correctOption,
          }
        : {
            type,
            topic,
            difficulty,
            title,
            prompt,
            marks: Number(marks),
            starterCode: {
              javascript:
                'function solve(input) {\n  // Write your solution and return output\n  return "";\n}\n',
              python: 'import sys\ndata = sys.stdin.read().strip().split()\n',
            },
            testCases: [
              { input: sampleInput, expectedOutput: sampleOutput, isHidden: false },
              { input: hiddenInput, expectedOutput: hiddenOutput, isHidden: true },
            ],
          };

    try {
      await apiFetch('/api/questions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setTitle('');
      setPrompt('');
      setShowForm(false);
      await loadQuestions();
    } catch (err) {
      setFeedback(err instanceof ApiError ? err.message : 'Unable to save question');
    }
  }

  async function handleDelete(id: string) {
    await apiFetch(`/api/questions/${id}`, { method: 'DELETE' });
    await loadQuestions();
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Question Bank</h1>
            <p className="text-sm text-slate-400">
              Reusable MCQ and Coding problems tagged by topic and difficulty.
            </p>
          </div>
          <button
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            {showForm ? 'Close' : 'Add Question'}
          </button>
        </div>

        {feedback && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {feedback}
          </div>
        )}

        {showForm && (
          <form
            onSubmit={handleCreate}
            className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 sm:grid-cols-3"
          >
            <div>
              <label className="block text-xs font-medium text-slate-400">Question Type</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value as QuestionType)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="MCQ">MCQ</option>
                <option value="CODING">CODING</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">Topic</label>
              <input
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-400">Difficulty</label>
                <select
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as Difficulty)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                >
                  <option value="EASY">EASY</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HARD">HARD</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400">Marks</label>
                <input
                  type="number"
                  min="1"
                  value={marks}
                  onChange={(e) => setMarks(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-400">Title</label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., B+ Tree Indexing or Two Sum"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-medium text-slate-400">Prompt</label>
              <textarea
                required
                rows={3}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>

            {type === 'MCQ' ? (
              <>
                <input
                  required
                  value={optA}
                  onChange={(e) => setOptA(e.target.value)}
                  placeholder="Option A"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <input
                  required
                  value={optB}
                  onChange={(e) => setOptB(e.target.value)}
                  placeholder="Option B"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <input
                  value={optC}
                  onChange={(e) => setOptC(e.target.value)}
                  placeholder="Option C (optional)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <input
                  value={optD}
                  onChange={(e) => setOptD(e.target.value)}
                  placeholder="Option D (optional)"
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
                <div>
                  <select
                    value={correctOption}
                    onChange={(e) => setCorrectOption(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  >
                    <option value="A">Correct: A</option>
                    <option value="B">Correct: B</option>
                    <option value="C">Correct: C</option>
                    <option value="D">Correct: D</option>
                  </select>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-400">Sample Input</label>
                  <textarea
                    rows={2}
                    value={sampleInput}
                    onChange={(e) => setSampleInput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-400">Sample Output</label>
                  <textarea
                    rows={2}
                    value={sampleOutput}
                    onChange={(e) => setSampleOutput(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                  />
                </div>
                <div className="sm:col-span-3 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-400">Hidden Input</label>
                    <textarea
                      rows={2}
                      value={hiddenInput}
                      onChange={(e) => setHiddenInput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400">
                      Hidden Expected Output
                    </label>
                    <textarea
                      rows={2}
                      value={hiddenOutput}
                      onChange={(e) => setHiddenOutput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-white"
                    />
                  </div>
                </div>
              </>
            )}

            <div className="sm:col-span-3 flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Save to Question Bank
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title or topic..."
            className="w-full max-w-xs rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-sm text-white"
          />
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-200"
          >
            <option value="">All Types</option>
            <option value="MCQ">MCQ</option>
            <option value="CODING">CODING</option>
          </select>
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            Loading question bank...
          </div>
        ) : (
          <div className="grid gap-3">
            {questions.map((q) => (
              <div
                key={q.id}
                className="flex items-start justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Database className="h-3.5 w-3.5 text-indigo-400" />
                    <h3 className="text-sm font-semibold text-white">{q.title}</h3>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                      {q.type}
                    </span>
                    <span className="rounded bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium text-indigo-300">
                      {q.topic}
                    </span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[10px] text-slate-400">
                      {q.difficulty} · {q.marks}m
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400 line-clamp-2">{q.prompt}</p>
                </div>
                <button
                  onClick={() => void handleDelete(q.id)}
                  className="rounded-lg border border-slate-800 p-2 text-slate-400 hover:border-rose-500/40 hover:text-rose-400"
                  title="Delete question"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
