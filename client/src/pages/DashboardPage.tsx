import { Briefcase, Code2, LogOut, ShieldAlert, Terminal, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function DashboardPage() {
  const { user, logout } = useAuth();

  if (!user) return null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              <Terminal className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight">CampusBench</span>
            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-0.5 text-xs font-medium text-indigo-300">
              {user.role}
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium text-slate-100">{user.name}</p>
              <p className="text-xs text-slate-400">{user.email}</p>
            </div>
            <button
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8 space-y-8">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <h1 className="text-2xl font-bold">Welcome back, {user.name}</h1>
          <p className="mt-1 text-sm text-slate-400">
            Milestone 1 Foundation is active — PostgreSQL schema & role-based session auth are wired up.
          </p>

          {user.role === 'STUDENT' && user.studentProfile && (
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Branch</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {user.studentProfile.branch}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">CGPA</p>
                <p className="mt-1 text-lg font-semibold text-emerald-400">
                  {user.studentProfile.cgpa.toFixed(2)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Graduation Batch</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {user.studentProfile.graduationYear}
                </p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4">
                <p className="text-xs text-slate-400">Active Backlogs</p>
                <p className="mt-1 text-lg font-semibold text-white">
                  {user.studentProfile.activeBacklogs}
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
            <Briefcase className="h-5 w-5 text-indigo-400" />
            <h2 className="mt-3 font-semibold text-white">Placement Drives</h2>
            <p className="mt-1 text-xs text-slate-400">
              Coming in Milestone 2: Automated CGPA/branch eligibility gating and one-click drive registration.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
            <Code2 className="h-5 w-5 text-emerald-400" />
            <h2 className="mt-3 font-semibold text-white">Timed Mock & Live OAs</h2>
            <p className="mt-1 text-xs text-slate-400">
              Coming in Milestones 3–4: Multi-section MCQ + Coding rounds with Socket.io timer sync.
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
            {user.role === 'STUDENT' ? (
              <UserCheck className="h-5 w-5 text-amber-400" />
            ) : (
              <ShieldAlert className="h-5 w-5 text-amber-400" />
            )}
            <h2 className="mt-3 font-semibold text-white">
              {user.role === 'STUDENT' ? 'Readiness Analytics' : 'Live Proctoring Telemetry'}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Coming in Milestone 5: Topic-level weak area tracking, percentiles, and tab-switch audit logs.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
