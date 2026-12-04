import React, {useEffect, useRef, useState} from 'react';
import styles from './styles.module.css';

const COMMAND = 'npx skills add postgres-ai/postgresai --skill postgresai';

// `hideLocalDemo` drops the Docker demo command where it duplicates or does not fit the page.
export default function AgentOneLiner({hideLocalDemo = false}: {hideLocalDemo?: boolean}): JSX.Element {
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const resetTimer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(resetTimer.current), []);

  async function copyCommand() {
    clearTimeout(resetTimer.current);
    try {
      await navigator.clipboard.writeText(COMMAND);
      setStatus('copied');
      resetTimer.current = setTimeout(() => setStatus('idle'), 2500);
    } catch {
      setStatus('error');
    }
  }

  return (
    <aside className={styles.card} aria-label="Connect your AI agent to PostgresAI">
      <div className={styles.title}>Connect your AI agent to PostgresAI</div>
      <div className={styles.subline}>Paste this into Claude Code, Codex, or Cursor to set up Monitoring v4 and run SQL diagnostics.</div>
      <div className={styles.commandRow}>
        <code className={styles.command}>{COMMAND.split(' ').map((word, i) => <React.Fragment key={i}>{i > 0 && ' '}<span>{word}</span></React.Fragment>)}</code>
        <button type="button" className={styles.copy} onClick={copyCommand} aria-label="Copy agent setup command">
          {status === 'copied' ? 'Copied' : 'Copy'}
        </button>
        <span className={styles.status} role="status">
          {status === 'copied' ? 'Command copied.' : ''}
        </span>
      </div>
      {status === 'error' && <div className={styles.error} role="status">Could not copy. Select and copy the command above.</div>}
      <div className={styles.secondary}>{!hideLocalDemo && <>Or run locally with Docker: <code><span>npx</span> <span>pgai</span> <span>mon</span> <span>local-install</span> <span>--demo</span></code>{' · '}</>}<a href="https://console.postgres.ai/addorg">Open Console →</a></div>
    </aside>
  );
}
