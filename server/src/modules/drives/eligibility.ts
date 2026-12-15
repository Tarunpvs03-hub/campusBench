import type { PlacementDrive, StudentProfile } from '@prisma/client';

export interface EligibilityChecks {
  cgpa: boolean;
  branch: boolean;
  backlogs: boolean;
  graduationYear: boolean;
  driveOpen: boolean;
  beforeDeadline: boolean;
}

export interface EligibilityResult {
  eligible: boolean;
  academicallyEligible: boolean;
  reasons: string[];
  checks: EligibilityChecks;
}

export function evaluateEligibility(
  profile: Pick<StudentProfile, 'cgpa' | 'branch' | 'activeBacklogs' | 'graduationYear'>,
  drive: Pick<
    PlacementDrive,
    'minCgpa' | 'allowedBranches' | 'maxBacklogs' | 'graduationYear' | 'status' | 'registrationDeadline'
  >,
  now: Date = new Date()
): EligibilityResult {
  const reasons: string[] = [];

  const cgpaOk = profile.cgpa >= drive.minCgpa;
  if (!cgpaOk) {
    reasons.push(`Minimum CGPA ${drive.minCgpa.toFixed(2)} required (yours: ${profile.cgpa.toFixed(2)})`);
  }

  const normalizedAllowed = drive.allowedBranches.map((b) => b.trim().toUpperCase()).filter(Boolean);
  const branchOk =
    normalizedAllowed.length === 0 || normalizedAllowed.includes(profile.branch.trim().toUpperCase());
  if (!branchOk) {
    reasons.push(`Branch ${profile.branch} is not in allowed branches (${normalizedAllowed.join(', ')})`);
  }

  const backlogsOk = profile.activeBacklogs <= drive.maxBacklogs;
  if (!backlogsOk) {
    reasons.push(
      `At most ${drive.maxBacklogs} active backlog(s) allowed (yours: ${profile.activeBacklogs})`
    );
  }

  const batchOk = profile.graduationYear === drive.graduationYear;
  if (!batchOk) {
    reasons.push(
      `Only graduation batch ${drive.graduationYear} is eligible (yours: ${profile.graduationYear})`
    );
  }

  const driveOpen = drive.status === 'OPEN';
  if (!driveOpen) {
    reasons.push(`Drive is currently ${drive.status}`);
  }

  const beforeDeadline = now.getTime() <= new Date(drive.registrationDeadline).getTime();
  if (!beforeDeadline) {
    reasons.push('Registration deadline has passed');
  }

  const academicallyEligible = cgpaOk && branchOk && backlogsOk && batchOk;
  const eligible = academicallyEligible && driveOpen && beforeDeadline;

  return {
    eligible,
    academicallyEligible,
    reasons,
    checks: {
      cgpa: cgpaOk,
      branch: branchOk,
      backlogs: backlogsOk,
      graduationYear: batchOk,
      driveOpen,
      beforeDeadline,
    },
  };
}
