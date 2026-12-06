export type Role = 'STUDENT' | 'COORDINATOR' | 'RECRUITER';

export interface StudentProfile {
  id: string;
  userId: string;
  rollNumber: string | null;
  branch: string;
  cgpa: number;
  activeBacklogs: number;
  graduationYear: number;
  skills: string[];
}

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  createdAt: string;
  studentProfile: StudentProfile | null;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  role: Role;
  studentProfile?: {
    rollNumber?: string;
    branch: string;
    cgpa: number;
    activeBacklogs: number;
    graduationYear: number;
    skills: string[];
  };
}

export interface LoginPayload {
  email: string;
  password: string;
}
