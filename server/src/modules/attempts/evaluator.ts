import { spawn } from 'node:child_process';
import vm from 'node:vm';
import type { TestCaseSpec } from '../assessments/assessments.service.js';

export type SupportedLanguage = 'javascript' | 'python';

export interface TestCaseExecutionResult {
  index: number;
  isHidden: boolean;
  input?: string;
  expectedOutput?: string;
  actualOutput?: string;
  passed: boolean;
  error?: string;
  runtimeMs: number;
}

export interface CodeEvaluationSummary {
  language: SupportedLanguage;
  passedCases: number;
  totalCases: number;
  allPassed: boolean;
  results: TestCaseExecutionResult[];
}

function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim();
}

async function runJavaScriptCase(
  code: string,
  input: string,
  timeLimitMs: number
): Promise<{ output: string; error?: string; runtimeMs: number }> {
  const started = performance.now();
  const logs: string[] = [];
  const lines = input.replace(/\r\n/g, '\n').split('\n');
  let cursor = 0;

  const sandbox: Record<string, unknown> = {
    INPUT: input,
    readLine: () => (cursor < lines.length ? lines[cursor++] : ''),
    console: {
      log: (...args: unknown[]) => {
        logs.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' '));
      },
      error: (...args: unknown[]) => {
        logs.push(args.map((a) => String(a)).join(' '));
      },
    },
    JSON,
    Math,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Map,
    Set,
    RegExp,
    Date,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
  };

  try {
    const context = vm.createContext(sandbox, {
      codeGeneration: { strings: false, wasm: false },
    });

    const wrapped = `
      "use strict";
      ${code}
      if (typeof solve === 'function') {
        const __res = solve(INPUT);
        if (__res !== undefined) {
          console.log(typeof __res === 'object' ? JSON.stringify(__res) : String(__res));
        }
      }
    `;

    const script = new vm.Script(wrapped);
    script.runInContext(context, { timeout: timeLimitMs });

    return {
      output: logs.join('\n'),
      runtimeMs: Math.round(performance.now() - started),
    };
  } catch (err) {
    const codeProp = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
    const message =
      err instanceof Error
        ? err.message
        : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message?: unknown }).message)
          : String(err);
    const isTimeout =
      codeProp === 'ERR_SCRIPT_EXECUTION_TIMEOUT' ||
      message.toLowerCase().includes('timed out');
    return {
      output: logs.join('\n'),
      error: isTimeout ? `Time Limit Exceeded (${timeLimitMs}ms)` : message || 'Execution failed',
      runtimeMs: Math.round(performance.now() - started),
    };
  }
}

async function runPythonCase(
  code: string,
  input: string,
  timeLimitMs: number
): Promise<{ output: string; error?: string; runtimeMs: number }> {
  const started = performance.now();

  return new Promise((resolve) => {
    const child = spawn('python3', ['-I', '-c', code], {
      env: {},
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      resolve({
        output: stdout,
        error: `Time Limit Exceeded (${timeLimitMs}ms)`,
        runtimeMs: Math.round(performance.now() - started),
      });
    }, timeLimitMs);

    child.stdout.on('data', (chunk: Buffer) => {
      if (stdout.length < 64_000) stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 64_000) stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        output: '',
        error: `Python runtime unavailable: ${err.message}`,
        runtimeMs: Math.round(performance.now() - started),
      });
    });

    child.on('close', (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        output: stdout,
        error: exitCode !== 0 ? stderr.trim() || `Exited with code ${exitCode}` : undefined,
        runtimeMs: Math.round(performance.now() - started),
      });
    });

    child.stdin.write(input);
    child.stdin.end();
  });
}

export async function evaluateCode(
  code: string,
  language: SupportedLanguage,
  testCases: TestCaseSpec[],
  options: { timeLimitMs?: number; includeHiddenDetails?: boolean; onlyPublic?: boolean } = {}
): Promise<CodeEvaluationSummary> {
  const timeLimitMs = options.timeLimitMs ?? 2000;
  const targetCases = options.onlyPublic ? testCases.filter((tc) => !tc.isHidden) : testCases;
  const results: TestCaseExecutionResult[] = [];
  let passedCases = 0;

  for (let idx = 0; idx < targetCases.length; idx += 1) {
    const tc = targetCases[idx];
    const isHidden = Boolean(tc.isHidden);
    const exec =
      language === 'python'
        ? await runPythonCase(code, tc.input, timeLimitMs)
        : await runJavaScriptCase(code, tc.input, timeLimitMs);

    const passed = !exec.error && normalizeOutput(exec.output) === normalizeOutput(tc.expectedOutput);
    if (passed) passedCases += 1;

    const revealDetails = !isHidden || Boolean(options.includeHiddenDetails);

    results.push({
      index: idx,
      isHidden,
      ...(revealDetails
        ? {
            input: tc.input,
            expectedOutput: tc.expectedOutput,
            actualOutput: exec.output,
          }
        : {}),
      passed,
      ...(exec.error ? { error: revealDetails ? exec.error : 'Runtime/Timeout Error' } : {}),
      runtimeMs: exec.runtimeMs,
    });
  }

  return {
    language,
    passedCases,
    totalCases: targetCases.length,
    allPassed: targetCases.length > 0 && passedCases === targetCases.length,
    results,
  };
}
