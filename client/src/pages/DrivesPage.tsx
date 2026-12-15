import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Filter,
  Plus,
  Users,
  XCircle,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiFetch } from '../lib/api';
import type {
  DriveRegistration,
  DriveStatus,
  PlacementDrive,
  RegistrationStatus,
} from '../types/campus';

export function DrivesPage() {
  const { user } = useAuth();
  const [drives, setDrives] = useState<PlacementDrive[]>([]);
  const [eligibleOnly, setEligibleOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [description, setDescription] = useState('');
  const [packageLpa, setPackageLpa] = useState('');
  const [minCgpa, setMinCgpa] = useState('7.0');
  const [allowedBranches, setAllowedBranches] = useState('CSE, IT, ECE');
  const [maxBacklogs, setMaxBacklogs] = useState('0');
  const [graduationYear, setGraduationYear] = useState('2027');
  const [registrationDeadline, setRegistrationDeadline] = useState('2027-01-31T23:59');
  const [status, setStatus] = useState<DriveStatus>('OPEN');

  const [selectedDriveId, setSelectedDriveId] = useState<string | null>(null);
  const [registrations, setRegistrations] = useState<DriveRegistration[]>([]);

  const isStaff = user?.role === 'COORDINATOR' || user?.role === 'RECRUITER';

  const loadDrives = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (eligibleOnly) params.set('eligibleOnly', 'true');
      if (search.trim()) params.set('search', search.trim());
      const res = await apiFetch<{ drives: PlacementDrive[] }>(
        `/api/drives${params.toString() ? `?${params.toString()}` : ''}`
      );
      setDrives(res.drives);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to load placement drives',
      });
    } finally {
      setLoading(false);
    }
  }, [eligibleOnly, search]);

  useEffect(() => {
    void loadDrives();
  }, [loadDrives]);

  async function handleCreateDrive(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch('/api/drives', {
        method: 'POST',
        body: JSON.stringify({
          companyName,
          roleTitle,
          description,
          packageLpa: packageLpa ? Number(packageLpa) : null,
          minCgpa: Number(minCgpa),
          allowedBranches: allowedBranches
            .split(',')
            .map((b) => b.trim())
            .filter(Boolean),
          maxBacklogs: Number(maxBacklogs),
          graduationYear: Number(graduationYear),
          registrationDeadline: new Date(registrationDeadline).toISOString(),
          status,
        }),
      });
      setShowCreate(false);
      setCompanyName('');
      setRoleTitle('');
      setDescription('');
      setFeedback({ type: 'ok', text: 'Placement drive created.' });
      await loadDrives();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to create drive',
      });
    }
  }

  async function handleRegister(driveId: string) {
    setFeedback(null);
    try {
      await apiFetch(`/api/drives/${driveId}/register`, { method: 'POST' });
      setFeedback({ type: 'ok', text: 'Successfully registered for drive!' });
      await loadDrives();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Registration failed',
      });
    }
  }

  async function handleStatusChange(driveId: string, nextStatus: DriveStatus) {
    try {
      await apiFetch(`/api/drives/${driveId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadDrives();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to update status',
      });
    }
  }

  async function openRegistrations(driveId: string) {
    if (selectedDriveId === driveId) {
      setSelectedDriveId(null);
      return;
    }
    try {
      const res = await apiFetch<{ registrations: DriveRegistration[] }>(
        `/api/drives/${driveId}/registrations`
      );
      setRegistrations(res.registrations);
      setSelectedDriveId(driveId);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load registrations',
      });
    }
  }

  async function updateRegStatus(
    driveId: string,
    registrationId: string,
    nextStatus: RegistrationStatus
  ) {
    try {
      await apiFetch(`/api/drives/${driveId}/registrations/${registrationId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const res = await apiFetch<{ registrations: DriveRegistration[] }>(
        `/api/drives/${driveId}/registrations`
      );
      setRegistrations(res.registrations);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to update applicant status',
      });
    }
  }

  return (
    <AppShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-white">Placement Drives</h1>
            <p className="text-sm text-slate-400">
              Automated CGPA, branch, backlog, and batch eligibility engine.
            </p>
          </div>
          {isStaff && (
            <button
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
            >
              <Plus className="h-4 w-4" />
              {showCreate ? 'Close Form' : 'New Placement Drive'}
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
            onSubmit={handleCreateDrive}
            className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6 sm:grid-cols-2"
          >
            <div>
              <label className="block text-xs font-medium text-slate-400">Company Name</label>
              <input
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder="Acme Systems"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">Role Title</label>
              <input
                required
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Software Engineer (Full-Time)"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-400">Description</label>
              <textarea
                required
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Role expectations, assessment rounds, and location..."
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">Package (LPA)</label>
              <input
                type="number"
                step="0.1"
                value={packageLpa}
                onChange={(e) => setPackageLpa(e.target.value)}
                placeholder="18.5"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">Min CGPA</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={minCgpa}
                onChange={(e) => setMinCgpa(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">
                Allowed Branches (comma-separated, empty = all)
              </label>
              <input
                value={allowedBranches}
                onChange={(e) => setAllowedBranches(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400">Max Backlogs</label>
                <input
                  type="number"
                  min="0"
                  value={maxBacklogs}
                  onChange={(e) => setMaxBacklogs(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400">Graduation Year</label>
                <input
                  type="number"
                  value={graduationYear}
                  onChange={(e) => setGraduationYear(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">
                Registration Deadline
              </label>
              <input
                type="datetime-local"
                value={registrationDeadline}
                onChange={(e) => setRegistrationDeadline(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-400">Initial Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as DriveStatus)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
              >
                <option value="OPEN">OPEN</option>
                <option value="DRAFT">DRAFT</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Publish Drive
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search company or role..."
            className="w-full max-w-xs rounded-lg border border-slate-800 bg-slate-900 px-3.5 py-2 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          {!isStaff && (
            <button
              onClick={() => setEligibleOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                eligibleOnly
                  ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300'
                  : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Filter className="h-3.5 w-3.5" />
              Eligible Only
            </button>
          )}
        </div>

        {loading ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            Loading placement drives...
          </div>
        ) : drives.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-8 text-center text-sm text-slate-400">
            No drives match your filters.
          </div>
        ) : (
          <div className="space-y-4">
            {drives.map((drive) => (
              <div
                key={drive.id}
                className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Briefcase className="h-4 w-4 text-indigo-400" />
                      <h2 className="text-lg font-bold text-white">
                        {drive.companyName} — {drive.roleTitle}
                      </h2>
                      <span className="rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 text-[11px] font-medium text-slate-300">
                        {drive.status}
                      </span>
                      {drive.packageLpa && (
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                          {drive.packageLpa} LPA
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-300">{drive.description}</p>
                    <p className="text-xs text-slate-400">
                      Min CGPA: <strong className="text-slate-200">{drive.minCgpa.toFixed(2)}</strong> ·
                      Branches:{' '}
                      <strong className="text-slate-200">
                        {drive.allowedBranches.length ? drive.allowedBranches.join(', ') : 'All'}
                      </strong>{' '}
                      · Max Backlogs: <strong className="text-slate-200">{drive.maxBacklogs}</strong> ·
                      Batch: <strong className="text-slate-200">{drive.graduationYear}</strong> ·
                      Deadline:{' '}
                      <strong className="text-slate-200">
                        {new Date(drive.registrationDeadline).toLocaleString()}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isStaff ? (
                      drive.myRegistration ? (
                        <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2 text-xs font-semibold text-emerald-300">
                          <CheckCircle2 className="h-4 w-4" />
                          {drive.myRegistration.status}
                        </span>
                      ) : (
                        <button
                          disabled={!drive.eligibility?.eligible}
                          onClick={() => void handleRegister(drive.id)}
                          className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
                        >
                          {drive.eligibility?.eligible ? 'Apply Now' : 'Not Eligible'}
                        </button>
                      )
                    ) : (
                      <>
                        <select
                          value={drive.status}
                          onChange={(e) =>
                            void handleStatusChange(drive.id, e.target.value as DriveStatus)
                          }
                          className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200"
                        >
                          <option value="DRAFT">DRAFT</option>
                          <option value="OPEN">OPEN</option>
                          <option value="CLOSED">CLOSED</option>
                          <option value="COMPLETED">COMPLETED</option>
                        </select>
                        <button
                          onClick={() => void openRegistrations(drive.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-600"
                        >
                          <Users className="h-3.5 w-3.5 text-indigo-400" />
                          Applicants ({drive.registrationCount})
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {!isStaff && drive.eligibility && !drive.eligibility.eligible && !drive.myRegistration && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-rose-500/20 bg-rose-500/5 px-3 py-2 text-xs text-rose-300">
                    <XCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{drive.eligibility.reasons.join(' · ')}</span>
                  </div>
                )}

                {isStaff && selectedDriveId === drive.id && (
                  <div className="mt-4 overflow-x-auto rounded-xl border border-slate-800 bg-slate-950 p-4">
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Registered Students
                    </h3>
                    {registrations.length === 0 ? (
                      <p className="text-xs text-slate-500">No students have registered yet.</p>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-800 text-slate-400">
                            <th className="py-2 pr-3">Student</th>
                            <th className="py-2 pr-3">Roll</th>
                            <th className="py-2 pr-3">Branch</th>
                            <th className="py-2 pr-3">CGPA</th>
                            <th className="py-2 pr-3">Status</th>
                            <th className="py-2">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {registrations.map((reg) => (
                            <tr key={reg.id} className="border-b border-slate-900 text-slate-200">
                              <td className="py-2 pr-3">
                                <p className="font-medium">{reg.student?.name}</p>
                                <p className="text-[11px] text-slate-500">{reg.student?.email}</p>
                              </td>
                              <td className="py-2 pr-3">
                                {reg.student?.studentProfile?.rollNumber ?? '—'}
                              </td>
                              <td className="py-2 pr-3">
                                {reg.student?.studentProfile?.branch ?? '—'}
                              </td>
                              <td className="py-2 pr-3">
                                {reg.student?.studentProfile?.cgpa.toFixed(2) ?? '—'}
                              </td>
                              <td className="py-2 pr-3">{reg.status}</td>
                              <td className="py-2">
                                <div className="flex gap-1.5">
                                  {(['REGISTERED', 'SHORTLISTED', 'REJECTED'] as const).map((st) => (
                                    <button
                                      key={st}
                                      onClick={() => void updateRegStatus(drive.id, reg.id, st)}
                                      className={`rounded px-2 py-0.5 text-[11px] font-medium border ${
                                        reg.status === st
                                          ? 'border-indigo-500 bg-indigo-500/20 text-indigo-200'
                                          : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-white'
                                      }`}
                                    >
                                      {st}
                                    </button>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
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
