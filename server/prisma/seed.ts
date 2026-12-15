import { PrismaClient } from '@prisma/client';
import { hashSecret } from '../src/utils/password.js';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding CampusBench database...');

  const passwordHash = await hashSecret('Password123!');

  const coordinator = await prisma.user.upsert({
    where: { email: 'tpo@campus.edu' },
    update: {},
    create: {
      name: 'Dr. Ananya Rao (TPO)',
      email: 'tpo@campus.edu',
      passwordHash,
      role: 'COORDINATOR',
    },
  });

  const recruiter = await prisma.user.upsert({
    where: { email: 'recruiter@acme.io' },
    update: {},
    create: {
      name: 'Vikram Mehta (Acme Tech)',
      email: 'recruiter@acme.io',
      passwordHash,
      role: 'RECRUITER',
    },
  });

  const student1 = await prisma.user.upsert({
    where: { email: 'tarun@campus.edu' },
    update: {},
    create: {
      name: 'Tarun Kumar',
      email: 'tarun@campus.edu',
      passwordHash,
      role: 'STUDENT',
      studentProfile: {
        create: {
          rollNumber: '22CSE042',
          branch: 'CSE',
          cgpa: 8.75,
          activeBacklogs: 0,
          graduationYear: 2027,
          skills: ['TypeScript', 'PostgreSQL', 'DSA', 'React'],
        },
      },
    },
  });

  await prisma.user.upsert({
    where: { email: 'riya@campus.edu' },
    update: {},
    create: {
      name: 'Riya Sharma',
      email: 'riya@campus.edu',
      passwordHash,
      role: 'STUDENT',
      studentProfile: {
        create: {
          rollNumber: '22ECE019',
          branch: 'ECE',
          cgpa: 7.4,
          activeBacklogs: 1,
          graduationYear: 2027,
          skills: ['C++', 'Embedded Systems', 'OS'],
        },
      },
    },
  });

  const existingDrives = await prisma.placementDrive.count();
  let driveId: string | null = null;

  if (existingDrives === 0) {
    const drive1 = await prisma.placementDrive.create({
      data: {
        companyName: 'Acme Systems',
        roleTitle: 'Software Development Engineer I',
        description:
          'Full-stack & distributed systems engineering role. OA consists of CS Core MCQs + 2 DSA coding problems.',
        packageLpa: 18.5,
        minCgpa: 7.5,
        allowedBranches: ['CSE', 'IT', 'ECE'],
        maxBacklogs: 0,
        graduationYear: 2027,
        registrationDeadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
        status: 'OPEN',
        createdById: recruiter.id,
      },
    });
    driveId = drive1.id;

    await prisma.placementDrive.create({
      data: {
        companyName: 'Nimbus Cloud',
        roleTitle: 'Backend Engineer Intern',
        description: 'Summer internship focused on Go/Node microservices and PostgreSQL tuning.',
        packageLpa: 12.0,
        minCgpa: 7.0,
        allowedBranches: ['CSE', 'IT'],
        maxBacklogs: 1,
        graduationYear: 2027,
        registrationDeadline: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
        status: 'OPEN',
        createdById: coordinator.id,
      },
    });

    await prisma.driveRegistration.create({
      data: {
        driveId: drive1.id,
        studentId: student1.id,
        status: 'REGISTERED',
      },
    });
  }

  const existingQuestions = await prisma.question.count({ where: { sectionId: null } });
  if (existingQuestions === 0) {
    await prisma.question.createMany({
      data: [
        {
          sectionId: null,
          topic: 'DBMS',
          difficulty: 'MEDIUM',
          type: 'MCQ',
          title: 'ACID Isolation Anomaly',
          prompt: 'Which isolation anomaly occurs when a transaction reads uncommitted changes from another concurrent transaction?',
          marks: 2,
          negativeMarks: 0.5,
          options: [
            { id: 'A', text: 'Dirty Read' },
            { id: 'B', text: 'Phantom Read' },
            { id: 'C', text: 'Lost Update' },
            { id: 'D', text: 'Serialization Skew' },
          ],
          correctOption: 'A',
        },
        {
          sectionId: null,
          topic: 'Operating Systems',
          difficulty: 'EASY',
          type: 'MCQ',
          title: 'Deadlock Coffman Conditions',
          prompt: 'Which of the following is NOT one of the four necessary conditions for deadlock?',
          marks: 2,
          negativeMarks: 0,
          options: [
            { id: 'A', text: 'Mutual Exclusion' },
            { id: 'B', text: 'Hold and Wait' },
            { id: 'C', text: 'Preemptive Scheduling' },
            { id: 'D', text: 'Circular Wait' },
          ],
          correctOption: 'C',
        },
        {
          sectionId: null,
          topic: 'DSA',
          difficulty: 'EASY',
          type: 'CODING',
          title: 'Sum of Array Elements',
          prompt: 'Given N on line 1 and N space-separated integers on line 2, output their sum.',
          marks: 10,
          negativeMarks: 0,
          starterCode: {
            javascript:
              'function solve(input) {\n  const lines = input.trim().split(/\\s+/);\n  const n = Number(lines[0] || 0);\n  let sum = 0;\n  for (let i = 1; i <= n; i++) sum += Number(lines[i]);\n  return sum;\n}\n',
            python:
              'import sys\ndata = list(map(int, sys.stdin.read().split()))\nif data:\n    print(sum(data[1:1+data[0]]))\n',
          },
          testCases: [
            { input: '5\n1 2 3 4 5', expectedOutput: '15', isHidden: false },
            { input: '3\n10 -2 7', expectedOutput: '15', isHidden: true },
          ],
          timeLimitMs: 2000,
        },
      ],
    });
  }

  const existingAssessments = await prisma.assessment.count();
  if (existingAssessments === 0) {
    await prisma.assessment.create({
      data: {
        driveId,
        title: 'Product Engineering Mock OA #1',
        description: 'Realistic 45-minute multi-section OA covering Aptitude, CS Core MCQs, and DSA Coding.',
        isMock: true,
        durationMinutes: 45,
        totalMarks: 14,
        isPublished: true,
        createdById: coordinator.id,
        sections: {
          create: [
            {
              title: 'CS Core Fundamentals',
              type: 'CS_CORE',
              orderIndex: 0,
              questions: {
                create: [
                  {
                    topic: 'DBMS',
                    difficulty: 'MEDIUM',
                    type: 'MCQ',
                    title: 'B+ Tree Leaf Pointers',
                    prompt: 'Why are B+ trees preferred over B-trees for database range scans?',
                    marks: 2,
                    negativeMarks: 0.5,
                    options: [
                      { id: 'A', text: 'All data records reside at leaves linked sequentially' },
                      { id: 'B', text: 'B+ trees do not require balancing' },
                      { id: 'C', text: 'Internal nodes store full row payloads' },
                      { id: 'D', text: 'Hashing is used at every internal level' },
                    ],
                    correctOption: 'A',
                    orderIndex: 0,
                  },
                  {
                    topic: 'Computer Networks',
                    difficulty: 'EASY',
                    type: 'MCQ',
                    title: 'TCP Three-Way Handshake',
                    prompt: 'What is the exact flag sequence in a standard TCP connection establishment?',
                    marks: 2,
                    negativeMarks: 0,
                    options: [
                      { id: 'A', text: 'SYN -> SYN-ACK -> ACK' },
                      { id: 'B', text: 'ACK -> SYN -> FIN' },
                      { id: 'C', text: 'SYN -> ACK -> RST' },
                      { id: 'D', text: 'FIN -> ACK -> SYN' },
                    ],
                    correctOption: 'A',
                    orderIndex: 1,
                  },
                ],
              },
            },
            {
              title: 'DSA Coding Round',
              type: 'CODING',
              orderIndex: 1,
              questions: {
                create: [
                  {
                    topic: 'Arrays & Prefix Sums',
                    difficulty: 'EASY',
                    type: 'CODING',
                    title: 'Maximum Element in Array',
                    prompt:
                      'Input: Line 1 contains integer N. Line 2 contains N space-separated integers. Print the maximum value.',
                    marks: 10,
                    negativeMarks: 0,
                    starterCode: {
                      javascript:
                        'function solve(input) {\n  const nums = input.trim().split(/\\s+/).slice(1).map(Number);\n  return Math.max(...nums);\n}\n',
                      python:
                        'import sys\nnums = list(map(int, sys.stdin.read().split()))[1:]\nprint(max(nums))\n',
                    },
                    testCases: [
                      { input: '4\n3 9 2 5', expectedOutput: '9', isHidden: false },
                      { input: '3\n-10 -3 -7', expectedOutput: '-3', isHidden: true },
                    ],
                    timeLimitMs: 2000,
                    orderIndex: 0,
                  },
                ],
              },
            },
          ],
        },
      },
    });
  }

  console.log('Seed completed successfully.');
  console.log('Demo logins (password: Password123!):');
  console.log('  Coordinator: tpo@campus.edu');
  console.log('  Recruiter:   recruiter@acme.io');
  console.log('  Student 1:   tarun@campus.edu');
  console.log('  Student 2:   riya@campus.edu');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
