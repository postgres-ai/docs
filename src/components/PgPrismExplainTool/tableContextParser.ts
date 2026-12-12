export interface TableContextItem {
  name: string;
  reltuples?: number | null;
  relpages?: number | null;
  size?: string | null;
  definition?: string | null;
}

export type TableContextEntry = TableContextItem;

export function toValidCount(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num) || num < 0) return null;
  return num;
}

export function formatCompactCount(count: number): string {
  const abs = Math.abs(count);
  if (abs >= 1e9) {
    return `${(count / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
  }
  if (abs >= 1e6) {
    return `${(count / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (abs >= 1e3) {
    if (abs >= 1e5) {
      return `${Math.round(count / 1e3)}K`;
    }
    return `${(count / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return Math.round(count).toLocaleString('en-US');
}

function cleanDisplayName(raw: string): string {
  const trimmed = raw.trim();
  // Preserve quoted mixed-case identifiers like "public"."UserEvents" -> public."UserEvents"
  // while unquoting simple lowercase identifiers like "public.orders" -> public.orders.
  if (!trimmed.includes('"')) return trimmed;
  const parts = trimmed.split('.').map((seg) => {
    const m = seg.trim().match(/^"(.+)"$/);
    if (!m) return seg.trim();
    const inner = m[1];
    return /^[a-z_][a-z0-9_]*$/.test(inner) ? inner : `"${inner}"`;
  });
  return parts.join('.');
}

export function normalizeTableKey(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  // Split schema.table preserving double-quoted segments so case-sensitive
  // identifiers ("Orders" vs orders) do not collide.
  const segments: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      cur += ch;
    } else if (ch === '.' && !inQuotes) {
      segments.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) segments.push(cur.trim());

  const normSegments = segments.map((seg) => {
    const m = seg.match(/^"(.+)"$/);
    if (m) {
      const inner = m[1];
      // Lowercase quoted identifiers fold identically to unquoted ones in Postgres;
      // mixed-case quoted identifiers keep exact case and quote marker.
      return /^[a-z_][a-z0-9_]*$/.test(inner) ? inner : `"${inner}"`;
    }
    return seg.toLowerCase();
  });

  if (normSegments.length === 2 && normSegments[0] === 'public') {
    return normSegments[1];
  }
  return normSegments.join('.');
}

function parseNonNegNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const withoutCommas = trimmed.replace(/,/g, '');
    const parsed = Number(withoutCommas);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  }
  return null;
}

function normalizeEntry(entry: TableContextEntry): TableContextEntry | null {
  const name = cleanDisplayName(entry.name);
  if (!name) return null;
  const reltuples = parseNonNegNumber(entry.reltuples);
  const relpages = parseNonNegNumber(entry.relpages);
  const size = typeof entry.size === 'string' && entry.size.trim() ? entry.size.trim() : null;
  const definition =
    typeof entry.definition === 'string' && entry.definition.trim() ? entry.definition.trim() : null;

  return {
    name,
    ...(reltuples !== null ? { reltuples } : {}),
    ...(relpages !== null ? { relpages } : {}),
    ...(size !== null ? { size } : {}),
    ...(definition !== null ? { definition } : {}),
  };
}

export function mergeTables(
  existing: TableContextEntry[],
  incoming: TableContextEntry[],
): TableContextEntry[] {
  const result: TableContextEntry[] = [];
  const indexByKey = new Map<string, number>();

  for (const item of existing) {
    const normalized = normalizeEntry(item);
    if (!normalized) continue;
    const key = normalizeTableKey(normalized.name);
    if (!indexByKey.has(key)) {
      indexByKey.set(key, result.length);
      result.push(normalized);
    }
  }

  for (const item of incoming) {
    const normalized = normalizeEntry(item);
    if (!normalized) continue;
    const key = normalizeTableKey(normalized.name);
    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      const prev = result[existingIdx];
      result[existingIdx] = {
        name: prev.name,
        ...(normalized.reltuples !== undefined
          ? { reltuples: normalized.reltuples }
          : prev.reltuples !== undefined
            ? { reltuples: prev.reltuples }
            : {}),
        ...(normalized.relpages !== undefined
          ? { relpages: normalized.relpages }
          : prev.relpages !== undefined
            ? { relpages: prev.relpages }
            : {}),
        ...(normalized.size !== undefined
          ? { size: normalized.size }
          : prev.size !== undefined
            ? { size: prev.size }
            : {}),
        ...(normalized.definition !== undefined
          ? { definition: normalized.definition }
          : prev.definition !== undefined
            ? { definition: prev.definition }
            : {}),
      };
    } else {
      indexByKey.set(key, result.length);
      result.push(normalized);
    }
  }

  return result;
}

function parseJsonTables(raw: string): TableContextEntry[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    let items: unknown[] = [];
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (
      parsed &&
      typeof parsed === 'object' &&
      Array.isArray((parsed as { tables?: unknown }).tables)
    ) {
      items = (parsed as { tables: unknown[] }).tables;
    } else {
      return [];
    }

    const out: TableContextEntry[] = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const rawName = obj.name ?? obj.relname ?? obj.table_name ?? obj.table;
      if (typeof rawName !== 'string' || !rawName.trim()) continue;
      const rawSchema = obj.schema ?? obj.schemaname ?? obj.table_schema;
      const fullName =
        typeof rawSchema === 'string' && rawSchema.trim() && !rawName.includes('.')
          ? `${rawSchema.trim()}.${rawName.trim()}`
          : rawName.trim();
      const reltuples = parseNonNegNumber(obj.reltuples ?? obj.rows ?? obj.row_count);
      const relpages = parseNonNegNumber(obj.relpages ?? obj.pages);
      const rawSize = obj.size ?? obj.total_size ?? obj.pg_size_pretty;
      const size = typeof rawSize === 'string' && rawSize.trim() ? rawSize.trim() : null;
      const definition =
        typeof obj.definition === 'string' && obj.definition.trim() ? obj.definition.trim() : null;

      out.push({
        name: cleanDisplayName(fullName),
        ...(reltuples !== null ? { reltuples } : {}),
        ...(relpages !== null ? { relpages } : {}),
        ...(size !== null ? { size } : {}),
        ...(definition !== null ? { definition } : {}),
      });
    }
    return out;
  } catch {
    return [];
  }
}

// Match real psql \d+ relation headers only (anchored to end of line so lines like
// `TABLE "orders" CONSTRAINT ...` under "Referenced by:" are never mistaken for headers).
const DPLUS_HEADER_RE =
  /^\s*(?:Partitioned\s+table|Unlogged\s+table|Foreign\s+table|Materialized\s+view|Table)\s+"([^"]+)"\s*$/i;

const LIST_OF_RELATIONS_RE = /^\s*List\s+of\s+relations\s*$/i;

const TABULAR_HEADER_HINT_RE =
  /\b(?:relname|table_name|tablename|reltuples|relpages|pg_size_pretty)\b/i;

// Terminal / psql noise lines that should terminate a \d+ block rather than pollute it.
const TERMINAL_NOISE_RE =
  /^\s*(?:[a-zA-Z0-9_.-]+=[#>-]\s*.*|Time:\s+\d+(?:\.\d+)?\s+ms.*|SET|RESET|BEGIN|COMMIT|ROLLBACK|SELECT\s+\d+)\s*$/;

function isRelationsListHeaderLine(line: string): boolean {
  if (!line.includes('|')) return false;
  const cols = line.split('|').map((c) => c.trim().toLowerCase());
  return cols.includes('schema') && cols.includes('name') && cols.includes('size');
}

function normalizeDPlusHeaderName(rawInner: string): string {
  // psql prints `Table "public.orders"` or `Table "public.UserEvents"` (unquoted inner).
  // Split schema.table and quote any segment with uppercase letters so case is preserved.
  const dotIdx = rawInner.indexOf('.');
  if (dotIdx > 0) {
    const schema = rawInner.slice(0, dotIdx);
    const table = rawInner.slice(dotIdx + 1);
    const fmt = (s: string) => (/^[a-z_][a-z0-9_]*$/.test(s) ? s : `"${s}"`);
    return `${fmt(schema)}.${fmt(table)}`;
  }
  return /^[a-z_][a-z0-9_]*$/.test(rawInner) ? rawInner : `"${rawInner}"`;
}

function extractDPlusBlocks(raw: string): { tables: TableContextEntry[]; remaining: string } {
  const lines = raw.split(/\r?\n/);
  const tables: TableContextEntry[] = [];
  const remainingLines: string[] = [];

  let currentName: string | null = null;
  let currentLines: string[] = [];

  const flushBlock = () => {
    if (!currentName) return;
    while (currentLines.length > 0 && currentLines[currentLines.length - 1].trim() === '') {
      currentLines.pop();
    }
    const blockText = currentLines.join('\n').trim();
    const sizeMatch = blockText.match(/^(?:Total\s+)?Size:\s*(.+)$/im);
    tables.push({
      name: cleanDisplayName(currentName),
      definition: blockText,
      ...(sizeMatch && sizeMatch[1].trim() ? { size: sizeMatch[1].trim() } : {}),
    });
    currentName = null;
    currentLines = [];
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const headerMatch = line.match(DPLUS_HEADER_RE);
    if (headerMatch) {
      flushBlock();
      currentName = normalizeDPlusHeaderName(headerMatch[1]);
      currentLines = [line];
      continue;
    }

    if (currentName !== null) {
      const prevBlank = currentLines.length > 0 && currentLines[currentLines.length - 1].trim() === '';
      if (
        LIST_OF_RELATIONS_RE.test(line) ||
        isRelationsListHeaderLine(line) ||
        (prevBlank && TABULAR_HEADER_HINT_RE.test(line)) ||
        TERMINAL_NOISE_RE.test(line)
      ) {
        flushBlock();
        if (!TERMINAL_NOISE_RE.test(line)) {
          remainingLines.push(line);
        }
      } else {
        currentLines.push(line);
      }
    } else if (!TERMINAL_NOISE_RE.test(line)) {
      remainingLines.push(line);
    }
  }

  flushBlock();
  return { tables, remaining: remainingLines.join('\n') };
}

function splitCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}

function detectDelimiter(lines: string[]): 'pipe' | 'tab' | 'csv' | null {
  for (const line of lines) {
    if (line.includes('|')) return 'pipe';
    if (line.includes('\t')) return 'tab';
  }
  if (lines.some((l) => l.includes(','))) return 'csv';
  return null;
}

function splitDelimitedRow(line: string, delim: 'pipe' | 'tab' | 'csv'): string[] {
  if (delim === 'pipe') {
    let trimmed = line.trim();
    if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
    if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
    return trimmed.split('|').map((c) => c.trim());
  }
  if (delim === 'tab') {
    return line.split('\t').map((c) => c.trim());
  }
  return splitCsvLine(line);
}

type ColumnRole = 'schema' | 'name' | 'type' | 'reltuples' | 'relpages' | 'size' | 'definition';

function matchHeaderRole(header: string): ColumnRole | null {
  const norm = header.trim().toLowerCase().replace(/\s+/g, '_');
  if (['schema', 'schemaname', 'table_schema', 'nspname'].includes(norm)) return 'schema';
  if (['relname', 'table_name', 'tablename', 'table', 'name', 'relation'].includes(norm)) return 'name';
  if (['type', 'relation_type'].includes(norm)) return 'type';
  if (['reltuples', 'rows', 'row_count', 'est_rows', 'estimated_rows', 'n_live_tup'].includes(norm)) {
    return 'reltuples';
  }
  if (['relpages', 'pages'].includes(norm)) return 'relpages';
  if (
    ['size', 'total_size', 'table_size', 'pg_size_pretty', 'relation_size', 'total_relation_size'].includes(
      norm,
    )
  ) {
    return 'size';
  }
  if (['definition', 'ddl'].includes(norm)) return 'definition';
  return null;
}

const SKIPPED_RELATION_TYPES = new Set(['sequence', 'index', 'partitioned index']);

function isSkippedRelationType(relType: string): boolean {
  const norm = relType.trim().toLowerCase().replace(/\s+/g, ' ');
  return SKIPPED_RELATION_TYPES.has(norm);
}

function parseExpandedPsql(raw: string): TableContextEntry[] {
  if (!/-\[\s*RECORD\s+\d+\s*\]-/i.test(raw)) return [];
  const blocks = raw.split(/-\[\s*RECORD\s+\d+\s*\][^\n]*\n?/).filter((b) => b.trim());
  const out: TableContextEntry[] = [];

  for (const block of blocks) {
    let schema = '';
    let name = '';
    let relType = '';
    let reltuples: number | null = null;
    let relpages: number | null = null;
    let size: string | null = null;

    for (const line of block.split(/\r?\n/)) {
      const idx = line.indexOf('|');
      if (idx < 0) continue;
      const key = line.slice(0, idx).trim();
      const val = line.slice(idx + 1).trim();
      const role = matchHeaderRole(key);
      if (role === 'schema') schema = val;
      else if (role === 'name') name = val;
      else if (role === 'type') relType = val;
      else if (role === 'reltuples') reltuples = parseNonNegNumber(val);
      else if (role === 'relpages') relpages = parseNonNegNumber(val);
      else if (role === 'size' && val) size = val;
    }

    if (isSkippedRelationType(relType)) continue;
    const fullName = schema && name && !name.includes('.') ? `${schema}.${name}` : name;
    if (fullName.trim()) {
      out.push({
        name: cleanDisplayName(fullName),
        ...(reltuples !== null ? { reltuples } : {}),
        ...(relpages !== null ? { relpages } : {}),
        ...(size !== null ? { size } : {}),
      });
    }
  }
  return out;
}

function parseTabularOutput(raw: string): TableContextEntry[] {
  const rawLines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(
      (l) =>
        l.length > 0 &&
        !/^[-+|:\s]+$/.test(l) &&
        !/^\(\d+\s+rows?\)$/i.test(l) &&
        !/^list of relations$/i.test(l) &&
        !TERMINAL_NOISE_RE.test(l),
    );

  if (rawLines.length === 0) return [];
  const delim = detectDelimiter(rawLines);
  if (!delim) return [];

  const rows = rawLines.map((l) => splitDelimitedRow(l, delim));
  if (rows.length === 0) return [];

  const firstRowRoles = rows[0].map(matchHeaderRole);
  const hasNameCol = firstRowRoles.includes('name');
  const hasMetricCol =
    firstRowRoles.includes('reltuples') ||
    firstRowRoles.includes('relpages') ||
    firstRowRoles.includes('size');

  let dataRows = rows;
  let colMap: Array<ColumnRole | null>;

  if (hasNameCol && hasMetricCol) {
    colMap = firstRowRoles;
    dataRows = rows.slice(1);
  } else {
    const validHeaderless =
      rows[0].length >= 2 &&
      !/^\d+(?:\.\d+)?$/.test(rows[0][0]) &&
      parseNonNegNumber(rows[0][1]) !== null;
    if (!validHeaderless) return [];
    colMap = ['name', 'reltuples', 'relpages', 'size'];
  }

  const out: TableContextEntry[] = [];
  for (const cols of dataRows) {
    if (cols.length < 2) continue;
    let schema = '';
    let name = '';
    let relType = '';
    let reltuples: number | null = null;
    let relpages: number | null = null;
    let size: string | null = null;
    let definition: string | null = null;

    for (let i = 0; i < cols.length; i++) {
      const role = colMap[i];
      const val = cols[i] ?? '';
      if (role === 'schema') schema = val;
      else if (role === 'name') name = val;
      else if (role === 'type') relType = val;
      else if (role === 'reltuples') reltuples = parseNonNegNumber(val);
      else if (role === 'relpages') relpages = parseNonNegNumber(val);
      else if (role === 'size' && val) size = val;
      else if (role === 'definition' && val) definition = val;
    }

    if (isSkippedRelationType(relType)) continue;
    const fullName = schema && name && !name.includes('.') ? `${schema}.${name}` : name;
    if (!fullName.trim()) continue;

    out.push({
      name: cleanDisplayName(fullName),
      ...(reltuples !== null ? { reltuples } : {}),
      ...(relpages !== null ? { relpages } : {}),
      ...(size !== null ? { size } : {}),
      ...(definition !== null ? { definition } : {}),
    });
  }

  return out;
}

export function parseTableContext(raw: string): TableContextEntry[] {
  if (!raw || !raw.trim()) return [];
  const trimmed = raw.trim();

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    return parseJsonTables(trimmed);
  }

  const { tables: dPlusTables, remaining } = extractDPlusBlocks(raw);
  const expandedTables = remaining.trim() ? parseExpandedPsql(remaining) : [];
  const tabularTables =
    remaining.trim() && expandedTables.length === 0 ? parseTabularOutput(remaining) : [];

  return mergeTables(dPlusTables, [...expandedTables, ...tabularTables]);
}

export function formatCompactTableSummary(entry: TableContextEntry): string {
  const parts: string[] = [];
  const rows = parseNonNegNumber(entry.reltuples);
  const pages = parseNonNegNumber(entry.relpages);
  if (rows !== null) parts.push(`${formatCompactCount(rows)} rows`);
  if (pages !== null) parts.push(`${formatCompactCount(pages)} pages`);
  if (entry.size && entry.size.trim()) parts.push(entry.size.trim());
  return parts.join(' · ') || 'Schema attached';
}
