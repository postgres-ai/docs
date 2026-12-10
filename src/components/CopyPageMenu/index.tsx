import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';

import {
  ChatGptIcon,
  CheckIcon,
  ChevronDownIcon,
  ClaudeIcon,
  CopyIcon,
  ExternalLinkIcon,
  MarkdownIcon,
  PromptIcon,
} from './icons';
import {
  buildChatGptUrl,
  buildClaudeUrl,
  buildCopyPromptText,
  buildMarkdownOrPageUrl,
  extractDomMarkdown,
} from './utils';
import styles from './styles.module.css';

export interface CopyPageMenuProps {
  rawUrl?: string | null;
  pagePath?: string | null;
  siteUrl?: string;
  mode?: 'page' | 'prompt';
  compact?: boolean;
  surface?: 'auto' | 'dark';
  promptText?: string;
  align?: 'left' | 'right';
  className?: string;
}

type CopyStatus = 'idle' | 'copying' | 'copied';

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy fallback.
    }
  }
  if (typeof document === 'undefined') {
    return false;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(textarea);
  return ok;
}

export default function CopyPageMenu({
  rawUrl,
  pagePath,
  siteUrl,
  mode = 'page',
  compact = false,
  surface = 'auto',
  promptText,
  align = 'left',
  className,
}: CopyPageMenuProps): JSX.Element {
  const { siteConfig } = useDocusaurusContext();
  const [open, setOpen] = useState(false);
  const [copyStatus, setCopyStatus] = useState<CopyStatus>('idle');
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const toggleRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const menuId = useId();

  const resolvedSiteUrl = siteUrl || siteConfig?.url;
  const targetUrl = buildMarkdownOrPageUrl({
    rawUrl,
    pagePath,
    siteUrl: resolvedSiteUrl,
  });
  const chatGptUrl = buildChatGptUrl(targetUrl);
  const claudeUrl = buildClaudeUrl(targetUrl);
  const resolvedPromptText = promptText || buildCopyPromptText(targetUrl);

  const scheduleReset = useCallback(() => {
    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => {
      setCopyStatus('idle');
    }, 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleCopyPrompt = async () => {
    setOpen(false);
    const copied = await copyTextToClipboard(resolvedPromptText);
    if (copied) {
      setCopyStatus('copied');
      scheduleReset();
    }
  };

  const handleCopyPage = async () => {
    if (mode === 'prompt') {
      await handleCopyPrompt();
      return;
    }
    if (copyStatus === 'copying') {
      return;
    }
    setCopyStatus('copying');
    try {
      let markdownText = '';
      if (rawUrl) {
        try {
          const response = await fetch(rawUrl);
          if (response.ok) {
            markdownText = await response.text();
          }
        } catch {
          // Fall back to DOM extraction below.
        }
      }
      if (!markdownText) {
        markdownText = extractDomMarkdown();
      }
      if (!markdownText) {
        setCopyStatus('idle');
        return;
      }
      const copied = await copyTextToClipboard(markdownText);
      if (copied) {
        setCopyStatus('copied');
        scheduleReset();
      } else {
        setCopyStatus('idle');
      }
    } catch {
      setCopyStatus('idle');
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!menuRef.current) {
      return;
    }
    const items = Array.from(
      menuRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    );
    if (!items.length) {
      return;
    }
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
    } else if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
    } else if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  };

  const defaultLabel = mode === 'prompt' ? 'Copy prompt' : 'Copy page';
  const buttonLabel = copyStatus === 'copied' ? 'Copied' : defaultLabel;
  const showMarkdownItem = mode === 'page' && Boolean(rawUrl);

  const wrapperClassName = [
    styles.wrapper,
    compact ? styles.wrapperCompact : '',
    surface === 'dark' ? styles.wrapperDark : '',
    className || '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={wrapperRef} data-copy-page-ignore="true" className={wrapperClassName}>
      <div className={styles.splitButton}>
        <button
          type="button"
          className={
            copyStatus === 'copied'
              ? `${styles.primaryButton} ${styles.primaryButtonSuccess}`
              : styles.primaryButton
          }
          onClick={handleCopyPage}
          disabled={copyStatus === 'copying'}
        >
          {copyStatus === 'copied' ? (
            <CheckIcon size={compact ? 13 : 15} />
          ) : mode === 'prompt' ? (
            <PromptIcon size={compact ? 13 : 15} />
          ) : (
            <CopyIcon size={compact ? 13 : 15} />
          )}
          <span className={styles.labelSlot}>
            <span className={styles.labelSizer} aria-hidden="true">
              {defaultLabel}
            </span>
            <span className={styles.labelText}>{buttonLabel}</span>
          </span>
        </button>
        <button
          ref={toggleRef}
          type="button"
          className={styles.chevronButton}
          aria-label={mode === 'prompt' ? 'More AI options' : 'More page actions'}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          onClick={() => setOpen((prev) => !prev)}
        >
          <ChevronDownIcon
            size={compact ? 13 : 14}
            className={open ? `${styles.chevronIcon} ${styles.chevronOpen}` : styles.chevronIcon}
          />
        </button>
      </div>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label={mode === 'prompt' ? 'AI options' : 'Page actions'}
          className={`${styles.menu} ${align === 'right' ? styles.menuRight : styles.menuLeft}`}
          onKeyDown={handleMenuKeyDown}
        >
          {showMarkdownItem && rawUrl && (
            <a
              role="menuitem"
              href={rawUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.menuItem}
              onClick={() => setOpen(false)}
            >
              <span className={styles.menuIconBox}>
                <MarkdownIcon />
              </span>
              <span className={styles.menuText}>
                <span className={styles.menuTitleRow}>
                  View as Markdown
                  <ExternalLinkIcon className={styles.externalIcon} />
                </span>
                <span className={styles.menuDescription}>Open this page in Markdown</span>
              </span>
            </a>
          )}

          <button
            type="button"
            role="menuitem"
            className={styles.menuItem}
            onClick={handleCopyPrompt}
          >
            <span className={styles.menuIconBox}>
              <PromptIcon />
            </span>
            <span className={styles.menuText}>
              <span className={styles.menuTitleRow}>Copy prompt</span>
              <span className={styles.menuDescription}>Copy a ready prompt for your AI agent</span>
            </span>
          </button>

          <a
            role="menuitem"
            href={chatGptUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.menuItem}
            onClick={() => setOpen(false)}
          >
            <span className={styles.menuIconBox}>
              <ChatGptIcon />
            </span>
            <span className={styles.menuText}>
              <span className={styles.menuTitleRow}>
                Open in ChatGPT
                <ExternalLinkIcon className={styles.externalIcon} />
              </span>
              <span className={styles.menuDescription}>Ask questions about this page</span>
            </span>
          </a>

          <a
            role="menuitem"
            href={claudeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.menuItem}
            onClick={() => setOpen(false)}
          >
            <span className={styles.menuIconBox}>
              <ClaudeIcon />
            </span>
            <span className={styles.menuText}>
              <span className={styles.menuTitleRow}>
                Open in Claude
                <ExternalLinkIcon className={styles.externalIcon} />
              </span>
              <span className={styles.menuDescription}>Ask questions about this page</span>
            </span>
          </a>
        </div>
      )}
    </div>
  );
}
