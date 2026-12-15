import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { evaluateCode } from '../src/modules/attempts/evaluator.js';
import { createInMemoryPrisma } from './helpers/inMemoryPrisma.js';

describe('CampusBench End-to-End Platform Workflows (Milestones 2–5)', () => {
  let app: ReturnType<typeof createApp>;
  let coordToken: string;
  let recruiterToken: string;
  let eligibleStudentToken: string;
  let ineligibleStudentToken: string;

  beforeEach(async () => {
    const db = createInMemoryPrisma();
    app = createApp({ db });

    const coord = await request(app).post('/api/auth/register').send({
      name: 'Dr. Rao',
      email: 'tpo@campus.edu',
      password: 'Password123!',
      role: 'COORDINATOR',
    });
    coordToken = coord.body.accessToken;

    const recruiter = await request(app).post('/api/auth/register').send({
      name: 'Acme Recruiter',
      email: 'recruiter@acme.io',
      password: 'Password123!',
      role: 'RECRUITER',
    });
    recruiterToken = recruiter.body.accessToken;

    const st1 = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Tarun Kumar',
        email: 'tarun@campus.edu',
        password: 'Password123!',
        role: 'STUDENT',
        studentProfile: {
          rollNumber: '22CSE042',
          branch: 'CSE',
          cgpa: 8.8,
          activeBacklogs: 0,
          graduationYear: 2027,
          skills: ['TypeScript', 'DSA'],
        },
      });
    eligibleStudentToken = st1.body.accessToken;

    const st2 = await request(app)
      .post('/api/auth/register')
      .send({
        name: 'Riya Sharma',
        email: 'riya@campus.edu',
        password: 'Password123!',
        role: 'STUDENT',
        studentProfile: {
          rollNumber: '22MECH011',
          branch: 'MECH',
          cgpa: 6.4,
          activeBacklogs: 2,
          graduationYear: 2027,
          skills: ['CAD'],
        },
      });
    ineligibleStudentToken = st2.body.accessToken;
  });

  it('enforces placement drive eligibility, registration, and shortlisting', async () => {
    const createDrive = await request(app)
      .post('/api/drives')
      .set('Authorization', `Bearer ${recruiterToken}`)
      .send({
        companyName: 'Acme Systems',
        roleTitle: 'SDE-1',
        description: 'Backend & Distributed Systems role for 2027 graduates.',
        packageLpa: 18.5,
        minCgpa: 7.5,
        allowedBranches: ['cse', 'it'],
        maxBacklogs: 0,
        graduationYear: 2027,
        registrationDeadline: new Date(Date.now() + 86_400_000).toISOString(),
        status: 'OPEN',
      });

    expect(createDrive.status).toBe(201);
    expect(createDrive.body.drive.allowedBranches).toEqual(['CSE', 'IT']);
    const driveId = createDrive.body.drive.id as string;

    // Ineligible student should see eligibility=false and fail registration with 403
    const listIneligible = await request(app)
      .get('/api/drives')
      .set('Authorization', `Bearer ${ineligibleStudentToken}`);
    expect(listIneligible.status).toBe(200);
    expect(listIneligible.body.drives[0].eligibility.eligible).toBe(false);
    expect(listIneligible.body.drives[0].eligibility.reasons.length).toBeGreaterThanOrEqual(3);

    const failReg = await request(app)
      .post(`/api/drives/${driveId}/register`)
      .set('Authorization', `Bearer ${ineligibleStudentToken}`);
    expect(failReg.status).toBe(403);
    expect(failReg.body.error.code).toBe('NOT_ELIGIBLE');

    // Eligible student registers cleanly
    const okReg = await request(app)
      .post(`/api/drives/${driveId}/register`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`);
    expect(okReg.status).toBe(201);
    const regId = okReg.body.registration.id as string;

    // Duplicate registration blocked
    const dupReg = await request(app)
      .post(`/api/drives/${driveId}/register`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`);
    expect(dupReg.status).toBe(409);

    // Coordinator shortlists student
    const shortlist = await request(app)
      .patch(`/api/drives/${driveId}/registrations/${regId}`)
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ status: 'SHORTLISTED' });
    expect(shortlist.status).toBe(200);
    expect(shortlist.body.registration.status).toBe('SHORTLISTED');
  });

  it('builds multi-section assessments from question bank and sanitizes answers for students', async () => {
    // Add MCQ and Coding questions to Question Bank
    const bankMcq = await request(app)
      .post('/api/questions')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({
        topic: 'DBMS',
        difficulty: 'MEDIUM',
        type: 'MCQ',
        title: 'Dirty Read Anomaly',
        prompt: 'Which isolation anomaly reads uncommitted writes?',
        marks: 4,
        negativeMarks: 1,
        options: [
          { id: 'A', text: 'Dirty Read' },
          { id: 'B', text: 'Lost Update' },
        ],
        correctOption: 'A',
      });
    expect(bankMcq.status).toBe(201);

    const bankCoding = await request(app)
      .post('/api/questions')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({
        topic: 'Arrays',
        difficulty: 'EASY',
        type: 'CODING',
        title: 'Array Sum',
        prompt: 'Return sum of integers on line 2.',
        marks: 10,
        testCases: [
          { input: '3\n1 2 3', expectedOutput: '6', isHidden: false },
          { input: '2\n10 20', expectedOutput: '30', isHidden: true },
        ],
      });
    expect(bankCoding.status).toBe(201);

    const assessment = await request(app)
      .post('/api/assessments')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({
        title: 'Mock Product OA',
        description: 'CS Core + Coding timed mock assessment.',
        isMock: true,
        durationMinutes: 30,
      });
    expect(assessment.status).toBe(201);
    const assessmentId = assessment.body.assessment.id as string;

    // Cannot publish empty assessment
    const emptyPub = await request(app)
      .patch(`/api/assessments/${assessmentId}`)
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ isPublished: true });
    expect(emptyPub.status).toBe(400);
    expect(emptyPub.body.error.code).toBe('EMPTY_ASSESSMENT');

    // Add sections & attach bank questions
    const sec1 = await request(app)
      .post(`/api/assessments/${assessmentId}/sections`)
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ title: 'CS Core', type: 'CS_CORE', orderIndex: 0 });
    const sec2 = await request(app)
      .post(`/api/assessments/${assessmentId}/sections`)
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ title: 'Coding', type: 'CODING', orderIndex: 1 });

    await request(app)
      .post(`/api/assessments/${assessmentId}/sections/${sec1.body.section.id}/questions`)
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ questionId: bankMcq.body.question.id });

    await request(app)
      .post(`/api/assessments/${assessmentId}/sections/${sec2.body.section.id}/questions`)
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ questionId: bankCoding.body.question.id });

    const pub = await request(app)
      .patch(`/api/assessments/${assessmentId}`)
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ isPublished: true });
    expect(pub.status).toBe(200);
    expect(pub.body.assessment.totalMarks).toBe(14);

    // Student fetches assessment: correctOption & hidden test cases must be stripped
    const studentView = await request(app)
      .get(`/api/assessments/${assessmentId}`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`);
    expect(studentView.status).toBe(200);
    const mcqQ = studentView.body.assessment.sections[0].questions[0];
    const codeQ = studentView.body.assessment.sections[1].questions[0];
    expect(mcqQ.correctOption).toBeUndefined();
    expect(codeQ.testCases).toHaveLength(1);
    expect(codeQ.hiddenTestCaseCount).toBe(1);
  });

  it('runs timed OA, evaluates JS code with hidden cases, records proctoring, and computes analytics', async () => {
    const created = await request(app)
      .post('/api/assessments')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({
        title: 'Fullstack OA #1',
        description: 'Timed OA with MCQ and Coding evaluator.',
        isMock: false,
        durationMinutes: 60,
        sections: [
          {
            title: 'Core CS',
            type: 'CS_CORE',
            orderIndex: 0,
            questions: [
              {
                topic: 'OS',
                difficulty: 'EASY',
                type: 'MCQ',
                title: 'Paging',
                prompt: 'Which structure maps virtual pages to physical frames?',
                marks: 4,
                negativeMarks: 1,
                options: [
                  { id: 'A', text: 'Page Table' },
                  { id: 'B', text: 'Semaphore' },
                ],
                correctOption: 'A',
              },
              {
                topic: 'Networks',
                difficulty: 'MEDIUM',
                type: 'MCQ',
                title: 'HTTPS Port',
                prompt: 'Default TCP port for HTTPS?',
                marks: 4,
                negativeMarks: 1,
                options: [
                  { id: 'A', text: '80' },
                  { id: 'B', text: '443' },
                ],
                correctOption: 'B',
              },
            ],
          },
          {
            title: 'Coding',
            type: 'CODING',
            orderIndex: 1,
            questions: [
              {
                topic: 'Arrays',
                difficulty: 'EASY',
                type: 'CODING',
                title: 'Double Sum',
                prompt: 'Print sum of integers on line 2.',
                marks: 10,
                testCases: [
                  { input: '3\n1 2 3', expectedOutput: '6', isHidden: false },
                  { input: '3\n10 20 30', expectedOutput: '60', isHidden: true },
                ],
              },
            ],
          },
        ],
      });

    const assessmentId = created.body.assessment.id as string;
    await request(app)
      .patch(`/api/assessments/${assessmentId}`)
      .set('Authorization', `Bearer ${coordToken}`)
      .send({ isPublished: true });

    // Start OA
    const start = await request(app)
      .post(`/api/attempts/assessments/${assessmentId}/start`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`);
    expect(start.status).toBe(201);
    const attemptId = start.body.attempt.id as string;
    const osQuestionId = start.body.assessment.sections[0].questions[0].id as string;
    const netQuestionId = start.body.assessment.sections[0].questions[1].id as string;
    const codingQuestionId = start.body.assessment.sections[1].questions[0].id as string;

    // Resuming returns the exact same attemptId
    const resume = await request(app)
      .post(`/api/attempts/assessments/${assessmentId}/start`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`);
    expect(resume.body.attempt.id).toBe(attemptId);

    // Save 1 right MCQ (+4) and 1 wrong MCQ (-1)
    await request(app)
      .put(`/api/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`)
      .send({ questionId: osQuestionId, selectedOption: 'A' });

    await request(app)
      .put(`/api/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`)
      .send({ questionId: netQuestionId, selectedOption: 'A' });

    // Run sample case only
    const sampleRun = await request(app)
      .post(`/api/attempts/${attemptId}/run`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`)
      .send({
        questionId: codingQuestionId,
        language: 'javascript',
        code: 'function solve(input) { return input.trim().split(/\\s+/).slice(1).reduce((a,b) => a + Number(b), 0); }',
      });
    expect(sampleRun.status).toBe(200);
    expect(sampleRun.body.evaluation.totalCases).toBe(1);
    expect(sampleRun.body.evaluation.passedCases).toBe(1);

    // Submit code against all (public + hidden) test cases
    const codeSave = await request(app)
      .put(`/api/attempts/${attemptId}/answers`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`)
      .send({
        questionId: codingQuestionId,
        language: 'javascript',
        submittedCode:
          'function solve(input) { return input.trim().split(/\\s+/).slice(1).reduce((a,b) => a + Number(b), 0); }',
        runEvaluation: true,
      });
    expect(codeSave.status).toBe(200);
    expect(codeSave.body.submission.passedCases).toBe(2);
    expect(codeSave.body.submission.totalCases).toBe(2);
    expect(codeSave.body.submission.score).toBe(10);

    // Record 3 tab switches -> flags attempt in coordinator telemetry
    for (let i = 0; i < 3; i += 1) {
      await request(app)
        .post(`/api/proctoring/attempts/${attemptId}/events`)
        .set('Authorization', `Bearer ${eligibleStudentToken}`)
        .send({ eventType: 'TAB_SWITCH' });
    }

    const telemetry = await request(app)
      .get('/api/proctoring/live')
      .set('Authorization', `Bearer ${coordToken}`);
    expect(telemetry.status).toBe(200);
    expect(telemetry.body.flaggedAttempts).toHaveLength(1);
    expect(telemetry.body.flaggedAttempts[0].tabSwitchCount).toBe(3);

    // Submit attempt atomically: +4 (OS) - 1 (Networks) + 10 (Coding) = 13 / 18
    const submit = await request(app)
      .post(`/api/attempts/${attemptId}/submit`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`);
    expect(submit.status).toBe(200);
    expect(submit.body.attempt.status).toBe('SUBMITTED');
    expect(submit.body.attempt.totalScore).toBe(13);
    expect(submit.body.attempt.maxScore).toBe(18);
    expect(submit.body.topicBreakdown).toHaveLength(3);

    // Non-mock retake is blocked
    const retake = await request(app)
      .post(`/api/attempts/assessments/${assessmentId}/start`)
      .set('Authorization', `Bearer ${eligibleStudentToken}`);
    expect(retake.status).toBe(409);

    // Student & Coordinator analytics
    const studentAnalytics = await request(app)
      .get('/api/analytics/student')
      .set('Authorization', `Bearer ${eligibleStudentToken}`);
    expect(studentAnalytics.status).toBe(200);
    expect(studentAnalytics.body.summary.totalAttempts).toBe(1);
    expect(studentAnalytics.body.summary.codingAccuracyPct).toBe(100);
    expect(studentAnalytics.body.weakTopics.some((t: any) => t.topic === 'Networks')).toBe(true);

    const cohortAnalytics = await request(app)
      .get(`/api/analytics/assessments/${assessmentId}`)
      .set('Authorization', `Bearer ${coordToken}`);
    expect(cohortAnalytics.status).toBe(200);
    expect(cohortAnalytics.body.leaderboard).toHaveLength(1);
    expect(cohortAnalytics.body.leaderboard[0].score).toBe(13);
    expect(cohortAnalytics.body.branchBreakdown[0].branch).toBe('CSE');
  });

  it('aborts infinite loops cleanly inside the sandboxed JS code evaluator', async () => {
    const evalRes = await evaluateCode(
      'function solve() { while (true) {} }',
      'javascript',
      [{ input: '1', expectedOutput: '1', isHidden: false }],
      { timeLimitMs: 200 }
    );
    expect(evalRes.passedCases).toBe(0);
    expect(evalRes.results[0].passed).toBe(false);
    expect(evalRes.results[0].error).toContain('Time Limit Exceeded');
  });
});
