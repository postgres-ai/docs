import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AgentHandoffBar from './AgentHandoffBar';
import CliMcpPanel from './CliMcpPanel';
import PgPrismViewer, { PlanAnalysisSummary } from './PgPrismViewer';
import { buildAgenticPlanPrompt } from './agentPrompt';
import { detectPlan, formatDetectionLabel } from './planDetect';
import { EXPLAIN_SAMPLES, findSampleById } from './samples';
import { applyCustomPlanChange, ExplainWorkspaceState } from './stateHelpers';
import { formatCompactTableSummary, parseTableContext } from './tableContextParser';
import styles from './styles.module.css';

function readInitialSampleId(): string {
  if (typeof window === 'undefined') return EXPLAIN_SAMPLES[0].id;
  try {
    const params = new URLSearchParams(window.location.search);
    const requested = params.get('sample');
    const matched = findSampleById(requested);
    return matched ? matched.id : EXPLAIN_SAMPLES[0].id;
  } catch {
    return EXPLAIN_SAMPLES[0].id;
  }
}

export default function PgPrismExplainTool(): JSX.Element {
  const initialSample = useMemo(
    () => findSampleById(readInitialSampleId()) ?? EXPLAIN_SAMPLES[0],
    [],
  );

  const [workspaceState, setWorkspaceState] = useState<ExplainWorkspaceState>(() => ({
    activeSampleId: initialSample.id,
    rawPlan: initialSample.plan,
    sqlText: initialSample.sql,
    pgVersion: initialSample.pgVersion,
    tableContextRaw: initialSample.tableContext,
  }));

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [contextOpen, setContextOpen] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [analysis, setAnalysis] = useState<PlanAnalysisSummary | null>(null);

  const planTextareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { activeSampleId, rawPlan, sqlText, pgVersion, tableContextRaw } = workspaceState;

  const detection = useMemo(() => detectPlan(rawPlan), [rawPlan]);
  const parsedTables = useMemo(() => parseTableContext(tableContextRaw), [tableContextRaw]);

  const effectivePlan =
    detection.kind === 'empty' || detection.kind === 'invalid_json' ? '' : detection.cleaned;

  const activeSample = useMemo(
    () => (activeSampleId ? findSampleById(activeSampleId) : undefined),
    [activeSampleId],
  );

  const agentPrompt = useMemo(() => {
    if (!effectivePlan || !analysis) return '';
    return buildAgenticPlanPrompt({
      query: sqlText,
      pgVersion,
      tables: parsedTables,
      plan: effectivePlan,
      formattedPlan: analysis.formattedForLlm,
    });
  }, [effectivePlan, sqlText, pgVersion, parsedTables, analysis]);

  const updateUrlSampleParam = useCallback((sampleId: string | null) => {
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (sampleId) {
        url.searchParams.set('sample', sampleId);
      } else {
        url.searchParams.delete('sample');
      }
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore history API errors in restricted environments.
    }
  }, []);

  const handleSelectSample = (sampleId: string) => {
    const sample = findSampleById(sampleId);
    if (!sample) return;
    setWorkspaceState({
      activeSampleId: sample.id,
      rawPlan: sample.plan,
      sqlText: sample.sql,
      pgVersion: sample.pgVersion,
      tableContextRaw: sample.tableContext,
    });
    updateUrlSampleParam(sample.id);
  };

  const handlePlanChange = (value: string) => {
    setWorkspaceState((prev) => {
      if (prev.activeSampleId !== null) {
        updateUrlSampleParam(null);
      }
      return applyCustomPlanChange(prev, value);
    });
  };

  const handleOpenPasteDrawer = () => {
    setDrawerOpen((prev) => {
      const next = !prev;
      if (next) {
        window.setTimeout(() => planTextareaRef.current?.focus(), 20);
      }
      return next;
    });
  };

  const handleClearForCustomPlan = () => {
    updateUrlSampleParam(null);
    setWorkspaceState({
      activeSampleId: null,
      rawPlan: '',
      sqlText: '',
      pgVersion: '',
      tableContextRaw: '',
    });
    setAnalysis(null);
    setDrawerOpen(true);
    window.setTimeout(() => planTextareaRef.current?.focus(), 20);
  };

  const loadFile = useCallback(
    (file: File | undefined | null) => {
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        if (!text.trim()) return;
        updateUrlSampleParam(null);
        setWorkspaceState({
          activeSampleId: null,
          rawPlan: text,
          sqlText: '',
          pgVersion: '',
          tableContextRaw: '',
        });
        setDrawerOpen(true);
      };
      reader.readAsText(file);
    },
    [updateUrlSampleParam],
  );

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      loadFile(file);
      return;
    }
    const text = event.dataTransfer.getData('text/plain');
    if (text && text.trim()) {
      handlePlanChange(text);
      setDrawerOpen(true);
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const id = readInitialSampleId();
      const sample = findSampleById(id);
      if (sample) {
        setWorkspaceState({
          activeSampleId: sample.id,
          rawPlan: sample.plan,
          sqlText: sample.sql,
          pgVersion: sample.pgVersion,
          tableContextRaw: sample.tableContext,
        });
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const formatLabel = formatDetectionLabel(detection);
  const isFormatError = detection.kind === 'invalid_json';

  const optionalBadgeParts: string[] = [];
  if (sqlText.trim()) optionalBadgeParts.push('SQL');
  if (pgVersion.trim()) optionalBadgeParts.push(`PG ${pgVersion.trim()}`);
  if (parsedTables.length > 0) {
    optionalBadgeParts.push(
      `${parsedTables.length} ${parsedTables.length === 1 ? 'table' : 'tables'}`,
    );
  }

  return (
    <div
      className={`${styles.workspace} ${isDragging ? styles.workspaceDragging : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDragging) setIsDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      {/* Sample bar + Paste toggle */}
      <div className={styles.controlStrip}>
        <div className={styles.sampleRow} role="group" aria-label="Sample PostgreSQL EXPLAIN plans">
          <span className={styles.sampleLabel}>Samples:</span>
          {EXPLAIN_SAMPLES.map((sample) => {
            const isActive = activeSampleId === sample.id;
            return (
              <button
                key={sample.id}
                type="button"
                className={`${styles.samplePill} ${isActive ? styles.samplePillActive : ''}`}
                aria-pressed={isActive}
                onClick={() => handleSelectSample(sample.id)}
              >
                {sample.chip}
              </button>
            );
          })}
        </div>

        <div className={styles.controlActions}>
          <button
            type="button"
            className={`${styles.pasteToggleBtn} ${drawerOpen ? styles.pasteToggleBtnActive : ''}`}
            aria-expanded={drawerOpen}
            onClick={handleOpenPasteDrawer}
          >
            {drawerOpen ? 'Hide input' : 'Paste your plan'}
          </button>
          {activeSampleId !== null && (
            <button
              type="button"
              className={styles.clearQuickBtn}
              onClick={handleClearForCustomPlan}
              title="Clear sample and paste your own EXPLAIN plan"
            >
              Start blank
            </button>
          )}
        </div>
      </div>

      {/* Active plan summary line */}
      <div className={styles.statusNote}>
        <span
          className={`${styles.formatBadge} ${isFormatError ? styles.formatBadgeError : ''}`}
        >
          {formatLabel}
        </span>
        <span className={styles.statusSummary}>
          {activeSample
            ? activeSample.summary
            : detection.kind === 'empty'
              ? 'Paste or drop a JSON or text EXPLAIN (ANALYZE, BUFFERS) output to analyze it locally.'
              : isFormatError
                ? 'Fix the JSON syntax above or paste raw text EXPLAIN output.'
                : 'Custom plan loaded locally in memory (never uploaded or saved to URL/localStorage).'}
        </span>
      </div>

      {/* Collapsible Paste / Drop Input Drawer */}
      {drawerOpen && (
        <section className={styles.inputDrawer} aria-label="Paste EXPLAIN plan and optional context">
          <div className={styles.drawerHeader}>
            <div className={styles.drawerTitleGroup}>
              <label htmlFor="explain-plan-input" className={styles.drawerLabel}>
                Execution plan (JSON or text)
              </label>
              <span className={styles.drawerHint}>
                Auto-strips <code>psql</code> borders, headers, and <code>+</code> line continuations.
                Drop a <code>.json</code> or <code>.txt</code> file anywhere here.
              </span>
            </div>
            <div className={styles.drawerTools}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,.txt,.log,.plan,text/plain,application/json"
                className={styles.hiddenFileInput}
                onChange={(e) => {
                  loadFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className={styles.smallBtn}
                onClick={() => fileInputRef.current?.click()}
              >
                Load file
              </button>
              <button
                type="button"
                className={styles.smallBtn}
                onClick={handleClearForCustomPlan}
              >
                Clear
              </button>
            </div>
          </div>

          <textarea
            id="explain-plan-input"
            ref={planTextareaRef}
            className={styles.planTextarea}
            rows={8}
            spellCheck={false}
            placeholder="Paste output from: explain (analyze, buffers, settings, format json) select ..."
            value={rawPlan}
            onChange={(e) => handlePlanChange(e.target.value)}
          />

          {isFormatError && (
            <div className={styles.inlineError} role="alert">
              {detection.error}
            </div>
          )}

          {/* Optional SQL & \d+ accordion */}
          <div className={styles.contextAccordion}>
            <button
              type="button"
              className={styles.contextToggle}
              aria-expanded={contextOpen}
              onClick={() => setContextOpen((prev) => !prev)}
            >
              <span>Add SQL &amp; \d+ schema for better AI prompts (optional)</span>
              <span className={styles.contextToggleMeta}>
                {optionalBadgeParts.length > 0 ? optionalBadgeParts.join(' · ') : 'Optional'}
                {' · '}
                {contextOpen ? 'Hide' : 'Expand'}
              </span>
            </button>

            {contextOpen && (
              <div className={styles.contextFields}>
                <div className={styles.contextRow}>
                  <div className={styles.fieldColWide}>
                    <label htmlFor="explain-sql-input" className={styles.fieldLabel}>
                      SQL query
                    </label>
                    <textarea
                      id="explain-sql-input"
                      className={styles.contextTextarea}
                      rows={5}
                      spellCheck={false}
                      placeholder="select ... from ... where ..."
                      value={sqlText}
                      onChange={(e) =>
                        setWorkspaceState((prev) => ({ ...prev, sqlText: e.target.value }))
                      }
                    />
                  </div>
                  <div className={styles.fieldColNarrow}>
                    <label htmlFor="explain-pg-version" className={styles.fieldLabel}>
                      Postgres version
                    </label>
                    <input
                      id="explain-pg-version"
                      type="text"
                      className={styles.versionInput}
                      placeholder="e.g. 18.7"
                      value={pgVersion}
                      onChange={(e) =>
                        setWorkspaceState((prev) => ({ ...prev, pgVersion: e.target.value }))
                      }
                    />
                    <p className={styles.fieldHelp}>
                      Included in Copy Agent Prompt so your coding agent targets exact PG 14-19
                      syntax and planner behavior.
                    </p>
                  </div>
                </div>

                <div className={styles.fieldBlock}>
                  <label htmlFor="explain-tables-input" className={styles.fieldLabel}>
                    Table schemas (<code>\d+ table_name</code>, <code>pg_class</code> pipe/CSV/JSON)
                  </label>
                  <textarea
                    id="explain-tables-input"
                    className={styles.contextTextarea}
                    rows={5}
                    spellCheck={false}
                    placeholder="Paste psql \d+ output or pg_class rows (parsed locally in browser memory)."
                    value={tableContextRaw}
                    onChange={(e) =>
                      setWorkspaceState((prev) => ({ ...prev, tableContextRaw: e.target.value }))
                    }
                  />
                  {parsedTables.length > 0 && (
                    <div className={styles.tableChips} aria-label="Parsed table context">
                      {parsedTables.map((t) => (
                        <span key={t.name} className={styles.tableChip}>
                          <strong>{t.name}</strong>
                          <span>{formatCompactTableSummary(t)}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Main 2-column grid: Agent Handoff + Viewer on left, CLI/MCP panel on right */}
      <div className={styles.mainGrid}>
        <div className={styles.primaryCol}>
          <AgentHandoffBar
            agentPrompt={agentPrompt}
            compactLlmSummary={analysis?.formattedForLlm ?? ''}
            diagnosticCount={analysis?.diagnosticCount ?? 0}
            highSeverityCount={analysis?.highSeverityCount ?? 0}
            hasSql={Boolean(sqlText.trim())}
            tableCount={parsedTables.length}
            disabled={!effectivePlan || !analysis}
          />

          <PgPrismViewer plan={effectivePlan} onAnalysis={setAnalysis} />
        </div>

        <div className={styles.railCol}>
          <CliMcpPanel />
        </div>
      </div>
    </div>
  );
}
