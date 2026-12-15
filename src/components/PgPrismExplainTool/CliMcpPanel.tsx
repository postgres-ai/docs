import { commandPrefix } from '@site/src/clientModules/umamiCtaTracking';
import React, { useState } from 'react';
import Link from '@docusaurus/Link';
import { CheckIcon, CopyIcon } from '../CopyPageMenu/icons';
import styles from './styles.module.css';

interface SnippetItem {
  id: string;
  label: string;
  caption: string;
  command: string;
}

const SNIPPETS: SnippetItem[] = [
  {
    id: 'cli-file',
    label: 'CLI (local, no plan upload)',
    caption: 'Analyze a saved JSON or text plan locally with the exact same pgprism engine.',
    command: 'npx pgai@latest plan analyze plan.json --llm',
  },
  {
    id: 'cli-pipe',
    label: 'Pipe from psql',
    caption: 'Run EXPLAIN (ANALYZE, BUFFERS, SETTINGS, FORMAT JSON) and print agent-ready findings.',
    command:
      'psql -XqAt -c "explain (analyze, buffers, settings, format json) select 1" | npx pgai@latest plan analyze --llm',
  },
  {
    id: 'mcp',
    label: 'MCP tool (coding agents)',
    caption:
      'Exposes local analyze_explain_plan (no login), plus joe_explain on DBLab clones (requires Console auth and project or instance_id).',
    command: 'npx pgai@latest mcp install',
  },
  {
    id: 'skills',
    label: 'Postgres 17-19 agent skills',
    caption: 'Installs Apache-2.0 postgres-query-tuning and postgres-testing skills.',
    command: 'npx pgai skills',
  },
];

async function copySnippet(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below.
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

export default function CliMcpPanel(): JSX.Element {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleCopy = async (item: SnippetItem) => {
    const ok = await copySnippet(item.command);
    if (!ok) return;
    setCopiedId(item.id);
    window.setTimeout(() => {
      setCopiedId((cur) => (cur === item.id ? null : cur));
    }, 2000);
  };

  return (
    <aside className={styles.cliPanel} aria-label="Same engine in CLI, MCP, and coding agents">
      <div className={styles.cliPanelHeader}>
        <div>
          <div className={styles.cliEyebrow}>CLI · MCP · SKILLS</div>
          <h2 className={styles.cliTitle}>Same engine in your terminal</h2>
        </div>
        <button
          type="button"
          className={styles.cliMobileToggle}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((prev) => !prev)}
        >
          {mobileOpen ? 'Hide' : 'Show commands'}
        </button>
      </div>

      <div className={`${styles.cliBody} ${mobileOpen ? styles.cliBodyOpen : ''}`}>
        <p className={styles.cliIntro}>
          Run this parser locally in CI (no plan upload) or connect your coding agent directly to
          the same open-source <code>pgprism</code> engine.
        </p>

        <div className={styles.snippetList}>
          {SNIPPETS.map((item) => {
            const isCopied = copiedId === item.id;
            return (
              <div key={item.id} className={styles.snippetCard}>
                <div className={styles.snippetHead}>
                  <span className={styles.snippetLabel}>{item.label}</span>
                  <button
                    type="button"
                    className={`${styles.snippetCopyBtn} ${
                      isCopied ? styles.snippetCopyBtnDone : ''
                    }`}
                    data-pgai-cta="npx_copy"
                    data-pgai-target={item.id === "cli-pipe" ? "npx pgai@latest plan analyze" : commandPrefix(item.command)}
                    onClick={() => handleCopy(item)}
                    aria-label={`Copy ${item.label} command`}
                  >
                    {isCopied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
                    <span>{isCopied ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <pre className={styles.snippetPre}>
                  <code>{item.command}</code>
                </pre>
                <p className={styles.snippetCaption}>{item.caption}</p>
              </div>
            );
          })}
        </div>

        <div className={styles.cliLinks}>
          <Link to="/skills">Postgres agent skills</Link>
          <Link to="/docs/postgresai-howtos/how-to-install-mcp">MCP install guide</Link>
          <Link to="/blog/20261211-sql-optimization-history-pgprism">
            SQL optimization history &amp; pgprism
          </Link>
          <a href="/raw/tools/explain.md">Raw Markdown for agents</a>
        </div>
      </div>
    </aside>
  );
}
