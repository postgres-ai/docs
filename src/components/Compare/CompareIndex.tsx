import React from 'react'
import Layout from '@theme/Layout'
import Head from '@docusaurus/Head'
import Link from '@docusaurus/Link'
import Heading from '@theme/Heading'
import useDocusaurusContext from '@docusaurus/useDocusaurusContext'

import CopyPageMenu from '@site/src/components/CopyPageMenu'
import JsonLd from '@site/src/components/JsonLd'

import { Cta, formatDate, TryIt, VerdictMark } from './parts'
import styles from './styles.module.css'
import type { IndexView } from './types'

type Props = { view: IndexView }

const TITLE = 'PostgresAI and DBLab compared with other Postgres tools'

const STATUS_LABEL = { discontinued: 'Discontinued', acquired: 'Acquired' } as const

export default function CompareIndex({ view }: Props): JSX.Element {
  const { siteConfig } = useDocusaurusContext()
  const siteUrl = siteConfig.url.replace(/\/+$/, '')
  const description =
    `${view.total} side-by-side comparisons of PostgresAI and DBLab with Postgres monitoring, AI tuning, ` +
    'database branching and schema change tools. Every row cites the other vendor\'s documentation.'
  const allCards = view.kinds.flatMap((k) => k.groups.flatMap((g) => g.pages))

  return (
    <Layout title={TITLE} description={description}>
      <Head>
        <link rel="alternate" type="text/markdown" href={`${siteUrl}${view.markdownPath}`} />
      </Head>
      <JsonLd
        data={{
          '@graph': [
            {
              '@type': 'CollectionPage',
              name: TITLE,
              description,
              url: siteUrl + view.path,
              dateModified: view.checkedOn,
            },
            {
              '@type': 'ItemList',
              name: TITLE,
              numberOfItems: allCards.length,
              itemListElement: allCards.map((p, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                name: p.title,
                url: siteUrl + p.path,
              })),
            },
          ],
        }}
      />
      <main className={styles.page}>
        <div className={styles.topBarEnd}>
          <CopyPageMenu rawUrl={view.markdownPath} pagePath={view.path} align="right" />
        </div>
        <div className={`${styles.hero} ${view.tryIt ? styles.heroSplit : ''}`}>
          <div className={styles.heroMain}>
            <h1>PostgresAI and DBLab, compared</h1>
            <p className={styles.angle}>every claim linked to documentation, ours and theirs</p>
            <p className={styles.lead}>
              {view.total} comparisons with other tools for PostgreSQL, one page each. Every page pairs what our
              documentation says with what the other vendor's documentation says, and says when the other product is
              the better choice.
            </p>
            {view.cta && <Cta items={view.cta} />}
            <p className={styles.meta}>
              {view.checkedOnRange && view.checkedOnRange.min !== view.checkedOnRange.max ? (
                <>
                  Checked <time dateTime={view.checkedOnRange.min}>{formatDate(view.checkedOnRange.min)}</time> to{' '}
                  <time dateTime={view.checkedOnRange.max}>{formatDate(view.checkedOnRange.max)}</time>.
                </>
              ) : (
                <>
                  Checked on <time dateTime={view.checkedOn}>{formatDate(view.checkedOn)}</time>.
                </>
              )}{' '}
              PostgreSQL only. <a href={view.markdownPath}>Markdown</a>
            </p>
          </div>
          {view.tryIt && <TryIt tryIt={view.tryIt} />}
        </div>

        <nav className={styles.kinds} aria-label="Kinds of comparison">
          {view.kinds.map((k) => (
            <a key={k.key} href={`#${k.key}`} className={styles.kind}>
              <span className={styles.kindCount}>{k.count}</span>
              <span className={styles.cardName}>{k.label}</span>
            </a>
          ))}
        </nav>

        {view.kinds.map((kind) => (
          <section key={kind.key} aria-labelledby={kind.key}>
            <Heading as="h2" id={kind.key}>{kind.label}</Heading>
            <p>{kind.intro}</p>

            {kind.groups.map((group) => (
              <div key={group.key}>
                <h3 className={styles.groupLabel}>{group.label}</h3>
                <ul className={styles.cards}>
                  {group.pages.map((p) => (
                    <li key={p.path}>
                      <Link to={p.path} className={styles.card} title={p.description}>
                        <span className={styles.cardName}>
                          {p.name}
                          {p.status !== 'active' && <span className={styles.badge}>{STATUS_LABEL[p.status]}</span>}
                        </span>
                        <span className={styles.cardNote}>{p.angle || p.description}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}

            {kind.matrix.rows.length > 0 && (
              <>
                <Heading as="h3" id={`${kind.key}-matrix`} className={styles.groupLabel}>
                  At a glance
                </Heading>
                <p className={styles.tallyNote}>
                  {kind.matrix.rows.length} active products compared across symmetric columns.
                  {kind.matrix.us.some((v) => v !== 'yes') &&
                    ` These include capabilities ${kind.product} does not currently provide natively.`}
                  {kind.matrix.discontinuedCount > 0 &&
                    ` ${kind.matrix.discontinuedCount} discontinued ${
                      kind.matrix.discontinuedCount === 1 ? 'product has a page' : 'products have pages'
                    } above and ${kind.matrix.discontinuedCount === 1 ? 'is' : 'are'} omitted from this table.`}
                </p>
                <div className={`${styles.scroll} ${styles.matrixScroll}`}>
                  <table className={`${styles.table} ${styles.matrix}`}>
                    <thead>
                      <tr>
                        <th scope="col">Product</th>
                        {kind.matrix.columns.map((c) => (
                          <th scope="col" key={c.key}>
                            {c.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr className={styles.ours}>
                        <th scope="row">
                          <Link to={kind.productUrl}>{kind.product}</Link>
                        </th>
                        {kind.matrix.us.map((v, i) => (
                          <td key={kind.matrix.columns[i].key}>
                            <VerdictMark v={v} text={view.verdictShort} full={view.verdictText} />
                          </td>
                        ))}
                      </tr>
                      {kind.matrix.rows.map((row) => (
                        <tr key={row.path}>
                          <th scope="row">
                            <Link to={row.path}>{row.name}</Link>
                          </th>
                          {row.cells.map((v, i) => (
                            <td key={kind.matrix.columns[i].key}>
                              <VerdictMark v={v} text={view.verdictShort} full={view.verdictText} />
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className={styles.tally}>
                        <th scope="row">Products that answer Yes</th>
                        {kind.matrix.tally.map((n, i) => (
                          <td key={kind.matrix.columns[i].key}>
                            {n} of {kind.matrix.rows.length}
                          </td>
                        ))}
                      </tr>
                    </tfoot>
                  </table>
                </div>
                <p className={styles.note}>
                  We chose the columns.
                  {kind.matrix.us.some((v) => v !== 'yes') &&
                    ` These include capabilities ${kind.product} does not currently provide natively.`}
                  {(kind.matrix.us.includes('separate') || kind.matrix.rows.some((row) => row.cells.includes('separate'))) &&
                    ' Sep.: separate product with its own setup.'}
                  {' '}n/d: not documented in the sources we reviewed. n/a: does not apply. Each cell is the short form of a sourced row on that product's page; open the page for the detail, limits, and primary source.
                </p>
              </>
            )}
          </section>
        ))}

        <section aria-labelledby="limits">
          <Heading as="h2" id="limits">What PostgresAI and DBLab do not do</Heading>
          <p>A comparison is only useful if it states our limits too. These are the ones in our own documentation:</p>
          <ul className={styles.fair}>
            {view.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="method">
          <Heading as="h2" id="method">How we compare</Heading>
          <p>{view.method}</p>
          <p>
            Found a mistake? <Link to="/contact">Tell us</Link> and we will correct the page.
          </p>
        </section>
      </main>
    </Layout>
  )
}
