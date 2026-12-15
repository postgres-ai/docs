import React, {useEffect, useRef, useState} from 'react';
import styles from './styles.module.css';

const COMMAND = 'npx pgai skills';

// `hideLocalDemo` drops the Docker demo command where it duplicates or does not fit the page.
export default function AgentOneLiner({hideLocalDemo: _hideLocalDemo = false}: {hideLocalDemo?: boolean}): JSX.Element {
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
      <div className={styles.subline}>Install the open-source Postgres skill pack for Claude Code, Codex, Cursor, OpenCode, or Google Antigravity.</div>
      <div className={styles.commandRow}>
        <code className={styles.command}>{COMMAND.split(' ').map((word, i) => <React.Fragment key={i}>{i > 0 && ' '}<span>{word}</span></React.Fragment>)}</code>
        <button data-pgai-cta="npx_copy" data-pgai-target="npx pgai skills" type="button" className={styles.copy} onClick={copyCommand} aria-label="Copy agent setup command">
          {status === 'copied' ? 'Copied' : 'Copy'}
        </button>
        <span className={styles.status} role="status">
          {status === 'copied' ? 'Command copied.' : ''}
        </span>
      </div>
      {status === 'error' && <div className={styles.error} role="status">Could not copy. Select and copy the command above.</div>}
      <div className={styles.secondary}>Need production Postgres monitoring and automated health checks? <a href="https://console.postgres.ai/addorg">Start in PostgresAI Console →</a>{' · '}<a href="/pricing">Pricing</a></div>
    </aside>
  );
}
