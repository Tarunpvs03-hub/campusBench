import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { Activity, AlertTriangle, ShieldAlert } from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { apiFetch, getAccessToken } from '../lib/api';

interface LiveTelemetry {
  activeCount: number;
  flaggedAttempts: Array<{
    attemptId: string;
    assessmentTitle: string;
    studentName: string;
    rollNumber: string | null;
    branch: string | null;
    status: string;
    tabSwitchCount: number;
    totalEvents: number;
  }>;
  recentEvents: Array<{
    id: string;
    attemptId: string;
    assessmentTitle?: string;
    studentName: string;
    eventType: string;
    tabSwitchCount: number;
    createdAt: string;
  }>;
}

export function ProctoringPage() {
  const [telemetry, setTelemetry] = useState<LiveTelemetry | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);

  useEffect(() => {
    void apiFetch<LiveTelemetry>('/api/proctoring/live').then(setTelemetry);

    const token = getAccessToken();
    if (!token) return;

    const socket = io('/', {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => {
      setLiveConnected(true);
      socket.emit('proctor:join');
    });

    socket.on('disconnect', () => setLiveConnected(false));

    socket.on(
      'proctoring:event',
      (ev: {
        id: string;
        attemptId: string;
        studentName: string;
        eventType: string;
        tabSwitchCount: number;
        createdAt: string;
      }) => {
        setTelemetry((prev) =>
          prev
            ? {
                ...prev,
                recentEvents: [ev, ...prev.recentEvents].slice(0, 100),
              }
            : prev
        );
      }
    );

    return () => {
      socket.disconnect();
    };
  }, []);

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Live Proctoring Telemetry</h1>
            <p className="text-sm text-slate-400">
              Real-time Socket.io audit stream for tab switches, window blurs, and fullscreen exits.
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
              liveConnected
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-slate-700 bg-slate-900 text-slate-400'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            {liveConnected ? 'Live Stream Connected' : 'Connecting Stream...'}
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <p className="text-xs text-slate-400">Active In-Progress OAs</p>
            <p className="mt-1 text-2xl font-bold text-white">{telemetry?.activeCount ?? 0}</p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <p className="text-xs text-slate-400">Flagged Attempts (&ge; 3 switches)</p>
            <p className="mt-1 text-2xl font-bold text-rose-400">
              {telemetry?.flaggedAttempts.length ?? 0}
            </p>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
            <p className="text-xs text-slate-400">Recent Audit Events</p>
            <p className="mt-1 text-2xl font-bold text-amber-300">
              {telemetry?.recentEvents.length ?? 0}
            </p>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <AlertTriangle className="h-4 w-4 text-rose-400" />
              Flagged Candidates
            </h2>
            <div className="mt-4 space-y-2.5">
              {telemetry?.flaggedAttempts.map((f) => (
                <div
                  key={f.attemptId}
                  className="flex items-center justify-between rounded-xl border border-rose-500/20 bg-rose-500/5 p-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {f.studentName}{' '}
                      <span className="text-xs font-normal text-slate-400">
                        ({f.rollNumber ?? f.branch ?? 'N/A'})
                      </span>
                    </p>
                    <p className="text-xs text-slate-400">{f.assessmentTitle}</p>
                  </div>
                  <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                    {f.tabSwitchCount} tab switches
                  </span>
                </div>
              ))}
              {telemetry?.flaggedAttempts.length === 0 && (
                <p className="text-xs text-slate-500">No flagged attempts detected.</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Audit Event Feed
            </h2>
            <div className="mt-4 max-h-96 space-y-2 overflow-y-auto pr-1">
              {telemetry?.recentEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">{ev.studentName}</span>{' '}
                    <span className="text-amber-300">{ev.eventType}</span>
                    {ev.assessmentTitle && (
                      <span className="text-slate-500"> · {ev.assessmentTitle}</span>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {new Date(ev.createdAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
              {telemetry?.recentEvents.length === 0 && (
                <p className="text-xs text-slate-500">No proctoring events recorded yet.</p>
              )}
            </div>
          </section>
        </div>
      </div>
    </AppShell>
  );
}
