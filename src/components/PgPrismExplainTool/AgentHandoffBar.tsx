import React, { useEffect, useId, useRef, useState } from 'react';
import Link from '@docusaurus/Link';
import {
  ChatGptIcon,
  CheckIcon,
  ChevronDownIcon,
  ClaudeIcon,
  CopyIcon,
  ExternalLinkIcon,
  PromptIcon,
} from '../CopyPageMenu/icons';
import {
  buildExternalLlmLaunch,
  ExternalLlmTarget,
  resolveCopyOutcome,
} from './agentPrompt';
import styles from './styles.module.css';

interface AgentHandoffBarProps {
  agentPrompt: string;
  compactLlmSummary: string;
  diagnosticCount: number;
  highSeverityCount: number;
  hasSql: boolean;
  tableCount: number;
  disabled?: boolean;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function AgentHandoffBar({
  agentPrompt,
  compactLlmSummary,
  diagnosticCount,
  highSeverityCount,
  hasSql,
  tableCount,
  disabled = false,
}: AgentHandoffBarProps): JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false);
  const [copiedMode, setCopiedMode] = useState<'none' | 'prompt' | 'summary'>('none');
  const [toast, setToast] = useState<{ text: string; tone: 'success' | 'warn' } | null>(null);
  const [manualCopyText, setManualCopyText] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const manualTextareaRef = useRef<HTMLTextAreaElement>(null);
  const timerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const menuId = useId();

  useEffect(() => {
    if (!menuOpen) return;

    const onPointerDown = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showToast = (text: string, tone: 'success' | 'warn' = 'success') => {
    setToast({ text, tone });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 5500);
  };

  const openManualCopyBox = (text: string, message: string) => {
    setManualCopyText(text);
    showToast(message, 'warn');
    window.setTimeout(() => {
      manualTextareaRef.current?.focus();
      manualTextareaRef.current?.select();
    }, 20);
  };

  const handleCopyPrompt = async () => {
    if (disabled || !agentPrompt) return;
    const copied = await copyToClipboard(agentPrompt);
    const outcome = resolveCopyOutcome(
      copied,
      'Copied structured agent prompt to clipboard.',
      'Browser blocked clipboard access. Select and copy the prompt below manually.',
    );
    if (outcome.needsManualCopy) {
      openManualCopyBox(agentPrompt, outcome.message);
      return;
    }
    setManualCopyText(null);
    setCopiedMode('prompt');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopiedMode('none'), 2200);
  };

  const handleCopySummary = async () => {
    if (disabled || !compactLlmSummary) return;
    setMenuOpen(false);
    const copied = await copyToClipboard(compactLlmSummary);
    const outcome = resolveCopyOutcome(
      copied,
      'Copied compact pgprism LLM summary to clipboard.',
      'Browser blocked clipboard access. Select and copy the summary below manually.',
    );
    if (outcome.needsManualCopy) {
      openManualCopyBox(compactLlmSummary, outcome.message);
      return;
    }
    setManualCopyText(null);
    setCopiedMode('summary');
    showToast(outcome.message, 'success');
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setCopiedMode('none'), 2200);
  };

  const handleOpenExternal = (target: ExternalLlmTarget) => {
    if (disabled || !agentPrompt) return;
    setMenuOpen(false);
    const launch = buildExternalLlmLaunch(target, agentPrompt);
    const label = target === 'claude' ? 'Claude' : 'ChatGPT';

    // Call window.open synchronously inside the click gesture so Safari/Firefox do not block it.
    window.open(launch.url, '_blank', 'noopener,noreferrer');

    if (launch.usedClipboardFallback) {
      void copyToClipboard(agentPrompt).then((copied) => {
        const outcome = resolveCopyOutcome(
          copied,
          `Full prompt copied. Press Cmd+V or Ctrl+V in ${label}.`,
          `This plan is too long for a URL and the browser blocked clipboard access. Copy the prompt below and paste it into ${label}.`,
        );
        if (outcome.needsManualCopy) {
          openManualCopyBox(agentPrompt, outcome.message);
        } else {
          setManualCopyText(null);
          showToast(outcome.message, 'success');
        }
      });
    }
  };

  const contextBits: string[] = [];
  if (diagnosticCount > 0) {
    contextBits.push(
      `${diagnosticCount} ${diagnosticCount === 1 ? 'finding' : 'findings'}${
        highSeverityCount > 0 ? ` (${highSeverityCount} high)` : ''
      }`,
    );
  }
  if (hasSql) contextBits.push('SQL');
  if (tableCount > 0) {
    contextBits.push(`${tableCount} ${tableCount === 1 ? 'table' : 'tables'}`);
  }

  return (
    <div className={styles.handoffBar} aria-label="Agent handoff actions">
      <div className={styles.handoffTopRow}>
        <div className={styles.handoffActions}>
          <button
            type="button"
            className={`${styles.btnPrimary} ${
              copiedMode === 'prompt' ? styles.btnPrimarySuccess : ''
            }`}
            data-pgai-cta="explain"
            data-pgai-target="copy_agent_prompt"
            onClick={handleCopyPrompt}
            disabled={disabled}
            title="Copy structured Markdown prompt (SQL, schema, pgprism diagnostics, and verification steps)"
          >
            {copiedMode === 'prompt' ? <CheckIcon size={15} /> : <PromptIcon size={15} />}
            <span>{copiedMode === 'prompt' ? 'Copied Agent Prompt' : 'Copy Agent Prompt'}</span>
          </button>

          <div className={styles.dropdownWrap} ref={dropdownRef}>
            <div className={styles.splitGroup}>
              <button
                type="button"
                className={styles.splitMain}
                onClick={() => handleOpenExternal('claude')}
                disabled={disabled}
                title="External link: opens Claude with this prompt (passes via ?q= when short, copies to clipboard when long)"
              >
                <ClaudeIcon size={14} />
                <span>Open in Claude</span>
              </button>
              <button
                type="button"
                className={styles.splitToggle}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-controls={menuId}
                aria-label="More AI handoff options"
                disabled={disabled}
                onClick={() => setMenuOpen((prev) => !prev)}
              >
                <ChevronDownIcon
                  size={14}
                  className={menuOpen ? styles.chevronOpen : styles.chevron}
                />
              </button>
            </div>

            {menuOpen && (
              <div id={menuId} role="menu" className={styles.dropdownMenu}>
                <button
                  type="button"
                  role="menuitem"
                  className={styles.dropdownItem}
                  onClick={() => handleOpenExternal('claude')}
                >
                  <span className={styles.dropdownIconBox}>
                    <ClaudeIcon size={15} />
                  </span>
                  <span className={styles.dropdownCopy}>
                    <span className={styles.dropdownTitle}>
                      Open in Claude <ExternalLinkIcon size={12} />
                    </span>
                    <span className={styles.dropdownDesc}>
                      Start a Claude chat with this plan and verification steps
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className={styles.dropdownItem}
                  onClick={() => handleOpenExternal('chatgpt')}
                >
                  <span className={styles.dropdownIconBox}>
                    <ChatGptIcon size={15} />
                  </span>
                  <span className={styles.dropdownCopy}>
                    <span className={styles.dropdownTitle}>
                      Open in ChatGPT <ExternalLinkIcon size={12} />
                    </span>
                    <span className={styles.dropdownDesc}>
                      Open in ChatGPT with structured diagnostics attached
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className={styles.dropdownItem}
                  onClick={handleCopySummary}
                >
                  <span className={styles.dropdownIconBox}>
                    {copiedMode === 'summary' ? <CheckIcon size={15} /> : <CopyIcon size={15} />}
                  </span>
                  <span className={styles.dropdownCopy}>
                    <span className={styles.dropdownTitle}>Copy pgprism LLM summary only</span>
                    <span className={styles.dropdownDesc}>
                      Compact hot path and diagnostics without instructions
                    </span>
                  </span>
                </button>

                <div className={styles.dropdownFooter}>
                  External link: short prompts pass via the <code>?q=</code> URL parameter (stored
                  in browser history); long prompts copy to clipboard instead.
                </div>
              </div>
            )}
          </div>
        </div>

        <div className={styles.handoffRight}>
          {contextBits.length > 0 && (
            <span className={styles.handoffMeta}>{contextBits.join(' · ')}</span>
          )}
          <a
            href="https://console.postgres.ai/addorg"
            target="_blank"
            rel="noopener noreferrer"
            className={styles.btnBridge}
          >
            <span>Open Console (DBLab &amp; history)</span>
            <ExternalLinkIcon size={12} />
          </a>
        </div>
      </div>

      {toast && (
        <div
          className={`${styles.handoffToast} ${
            toast.tone === 'warn' ? styles.handoffToastWarn : ''
          }`}
          role="status"
          aria-live="polite"
        >
          {toast.text}
        </div>
      )}

      {manualCopyText !== null && (
        <div className={styles.manualCopyBox}>
          <div className={styles.manualCopyHead}>
            <span>Manual copy (Cmd+C / Ctrl+C)</span>
            <button
              type="button"
              className={styles.smallBtn}
              onClick={() => setManualCopyText(null)}
            >
              Close
            </button>
          </div>
          <textarea
            ref={manualTextareaRef}
            readOnly
            rows={6}
            className={styles.contextTextarea}
            value={manualCopyText}
            onFocus={(e) => e.currentTarget.select()}
          />
        </div>
      )}

      <div className={styles.handoffFoot}>
        <span>
          Works with Claude Code, Cursor, Codex, OpenCode, and Antigravity. Need thin clones or
          hosted history? Explore <Link to="/products/dblab_engine">DBLab Engine</Link> and{' '}
          <Link to="/supabase">Supabase monitoring</Link>.
        </span>
      </div>
    </div>
  );
}
