import {
  formatCompactCount,
  TableContextEntry,
  toValidCount,
} from './tableContextParser';

export const MAX_URL_PROMPT_LENGTH = 6000;

export const AGENT_VERIFICATION_INSTRUCTIONS = `## Instructions for coding agent
1. Diagnose the root cause from the triggered pgprism findings and buffer/timing hotspots above.
2. Propose concrete fixes (indexes, extended statistics via \`CREATE STATISTICS\`, or SQL rewrites) following Postgres query tuning best practices (\`npx pgai skills\` installs \`postgres-query-tuning\` and \`postgres-testing\`).
3. Do not guess: verify every proposed change with before/after \`EXPLAIN (ANALYZE, BUFFERS)\` on an isolated DBLab thin clone (\`npx pgai dblab clone create ...\` / \`npx pgai joe explain 'select ...' --project <project>\`) or a local Postgres test instance, checking shared buffer reduction and lock safety (\`CREATE INDEX CONCURRENTLY\`).`;

function fenceBlock(content: string, lang = ''): string {
  const trimmed = content.trim();
  const fence = trimmed.includes('```') ? '````' : '```';
  return `${fence}${lang}\n${trimmed}\n${fence}`;
}

function formatTableLine(table: TableContextEntry): string {
  const parts: string[] = [];
  const rows = toValidCount(table.reltuples);
  const pages = toValidCount(table.relpages);
  if (rows !== null) {
    parts.push(`${formatCompactCount(rows)} rows (${Math.round(rows).toLocaleString('en-US')})`);
  }
  if (pages !== null) {
    parts.push(`${Math.round(pages).toLocaleString('en-US')} pages`);
  }
  if (table.size && table.size.trim()) {
    parts.push(table.size.trim());
  }
  return `- \`${table.name.trim()}\`${parts.length > 0 ? `: ${parts.join(' · ')}` : ''}`;
}

export interface AgenticPlanPromptInput {
  query?: string | null;
  pgVersion?: string | null;
  tables?: TableContextEntry[] | null;
  plan?: string | null;
  formattedPlan?: string | null;
  formatPlan?: ((rawPlan: string) => string) | null;
}

export function buildAgenticPlanPrompt({
  query,
  pgVersion,
  tables,
  plan,
  formattedPlan,
  formatPlan,
}: AgenticPlanPromptInput): string {
  const sections: string[] = [
    '# PostgreSQL EXPLAIN (ANALYZE, BUFFERS) Optimization Request',
  ];

  if (pgVersion && pgVersion.trim()) {
    sections.push(`**Postgres version:** ${pgVersion.trim()}`);
  }

  if (query && query.trim()) {
    sections.push(`## SQL query\n\n${fenceBlock(query, 'sql')}`);
  }

  const validTables = Array.isArray(tables)
    ? tables.filter((t) => t && typeof t.name === 'string' && t.name.trim().length > 0)
    : [];
  if (validTables.length > 0) {
    const tableLines = ['## Tables & scale', '', ...validTables.map(formatTableLine)];
    for (const table of validTables) {
      if (table.definition && table.definition.trim()) {
        tableLines.push(
          '',
          `### \\d+ \`${table.name.trim()}\``,
          '',
          fenceBlock(table.definition),
        );
      }
    }
    sections.push(tableLines.join('\n'));
  }

  const trimmedPlan = (plan ?? '').trim();
  let planSection = (formattedPlan ?? '').trim();
  if (!planSection && trimmedPlan && formatPlan) {
    try {
      planSection = formatPlan(trimmedPlan).trim();
    } catch {
      planSection = '';
    }
  }

  if (planSection) {
    sections.push(planSection);
  } else if (trimmedPlan) {
    sections.push(`## Execution plan\n\n${fenceBlock(trimmedPlan)}`);
  }

  sections.push(AGENT_VERIFICATION_INSTRUCTIONS);

  return sections.join('\n\n');
}

export type ExternalLlmTarget = 'claude' | 'chatgpt';

export interface ExternalLlmLaunch {
  url: string;
  usedClipboardFallback: boolean;
}

export function buildExternalLlmLaunch(
  target: ExternalLlmTarget,
  prompt: string,
  maxEncodedLength: number = MAX_URL_PROMPT_LENGTH,
): ExternalLlmLaunch {
  const baseUrl = target === 'claude' ? 'https://claude.ai/new' : 'https://chatgpt.com/';
  const encoded = encodeURIComponent(prompt);
  if (encoded.length <= maxEncodedLength) {
    return {
      url: `${baseUrl}?q=${encoded}`,
      usedClipboardFallback: false,
    };
  }
  return {
    url: baseUrl,
    usedClipboardFallback: true,
  };
}

export interface ClipboardCopyOutcome {
  copied: boolean;
  needsManualCopy: boolean;
  message: string;
}

export function resolveCopyOutcome(
  copied: boolean,
  successMessage: string,
  failureMessage: string,
): ClipboardCopyOutcome {
  if (copied) {
    return { copied: true, needsManualCopy: false, message: successMessage };
  }
  return { copied: false, needsManualCopy: true, message: failureMessage };
}
