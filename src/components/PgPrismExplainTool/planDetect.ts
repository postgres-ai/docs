export type PlanDetection =
  | { kind: 'empty'; cleaned: '' }
  | { kind: 'analyze_json'; cleaned: string }
  | { kind: 'estimate_json'; cleaned: string }
  | { kind: 'analyze_text'; cleaned: string }
  | { kind: 'estimate_text'; cleaned: string }
  | { kind: 'invalid_json'; error: string; cleaned: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function hasPlanObject(parsed: unknown): boolean {
  const rootDoc = Array.isArray(parsed) ? parsed[0] : parsed;
  return isRecord(rootDoc) && isRecord(rootDoc.Plan);
}

/**
 * Strips UTF-8 BOM and default aligned `psql` framing around EXPLAIN output:
 * leading `QUERY PLAN` header + dashes divider (`-----` or `----+----`),
 * trailing `(N rows)` / `(1 row)` footer, and trailing `+` line continuation
 * markers (including zero-space `,+` on the widest psql line).
 */
export function stripPsqlWrapper(raw: string): string {
  if (!raw) return '';
  const withoutBom = raw.replace(/^\s*\uFEFF/, '');
  const lines = withoutBom.replace(/\r\n?/g, '\n').split('\n');

  let hasPsqlFraming = false;
  let start = 0;
  while (start < lines.length && lines[start].trim() === '') {
    start++;
  }
  if (start < lines.length && lines[start].trim() === 'QUERY PLAN') {
    hasPsqlFraming = true;
    start++;
    if (start < lines.length && /^(?=.*-)[-+]+$/.test(lines[start].trim())) {
      start++;
    }
  } else if (start < lines.length && /^(?=.*-)[-+]{3,}$/.test(lines[start].trim())) {
    hasPsqlFraming = true;
    start++;
  }

  let end = lines.length;
  while (end > start && lines[end - 1].trim() === '') {
    end--;
  }
  if (end > start && /^\(\d+\s+rows?\)$/i.test(lines[end - 1].trim())) {
    hasPsqlFraming = true;
    end--;
    while (end > start && lines[end - 1].trim() === '') {
      end--;
    }
  }

  let bodyLines = lines.slice(start, end);
  const firstTrimmed = bodyLines[0]?.trim() ?? '';
  const plusLines = bodyLines.filter((line) => /\+\s*$/.test(line)).length;
  const looksLikeJsonPsql =
    (firstTrimmed.startsWith('[') || firstTrimmed.startsWith('{')) &&
    (plusLines >= 2 || bodyLines.some((line) => /\s+\+\s*$/.test(line)));

  if (hasPsqlFraming || looksLikeJsonPsql) {
    bodyLines = bodyLines.map((line) => line.replace(/\s*\+\s*$/, ''));
  }

  return bodyLines.join('\n').trim();
}

function hasActualFields(node: unknown): boolean {
  if (Array.isArray(node)) {
    return node.some(hasActualFields);
  }
  if (!isRecord(node)) {
    return false;
  }
  if (
    'Actual Total Time' in node ||
    'Actual Rows' in node ||
    'Actual Loops' in node ||
    'Actual Startup Time' in node
  ) {
    return true;
  }
  if ('Plan' in node && hasActualFields(node.Plan)) {
    return true;
  }
  if (Array.isArray(node.Plans) && node.Plans.some(hasActualFields)) {
    return true;
  }
  return false;
}

function extractJsonErrorLine(err: unknown, raw: string): number | null {
  const message = err instanceof Error ? err.message : String(err);
  const lineMatch = message.match(/\bline\s+(\d+)/i);
  if (lineMatch) {
    const line = Number(lineMatch[1]);
    if (Number.isFinite(line) && line >= 1) return line;
  }
  const posMatch = message.match(/\bposition\s+(\d+)/i);
  if (posMatch) {
    const pos = Number(posMatch[1]);
    if (Number.isFinite(pos) && pos >= 0) {
      return raw.slice(0, pos).split('\n').length;
    }
  }
  return null;
}

export function detectPlan(raw: string): PlanDetection {
  const cleaned = stripPsqlWrapper(raw);
  if (!cleaned) {
    return { kind: 'empty', cleaned: '' };
  }

  if (cleaned.startsWith('[') || cleaned.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(cleaned);
      if (!hasPlanObject(parsed)) {
        return {
          kind: 'invalid_json',
          error: 'JSON is not a PostgreSQL EXPLAIN plan (missing "Plan" key)',
          cleaned,
        };
      }
      if (hasActualFields(parsed)) {
        return { kind: 'analyze_json', cleaned };
      }
      return { kind: 'estimate_json', cleaned };
    } catch (err) {
      const line = extractJsonErrorLine(err, cleaned);
      return {
        kind: 'invalid_json',
        error: line ? `Invalid JSON: line ${line}` : 'Invalid JSON',
        cleaned,
      };
    }
  }

  if (/\bactual\s+(?:time|rows)=/i.test(cleaned)) {
    return { kind: 'analyze_text', cleaned };
  }

  return { kind: 'estimate_text', cleaned };
}

export function formatDetectionLabel(detection: PlanDetection): string {
  switch (detection.kind) {
    case 'analyze_json':
      return 'ANALYZE JSON';
    case 'estimate_json':
      return 'ESTIMATE JSON';
    case 'analyze_text':
      return 'ANALYZE TEXT';
    case 'estimate_text':
      return 'ESTIMATE TEXT';
    case 'invalid_json':
      return detection.error;
    case 'empty':
    default:
      return 'Empty';
  }
}
