import React, {useState} from 'react';
import Layout from '@theme/Layout';
import Link from '@docusaurus/Link';
import JsonLd, {PG_REFERENCE_JSON_LD} from '@site/src/components/JsonLd';
import gucs from '@site/static/data/pg-reference/pg-14-19-guc-diff.json';
import catalog from '@site/static/data/pg-reference/pg-14-19-reference-catalog.json';
import styles from './styles.module.css';

type Tab = 'why-upgrade' | 'wait-events' | 'errors';
const tabs: {id: Tab; title: string; detail: string}[] = [
  {id: 'why-upgrade', title: 'Why upgrade?', detail: 'Compare configuration'},
  {id: 'wait-events', title: 'Wait events', detail: `${catalog.wait_events.length} source entries`},
  {id: 'errors', title: 'SQLSTATE decoder', detail: `${catalog.errcodes.length} error codes`},
];
const source = (version: string, file: string) => `https://github.com/postgres/postgres/blob/REL_${version}_0/${file}`;
const gucFile = (v: string) => `src/backend/utils/misc/${v === '19' ? 'guc_parameters.dat' : Number(v) >= 16 ? 'guc_tables.c' : 'guc.c'}`;
const matches = (query: string, ...values: string[]) => values.join(' ').toLowerCase().includes(query.trim().toLowerCase());
const prettyWait = (name: string) => name.includes('_') ? name.toLowerCase().replace(/(^|_)([a-z])/g, (_, __, c) => c.toUpperCase()) : name;

export default function ReferenceHub() {
  const [tab, setTab] = useState<Tab>('why-upgrade');
  const [query, setQuery] = useState('');
  const [step, setStep] = useState('14->19');
  const [change, setChange] = useState('default_changed');
  const [waitType, setWaitType] = useState('all');
  const [waitVersion, setWaitVersion] = useState('all');
  const [errorVersion, setErrorVersion] = useState('all');
  const [copyStatus, setCopyStatus] = useState('');
  const diff = gucs.step_diffs[step];
  const changed = diff.default_changed.filter(x => matches(query, x.name, x.short_desc));
  const names: string[] = change === 'default_changed' ? [] : diff[change].filter((name: string) => matches(query, name));
  const waits = catalog.wait_events.filter(x =>
    matches(query, x.key, prettyWait(x.wait_event), x.description) &&
    (waitType === 'all' || x.wait_event_type === waitType) &&
    (waitVersion === 'all' || (waitVersion.startsWith('new-')
      ? x.versions_with_table[0] === waitVersion.slice(4)
      : x.versions_with_table.includes(waitVersion))));
  const errors = catalog.errcodes.filter(x => matches(query, x.sqlstate, x.condition, x.section, x.sqlstate === '53200' ? 'out of shared memory' : '') && (errorVersion === 'all' || x.versions.includes(errorVersion)));
  const summary = `# Postgres ${diff.from} → ${diff.to}: configuration changes\n\nSource boot defaults; check pg_settings on your server. Build-dependent developer defaults excluded.\n\n## Added (${diff.added.length})\n${diff.added.map(x => `- ${x}`).join('\n')}\n\n## Removed (${diff.removed.length})\n${diff.removed.map(x => `- ${x}`).join('\n')}\n\n## Semantic default changes (${diff.default_changed.length})\n${diff.default_changed.map(x => `- ${x.name}: ${x.from} → ${x.to}`).join('\n')}\n\nSources: ${source(diff.from, gucFile(diff.from))}\n${source(diff.to, gucFile(diff.to))}\n`;
  async function copy() {
    try {await navigator.clipboard.writeText(summary); setCopyStatus('Summary copied.');}
    catch {setCopyStatus('Copy is unavailable. Select the summary below.');}
  }
  return <Layout title="PostgreSQL 14–19 reference hub" description="Compare Postgres configuration changes, find wait events, and decode SQLSTATE errors.">
    <JsonLd data={PG_REFERENCE_JSON_LD}/>
    <main className={styles.hub}>
      <header className={styles.hero}>
        <p className={styles.eyebrow}>POSTGRES REFERENCE · 14–19</p>
        <h1>PostgreSQL 14–19 reference hub</h1>
        <p className={styles.lead}>Compare configuration across versions. Look up a wait event or an error code, then follow the source and diagnostic SQL.</p>
        <div className={styles.links}><Link to="/docs/reference/wait-events/lwlock-lockmanager">LWLock:LockManager guide ↗</Link><Link to="/docs/reference/errors/53200-out-of-shared-memory">Out of shared memory guide ↗</Link></div>
      </header>
      <div className={styles.tabs} role="tablist" aria-label="Reference catalogs">
        {tabs.map((item, index) => <button key={item.id} id={`tab-${item.id}`} role="tab" aria-selected={tab === item.id} aria-controls="reference-panel" tabIndex={tab === item.id ? 0 : -1}
          onClick={() => {setTab(item.id); setQuery(''); setCopyStatus('');}}
          onKeyDown={e => {if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {e.preventDefault(); const next = e.key === 'Home' ? 0 : e.key === 'End' ? 2 : (index + (e.key === 'ArrowRight' ? 1 : 2)) % 3; setTab(tabs[next].id); setQuery(''); document.getElementById(`tab-${tabs[next].id}`)?.focus();}}}>
          <strong>{item.title}</strong><span>{item.detail}</span>
        </button>)}
      </div>
      <section id="reference-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className={styles.panel}>
        <div className={styles.panelHeading}><h2>{tabs.find(x => x.id === tab)?.title}</h2><label className={styles.search}>Search {tab === 'why-upgrade' ? 'settings' : tab === 'errors' ? 'codes or conditions' : 'events'}<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder={tab === 'errors' ? '53200 or out of shared memory' : tab === 'wait-events' ? 'LockManager, IO, buffer…' : 'max_locks_per_transaction…'}/></label></div>
        {tab === 'why-upgrade' && <>
          <p>Use the diff to review your configuration before an upgrade. These are source boot defaults; your provider, build, or <code>initdb</code> can choose other values.</p>
          <div className={styles.controls}><label>Version comparison<select aria-label="Version comparison" value={step} onChange={e => {setStep(e.target.value); setCopyStatus('');}}>{Object.keys(gucs.step_diffs).map(k => <option key={k} value={k}>Postgres {k.replace('->', ' → ')}</option>)}</select></label><label>Change type<select aria-label="Change type" value={change} onChange={e => setChange(e.target.value)}><option value="default_changed">Semantic defaults ({diff.default_changed.length})</option><option value="added">Added ({diff.added.length})</option><option value="removed">Removed ({diff.removed.length})</option></select></label><button onClick={copy} className={styles.action}>Copy Markdown summary</button><span role="status">{copyStatus}</span></div>
          <div className={styles.note}><strong>Start with lock capacity.</strong> PG 17 has 16 fast-path slots per backend. PG 18 uses groups sized from <code>max_locks_per_transaction</code>; PG 19 raises its default to 128. <Link to="/docs/reference/wait-events/lwlock-lockmanager">Read the mechanics and limits.</Link></div>
          <div className={styles.tableWrap}><table><caption>{change === 'default_changed' ? changed.length : names.length} matching settings · PG {diff.from} → {diff.to}</caption><thead><tr><th>Setting</th>{change === 'default_changed' ? <><th>PG {diff.from}</th><th>PG {diff.to}</th><th>Meaning</th></> : <th>Change</th>}</tr></thead><tbody>{change === 'default_changed' ? changed.map(x => <tr key={x.name}><th scope="row"><a href={source(diff.to,gucFile(diff.to))}><code>{x.name}</code></a></th><td>{x.from || '(empty string)'}</td><td>{x.to || '(empty string)'}</td><td>{x.short_desc}{x.context === 'PGC_POSTMASTER' && <small>Requires a server restart.</small>}</td></tr>) : names.map(name => <tr key={name}><th scope="row"><a href={source(change === 'removed' ? diff.from : diff.to,gucFile(change === 'removed' ? diff.from : diff.to))}><code>{name}</code></a></th><td>{change === 'added' ? 'Added' : 'Removed'}</td></tr>)}</tbody></table></div>
          {(change === 'default_changed' ? changed.length : names.length) === 0 && <p className={styles.empty}>No matching settings. Try another search or change type.</p>}
          <details className={styles.details}><summary>Markdown summary and comparison notes</summary><p>The summary includes the full version comparison, regardless of search filters. Developer defaults that depend on build flags are excluded. IO concurrency defaults before PG 18 assume prefetch support. The shared_buffers comparison assumes 8 KiB blocks.</p><textarea aria-label="Markdown upgrade summary" readOnly value={summary} rows={12}/></details>
        </>}
        {tab === 'wait-events' && <>
          <p>Search {catalog.wait_events.length} entries from the PG 17–19 wait-event tables. PG 18 adds 9 events; PG 19 adds 16. Table membership does not establish when older events first appeared.</p>
          <div className={styles.controls}><label>Wait type<select aria-label="Wait type" value={waitType} onChange={e => setWaitType(e.target.value)}><option value="all">All types</option>{Object.keys(catalog.summary.wait_events_by_type).map(t => <option key={t}>{t}</option>)}</select></label><label>Version<select aria-label="Version" value={waitVersion} onChange={e => setWaitVersion(e.target.value)}><option value="all">All versions</option>{['17','18','19'].map(v => <option key={v} value={v}>PG {v}</option>)}<option value="new-18">New in PG 18 (9)</option><option value="new-19">New in PG 19 (16)</option></select></label><span role="status">{waits.length} matching events</span></div>
          <div className={styles.tableWrap}><table><thead><tr><th>Wait event</th><th>Description</th><th>Source tables</th></tr></thead><tbody>{waits.map(x => <tr key={x.key}><th scope="row"><code>{x.wait_event_type}:{prettyWait(x.wait_event)}</code>{x.versions_with_table[0] !== '17' && <small>New in PG {x.versions_with_table[0]}</small>}{x.key === 'LWLock:LockManager' && <Link to="/docs/reference/wait-events/lwlock-lockmanager">Diagnostic guide ↗</Link>}</th><td>{x.description}<details><summary>Source identifier</summary><code>{x.key}</code></details></td><td>{x.versions_with_table.map(v => <a className={styles.version} key={v} href={source(v,'src/backend/utils/activity/wait_event_names.txt')}>{v}</a>)}</td></tr>)}</tbody></table></div>
          {!waits.length && <p className={styles.empty}>No matching events. Clear the search or choose another type.</p>}
        </>}
        {tab === 'errors' && <>
          <p>Look up a five-character SQLSTATE or condition name. A code can cover several messages; check the full message and hint before choosing a fix.</p>
          <div className={styles.controls}><label>Version<select aria-label="Version" value={errorVersion} onChange={e => setErrorVersion(e.target.value)}><option value="all">All versions</option>{['14','15','16','17','18','19'].map(v => <option key={v} value={v}>PG {v}</option>)}</select></label><span role="status">{errors.length} matching codes</span></div>
          <div className={styles.tableWrap}><table><thead><tr><th>SQLSTATE</th><th>Condition</th><th>Class</th><th>Versions</th></tr></thead><tbody>{errors.map(x => <tr key={x.sqlstate}><th scope="row"><code>{x.sqlstate}</code></th><td><code>{x.condition}</code>{x.sqlstate === '53200' && <><small>Includes “out of shared memory” with a lock-capacity hint.</small><Link to="/docs/reference/errors/53200-out-of-shared-memory">Diagnostic guide ↗</Link></>}</td><td>{x.section}</td><td>{x.versions.map(v => <a className={styles.version} key={v} href={source(v,'src/backend/utils/errcodes.txt')}>{v}</a>)}</td></tr>)}</tbody></table></div>
          {!errors.length && <p className={styles.empty}>No matching codes. Try the SQLSTATE or a shorter condition name.</p>}
        </>}
      </section>
      <section className={styles.footer}><div><h2>Use this with your database</h2><p>Open PostgresAI Console and choose <strong>Set up with your AI agent</strong>. Follow the monitoring guide to connect your database.</p><Link to="https://console.postgres.ai/addorg">Open PostgresAI Console ↗</Link> · <Link to="/docs/monitoring/getting-started">Monitoring setup</Link></div><div><h2>Sources and data</h2><p>Release tags REL_14_0 through REL_19_0. Catalog snapshot: December 1, 2026. The wait-event catalog covers PG 17–19.</p><a href="/data/pg-reference/pg-14-19-guc-diff.json">GUC data (JSON)</a> · <a href="/data/pg-reference/pg-14-19-reference-catalog.json">Reference catalog (JSON)</a></div></section>
    </main>
  </Layout>;
}
