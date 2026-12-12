import React, { useEffect, useRef, useState } from 'react';
import { useColorMode } from '@docusaurus/theme-common';
import type { PlanHandle } from '../../vendor/pgprism/types/ui/render';
import type { Diagnostic } from '../../vendor/pgprism/types/types';
import styles from './styles.module.css';

export interface PlanAnalysisSummary {
  diagnosticCount: number;
  highSeverityCount: number;
  diagnostics: Diagnostic[];
  formattedForLlm: string;
}

interface PgPrismViewerProps {
  plan: string;
  onAnalysis?: (summary: PlanAnalysisSummary | null) => void;
}

function applyThemeTokens(container: HTMLElement, colorMode: 'light' | 'dark'): void {
  const pgpRoot =
    container.shadowRoot?.querySelector<HTMLElement>('.pgp-root') ??
    container.querySelector<HTMLElement>('.pgp-root');
  if (!pgpRoot) return;

  pgpRoot.style.setProperty('--pgp-radius', '10px');
  pgpRoot.style.setProperty(
    '--pgp-sans',
    '"Roboto", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif',
  );
  pgpRoot.style.setProperty(
    '--pgp-mono',
    '"JetBrains Mono Variable", "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace',
  );

  if (colorMode === 'dark') {
    pgpRoot.style.setProperty('--pgp-bg', '#0f131a');
    pgpRoot.style.setProperty('--pgp-surface', '#13171f');
    pgpRoot.style.setProperty('--pgp-surface-2', '#1b212d');
    pgpRoot.style.setProperty('--pgp-ink', '#f1f5f9');
    pgpRoot.style.setProperty('--pgp-ink-soft', '#cbd5e1');
    pgpRoot.style.setProperty('--pgp-ink-faint', '#94a3b8');
    pgpRoot.style.setProperty('--pgp-line', 'rgba(255, 255, 255, 0.11)');
    pgpRoot.style.setProperty('--pgp-line-strong', 'rgba(255, 255, 255, 0.22)');
    pgpRoot.style.setProperty('--pgp-accent', '#ff7b39');
  } else {
    pgpRoot.style.setProperty('--pgp-bg', '#ffffff');
    pgpRoot.style.setProperty('--pgp-surface', '#f7f8fa');
    pgpRoot.style.setProperty('--pgp-surface-2', '#eef2f6');
    pgpRoot.style.setProperty('--pgp-ink', '#0f172a');
    pgpRoot.style.setProperty('--pgp-ink-soft', '#334155');
    pgpRoot.style.setProperty('--pgp-ink-faint', '#64748b');
    pgpRoot.style.setProperty('--pgp-line', '#dde2e8');
    pgpRoot.style.setProperty('--pgp-line-strong', '#bfc8d4');
    pgpRoot.style.setProperty('--pgp-accent', '#c4470a');
  }
}

export default function PgPrismViewer({
  plan,
  onAnalysis,
}: PgPrismViewerProps): JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<PlanHandle | null>(null);
  const onAnalysisRef = useRef(onAnalysis);
  onAnalysisRef.current = onAnalysis;

  const { colorMode } = useColorMode();
  const colorModeRef = useRef(colorMode);
  colorModeRef.current = colorMode;

  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('');

  useEffect(() => {
    const trimmed = plan.trim();
    if (!trimmed) {
      handleRef.current?.destroy();
      handleRef.current = null;
      setStatus('idle');
      setErrorMessage('');
      onAnalysisRef.current?.(null);
      return;
    }

    let disposed = false;
    setStatus('loading');
    setErrorMessage('');

    import('@site/src/vendor/pgprism/pgprism.mjs')
      .then(({ renderPlan, diagnosePlan, formatForLLM }) => {
        if (disposed || !containerRef.current) return;

        handleRef.current?.destroy();
        handleRef.current = null;

        const mode = colorModeRef.current;
        const handle = renderPlan(containerRef.current, trimmed, {
          theme: mode,
          view: 'table',
          metric: 'auto',
          maxHeight: '72vh',
          showThemeToggle: false,
          showCopyForLlm: false,
          expandDiagnostics: true,
        });
        handleRef.current = handle;
        applyThemeTokens(containerRef.current, mode);

        const diagnostics = diagnosePlan(handle.parsed);
        const formattedForLlm = formatForLLM(trimmed);
        onAnalysisRef.current?.({
          diagnosticCount: diagnostics.length,
          highSeverityCount: diagnostics.filter((d) => d.severity === 'high').length,
          diagnostics,
          formattedForLlm,
        });

        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (disposed) return;
        const msg = err instanceof Error ? err.message : 'Unable to parse this EXPLAIN plan.';
        setErrorMessage(msg);
        setStatus('error');
        onAnalysisRef.current?.(null);
      });

    return () => {
      disposed = true;
      handleRef.current?.destroy();
      handleRef.current = null;
    };
  }, [plan]);

  useEffect(() => {
    if (!handleRef.current || !containerRef.current) return;
    handleRef.current.setTheme(colorMode);
    applyThemeTokens(containerRef.current, colorMode);
  }, [colorMode]);

  return (
    <div className={styles.viewerShell}>
      {status === 'idle' && (
        <div className={styles.viewerEmpty}>
          Paste a PostgreSQL <code>EXPLAIN (ANALYZE, BUFFERS)</code> plan above or pick one of the
          samples to inspect it locally.
        </div>
      )}
      {status === 'loading' && (
        <div className={styles.viewerStatus} role="status">
          Parsing plan locally in your browser...
        </div>
      )}
      {status === 'error' && (
        <div className={styles.viewerError} role="alert">
          <strong>Could not parse this plan:</strong> {errorMessage}
        </div>
      )}
      <div
        ref={containerRef}
        className={styles.viewerMount}
        aria-label="PostgreSQL EXPLAIN plan visualization"
        style={{ display: status === 'ready' ? 'block' : 'none' }}
      />
    </div>
  );
}
