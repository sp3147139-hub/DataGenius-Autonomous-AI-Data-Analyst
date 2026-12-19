import type { DataRow } from '../types/data';

const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;
const PHONE_REGEX = /(?<!\d)(?:\+?\d{1,3}[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}(?!\d)/g;
const SSN_REGEX = /\b\d{3}-\d{2}-\d{4}\b/g;
const LONG_DIGIT_ID_REGEX = /\b\d{9,16}\b/g;
const SENSITIVE_COL_REGEX = /(email|e-mail|phone|mobile|tel|ssn|aadhaar|aadhar|pan_?no|passport|national_?id|tax_?id|credit_?card|card_?no|customer_?id|user_?id|employee_?id|emp_?id|order_?id)/i;

function maskSingleString(value: string, columnName: string): { masked: string; changed: boolean } {
  let out = value;
  let changed = false;

  if (EMAIL_REGEX.test(out)) {
    EMAIL_REGEX.lastIndex = 0;
    out = out.replace(EMAIL_REGEX, (match) => {
      const [local, domain] = match.split('@');
      const prefix = local ? local[0] : '*';
      return `${prefix}***@${domain}`;
    });
    changed = true;
  }
  EMAIL_REGEX.lastIndex = 0;

  if (SSN_REGEX.test(out)) {
    SSN_REGEX.lastIndex = 0;
    out = out.replace(SSN_REGEX, '***-**-****');
    changed = true;
  }
  SSN_REGEX.lastIndex = 0;

  if (PHONE_REGEX.test(out)) {
    PHONE_REGEX.lastIndex = 0;
    out = out.replace(PHONE_REGEX, (match) => {
      const digits = match.replace(/\D/g, '');
      const last4 = digits.slice(-4);
      return `***-***-${last4}`;
    });
    changed = true;
  }
  PHONE_REGEX.lastIndex = 0;

  if (LONG_DIGIT_ID_REGEX.test(out)) {
    LONG_DIGIT_ID_REGEX.lastIndex = 0;
    out = out.replace(LONG_DIGIT_ID_REGEX, (match) => `****${match.slice(-4)}`);
    changed = true;
  }
  LONG_DIGIT_ID_REGEX.lastIndex = 0;

  if (!changed && SENSITIVE_COL_REGEX.test(columnName) && out.trim().length > 0) {
    const trimmed = out.trim();
    const keepSuffix = trimmed.length > 4 ? trimmed.slice(-2) : '';
    const prefixMatch = trimmed.match(/^([A-Za-z]{2,5}-)/);
    out = prefixMatch ? `${prefixMatch[1]}****${keepSuffix}` : `****${keepSuffix}`;
    changed = true;
  }

  return { masked: out, changed };
}

export function maskSampleRowsForAI<T extends Record<string, unknown>>(
  rows: T[]
): { maskedRows: DataRow[]; maskedCount: number } {
  let maskedCount = 0;
  const maskedRows: DataRow[] = rows.slice(0, 20).map((row) => {
    const out: DataRow = {};
    for (const [col, val] of Object.entries(row)) {
      if (typeof val === 'string') {
        const res = maskSingleString(val, col);
        out[col] = res.masked;
        if (res.changed) maskedCount++;
      } else if (typeof val === 'number' && SENSITIVE_COL_REGEX.test(col)) {
        const s = String(val);
        out[col] = `****${s.slice(-2)}`;
        maskedCount++;
      } else if (
        val === null ||
        typeof val === 'number' ||
        typeof val === 'boolean'
      ) {
        out[col] = val;
      } else {
        out[col] = String(val);
      }
    }
    return out;
  });

  return { maskedRows, maskedCount };
}
