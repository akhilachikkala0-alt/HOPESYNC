import { spawn } from 'node:child_process';
import path from 'node:path';
import type { FinancialSummary } from '../types/app.ts';

const PYTHON_BIN = process.env.PYTHON_BIN || 'python3';
const ENGINE_SCRIPT_PATH = path.resolve(process.cwd(), 'python/financial_engine.py');
const TIMEOUT_MS = 8000;

export interface RawFinancialRecordInput {
  id?: number;
  recordType: string;
  category: string;
  amount: string | number;
  description: string;
  recordDate: string;
}

export interface ValidatedTransactionEntry {
  recordType: 'income' | 'expense' | 'savings';
  category: string;
  amount: string; // Exact 2-dp Decimal string e.g. "1250.75"
  amountNumber: number;
  recordDate: string; // YYYY-MM-DD
  description: string;
}

export class FinancialValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FinancialValidationError';
  }
}

async function invokePythonEngine<T>(payload: Record<string, unknown>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const child = spawn(PYTHON_BIN, [ENGINE_SCRIPT_PATH], {
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill('SIGKILL');
        reject(new Error('Financial calculation engine timed out.'));
      }
    }, TIMEOUT_MS);

    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });

    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`Unable to start Python financial engine: ${err.message}`));
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      let parsed: any = null;
      try {
        parsed = stdout.trim() ? JSON.parse(stdout) : null;
      } catch {
        reject(
          new Error(
            `Python financial engine returned invalid JSON (exit ${code}): ${stderr || stdout.slice(0, 200)}`,
          ),
        );
        return;
      }

      if (code === 0 && parsed) {
        resolve(parsed as T);
        return;
      }

      if (parsed?.errorType === 'validation' && parsed?.error) {
        reject(new FinancialValidationError(String(parsed.error)));
        return;
      }

      reject(
        new Error(
          parsed?.error || stderr.trim() || `Python financial engine failed with exit code ${code}.`,
        ),
      );
    });

    child.stdin.write(JSON.stringify(payload));
    child.stdin.end();
  });
}

export async function runPythonFinancialSummary(
  records: RawFinancialRecordInput[],
  options?: {
    expectedWorkingDays?: number;
    targetMonth?: string | null;
    rejectDuplicates?: boolean;
  },
): Promise<FinancialSummary> {
  return invokePythonEngine<FinancialSummary>({
    mode: 'summary',
    records: records.map((r) => ({
      id: r.id,
      recordType: r.recordType,
      category: r.category,
      amount: r.amount,
      description: r.description,
      recordDate: r.recordDate,
    })),
    expectedWorkingDays: options?.expectedWorkingDays ?? 26,
    targetMonth: options?.targetMonth ?? null,
    rejectDuplicates: options?.rejectDuplicates ?? false,
    allowZeroAmount: true,
  });
}

export async function validateTransactionWithPython(
  entry: RawFinancialRecordInput,
  existingRecords: RawFinancialRecordInput[] = [],
  options?: { excludeId?: number; allowZeroAmount?: boolean },
): Promise<ValidatedTransactionEntry> {
  const result = await invokePythonEngine<{ valid: boolean; record: ValidatedTransactionEntry }>({
    mode: 'validate_entry',
    entry,
    existingRecords,
    excludeId: options?.excludeId ?? null,
    allowZeroAmount: options?.allowZeroAmount ?? false,
  });
  return result.record;
}
