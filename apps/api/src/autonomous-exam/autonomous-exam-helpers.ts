import { HttpException, HttpStatus } from '@nestjs/common';

// =========================================================================
// 1. EXACT DECIMAL & MONEY ARITHMETIC (NO FLOATING POINT FOR INR / SGPA)
// =========================================================================

export function toPaise(val: string | number | bigint | null | undefined): bigint {
  if (val === null || val === undefined || val === '') return 0n;
  if (typeof val === 'bigint') return val;
  const s = String(val).trim();
  if (!/^-?\d+(\.\d+)?$/.test(s)) {
    throw new HttpException(
      { title: 'Invalid Amount', code: 'INVALID_DECIMAL', message: `Invalid numeric amount '${val}'` },
      HttpStatus.BAD_REQUEST
    );
  }
  const neg = s.startsWith('-');
  const clean = neg ? s.slice(1) : s;
  const [intPart = '0', fracRaw = ''] = clean.split('.');
  const frac3 = (fracRaw + '000').slice(0, 3);
  const frac2 = BigInt(frac3.slice(0, 2));
  const roundUp = Number(frac3[2]) >= 5 ? 1n : 0n;
  const abs = BigInt(intPart) * 100n + frac2 + roundUp;
  return neg ? -abs : abs;
}

export function paiseToRupees(paise: bigint): string {
  const neg = paise < 0n;
  const abs = neg ? -paise : paise;
  const whole = abs / 100n;
  const rem = abs % 100n;
  return `${neg ? '-' : ''}${whole.toString()}.${rem.toString().padStart(2, '0')}`;
}

/**
 * Exact SGPA / CGPA calculation using scaled BigInt (scale 10000 -> rounded to 2 decimals)
 * credits: NUMERIC(4,1) e.g. "4.0", gradePoints: NUMERIC(4,2) e.g. "9.00"
 */
export function computeWeightedGpa(
  items: Array<{ credits: string | number; gradePoints: string | number }>
): { gpa: string; totalCredits: string } {
  let weightedSum = 0n; // scaled by 100 (credits*10) * 100 (gp*100) = 1000
  let creditTenthsSum = 0n; // scaled by 10

  for (const item of items) {
    const cPaise = toPaise(item.credits); // credits * 100
    if (cPaise <= 0n) continue;
    const gpPaise = toPaise(item.gradePoints); // gp * 100
    weightedSum += cPaise * gpPaise; // scaled by 10000
    creditTenthsSum += cPaise; // scaled by 100
  }

  if (creditTenthsSum <= 0n) {
    return { gpa: '0.00', totalCredits: '0.0' };
  }

  // gpaPaise = round(weightedSum / creditTenthsSum) where weightedSum/creditTenthsSum is already scaled by 100
  const twiceQuot = (weightedSum * 2n) / creditTenthsSum;
  const gpaPaise = (twiceQuot + 1n) / 2n;
  const totalCreditsTenths = (creditTenthsSum + 5n) / 10n;
  const cWhole = totalCreditsTenths / 10n;
  const cFrac = totalCreditsTenths % 10n;

  return {
    gpa: paiseToRupees(gpaPaise),
    totalCredits: `${cWhole.toString()}.${cFrac.toString()}`,
  };
}

// =========================================================================
// 2. RELATIVE GRADING STATISTICAL FORMULAS (Mean±SD, M-based, Median±MAD, Box-Cox)
// =========================================================================

export interface CourseStatSummary {
  count: number;
  mean: number;
  std_dev: number;
  median: number;
  mad: number;
  min: number;
  max: number;
}

export function computeCourseStatistics(scores: number[]): CourseStatSummary {
  if (scores.length === 0) {
    return { count: 0, mean: 0, std_dev: 0, median: 0, mad: 0, min: 0, max: 0 };
  }
  const sorted = [...scores].sort((a, b) => a - b);
  const n = sorted.length;
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const variance = sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / n;
  const std_dev = Math.sqrt(variance);
  const mid = Math.floor(n / 2);
  const median = n % 2 === 0 ? (sorted[mid - 1]! + sorted[mid]!) / 2 : sorted[mid]!;
  const absDevs = sorted.map((v) => Math.abs(v - median)).sort((a, b) => a - b);
  const mad = n % 2 === 0 ? (absDevs[mid - 1]! + absDevs[mid]!) / 2 : absDevs[mid]!;

  return {
    count: n,
    mean: Number(mean.toFixed(4)),
    std_dev: Number(std_dev.toFixed(4)),
    median: Number(median.toFixed(4)),
    mad: Number(mad.toFixed(4)),
    min: sorted[0]!,
    max: sorted[n - 1]!,
  };
}

function boxCoxTransform(y: number, lambda = 0.5): number {
  const safeY = Math.max(y, 0.0001);
  if (Math.abs(lambda) < 1e-6) return Math.log(safeY);
  return (Math.pow(safeY, lambda) - 1) / lambda;
}

export function evaluateRelativeGrade(
  score: number,
  allScores: number[],
  methodConfig?: Record<string, any> | null,
  customBands?: Array<{ grade: string; min_value: number; max_value: number; grade_point: number; is_pass: boolean }>
): { grade: string; gradePoint: string; isPass: boolean; stats: CourseStatSummary } {
  const stats = computeCourseStatistics(allScores);
  const formula = String(methodConfig?.formula || 'mean_sd');
  const minPassMarks = Number(methodConfig?.min_pass_marks ?? 40);

  if (score < minPassMarks) {
    return { grade: 'F', gradePoint: '0.00', isPass: false, stats };
  }

  let z = 0;
  if (formula === 'median_mad') {
    const denom = stats.mad > 0 ? 1.4826 * stats.mad : stats.std_dev || 1;
    z = (score - stats.median) / denom;
  } else if (formula === 'm_based') {
    const mFactor = Math.max(stats.mean, stats.median, 1);
    const spread = stats.std_dev > 0 ? stats.std_dev : mFactor * 0.1;
    z = (score - mFactor) / spread;
  } else if (formula === 'box_cox') {
    const lambda = Number(methodConfig?.lambda ?? 0.5);
    const transformedAll = allScores.map((s) => boxCoxTransform(s, lambda));
    const tStats = computeCourseStatistics(transformedAll);
    const tScore = boxCoxTransform(score, lambda);
    z = tStats.std_dev > 0 ? (tScore - tStats.mean) / tStats.std_dev : 0;
  } else {
    // Default Mean ± SD (Cutoff) Method
    z = stats.std_dev > 0 ? (score - stats.mean) / stats.std_dev : 0;
  }

  if (customBands && customBands.length > 0) {
    // If bands specify z-score cutoffs (-3..+3) or percentage cutoffs
    const sortedBands = [...customBands].sort((a, b) => Number(b.min_value) - Number(a.min_value));
    const isZBand = sortedBands.some((b) => Number(b.min_value) < 10 && Number(b.max_value) <= 10);
    const probe = isZBand ? z : score;
    for (const b of sortedBands) {
      if (probe >= Number(b.min_value) && probe <= Number(b.max_value)) {
        return {
          grade: b.grade,
          gradePoint: Number(b.grade_point).toFixed(2),
          isPass: b.is_pass !== false,
          stats,
        };
      }
    }
  }

  if (z >= 1.5) return { grade: 'O', gradePoint: '10.00', isPass: true, stats };
  if (z >= 1.0) return { grade: 'A+', gradePoint: '9.00', isPass: true, stats };
  if (z >= 0.5) return { grade: 'A', gradePoint: '8.00', isPass: true, stats };
  if (z >= 0.0) return { grade: 'B+', gradePoint: '7.00', isPass: true, stats };
  if (z >= -0.5) return { grade: 'B', gradePoint: '6.00', isPass: true, stats };
  if (z >= -1.0) return { grade: 'C', gradePoint: '5.00', isPass: true, stats };
  return { grade: 'P', gradePoint: '4.00', isPass: true, stats };
}

// =========================================================================
// 3. DATES (DD/MM/YYYY in Asia/Kolkata), CSV, TEMPLATE PDF & AUDIT HELPERS
// =========================================================================

export function formatDdMmYyyy(val: Date | string | null | undefined, tz = 'Asia/Kolkata'): string | null {
  if (!val) return null;
  const d = val instanceof Date ? val : new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(d);
  const dd = parts.find((p) => p.type === 'day')?.value || '01';
  const mm = parts.find((p) => p.type === 'month')?.value || '01';
  const yyyy = parts.find((p) => p.type === 'year')?.value || '2026';
  return `${dd}/${mm}/${yyyy}`;
}

export function normalizeDobToIso(dob?: string | null): string | null {
  if (!dob) return null;
  const s = dob.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return s;
}

export function parseCsvRows(csvText: string): Array<Record<string, string>> {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const splitLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]!;
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  };
  const headers = splitLine(lines[0]!).map((h) => h.toLowerCase().trim());
  const rows: Array<Record<string, string>> = [];
  for (let idx = 1; idx < lines.length; idx++) {
    const vals = splitLine(lines[idx]!);
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] ?? '';
    });
    rows.push(obj);
  }
  return rows;
}

export function toCsv(headers: string[], rows: Array<Record<string, any>>): string {
  const esc = (v: any) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const out = [headers.join(',')];
  for (const r of rows) {
    out.push(headers.map((h) => esc(r[h])).join(','));
  }
  return out.join('\n');
}

export function interpolateHtml(template: string | null | undefined, vars: Record<string, string>): string {
  if (!template) return '';
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => vars[key] ?? '');
}

export function buildPdf14Buffer(renderedHtml: string, orientation = 'portrait'): Buffer {
  const plainText = (renderedHtml || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<\/(tr|p|div|h1|h2|h3|h4|li|header|footer)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[ \t]+/g, ' ')
    .replace(/[()\\]/g, '')
    .trim();

  const rawLines = (plainText || 'Campus ERP Exam Office Document')
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const lineWidth = orientation === 'landscape' ? 110 : 82;
  const wrapped: string[] = [];
  for (const rl of rawLines) {
    for (let pos = 0; pos < rl.length; pos += lineWidth) {
      wrapped.push(rl.slice(pos, pos + lineWidth));
    }
  }
  const linesPerPage = 48;
  const totalPages = Math.max(1, Math.ceil(wrapped.length / linesPerPage));
  const pageLines = wrapped.slice(0, linesPerPage);
  pageLines.push(`Page 1 of ${totalPages}`);

  const ops = ['BT /F1 9 Tf 12 TL 36 780 Td'];
  pageLines.forEach((line, idx) => {
    ops.push(idx === 0 ? `(${line}) Tj` : `T* (${line}) Tj`);
  });
  ops.push('ET');
  const stream = ops.join('\n');
  const pdf = [
    '%PDF-1.4',
    '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
    '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
    `3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 ${
      orientation === 'landscape' ? '842 595' : '595 842'
    }] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj`,
    `4 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`,
    '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
    'xref',
    '0 6',
    '0000000000 65535 f ',
    'trailer << /Root 1 0 R /Size 6 >>',
    'startxref',
    '0',
    '%%EOF',
  ].join('\n');
  return Buffer.from(pdf, 'utf8');
}

export async function nextSeriesNumberInTx(
  query: (sql: string, params?: any[]) => Promise<any>,
  purpose: string,
  defaultPrefix: string
): Promise<string> {
  const res = await query(
    `SELECT id, prefix, suffix, next_number, pad_to
     FROM number_series
     WHERE purpose = $1 AND is_active = true
     ORDER BY id ASC
     LIMIT 1
     FOR UPDATE`,
    [purpose]
  );
  if (res.rows.length === 0) {
    const ins = await query(
      `INSERT INTO number_series (purpose, name, prefix, suffix, next_number, pad_to, is_active)
       VALUES ($1, $2, $3, '', 2, 5, true)
       RETURNING prefix, suffix, pad_to`,
      [purpose, `Autonomous ${purpose} Series`, defaultPrefix]
    );
    const row = ins.rows[0];
    return `${row.prefix || ''}${'1'.padStart(Number(row.pad_to || 5), '0')}${row.suffix || ''}`;
  }
  const s = res.rows[0];
  const cur = Number(s.next_number);
  await query(`UPDATE number_series SET next_number = $1 WHERE id = $2`, [cur + 1, s.id]);
  return `${s.prefix || ''}${String(cur).padStart(Number(s.pad_to || 5), '0')}${s.suffix || ''}`;
}

export async function writeAuditInTx(
  query: (sql: string, params?: any[]) => Promise<any>,
  userId: string | number | null | undefined,
  entity: string,
  entityId: string | number | null | undefined,
  action: string,
  diff?: Record<string, any> | null
): Promise<void> {
  await query(
    `INSERT INTO audit_log (user_id, entity, entity_id, action, diff)
     VALUES ($1, $2, $3, $4, $5::jsonb)`,
    [
      userId && !Number.isNaN(Number(userId)) ? Number(userId) : null,
      entity,
      entityId && !Number.isNaN(Number(entityId)) ? Number(entityId) : null,
      action,
      diff ? JSON.stringify(diff) : null,
    ]
  );
}
