import React, { useState } from 'react'
import Layout from '@theme/Layout'
import Link from '@docusaurus/Link'
import { launchWeekData, launchWeek1Data, type LaunchWeekDay } from '@site/src/data/launchWeek'
import styles from './launch-week.module.css'
import commonStyles from '@site/src/css/launchWeek.module.css'

function renderDayCards(
  days: LaunchWeekDay[],
  activeDay: number,
  setActiveDay: (idx: number) => void,
  keyPrefix: string,
) {
  return (
    <div className={styles.schedule}>
      {days.map((day, index) => (
        <div
          key={`${keyPrefix}-${index}`}
          className={`${commonStyles.dayCard} ${
            index === activeDay
              ? commonStyles.currentDay
              : !day.isLocked
                ? commonStyles.availableDay
                : commonStyles.hiddenDay
          }`}
          onClick={() => !day.isLocked && setActiveDay(index)}
        >
          <div className={commonStyles.dayHeader}>
            <span className={commonStyles.dayName}>{day.day}</span>
            <span className={commonStyles.dayDate}>{day.date}</span>
            {day.isLocked && (
              <span className={commonStyles.lockedIndicator} aria-label="Locked">
                🔒
              </span>
            )}
          </div>

          {!day.isLocked ? (
            <>
              <div className={commonStyles.mainRelease}>
                <span className={commonStyles.releaseLabel}>MAIN RELEASE:</span>
                <span className={commonStyles.releaseName}>{day.mainRelease}</span>
              </div>

              <div className={commonStyles.description}>{day.description}</div>

              {day.blogPost.title && (
                <div className={commonStyles.blogLink}>
                  <Link to={day.blogPost.url} className={commonStyles.blogButton}>
                    📖 Read more
                  </Link>
                </div>
              )}

              {day.minorReleases.length > 0 && (
                <div className={commonStyles.minorReleases}>
                  <span className={commonStyles.minorLabel}>Minor releases:</span>
                  <ul className={commonStyles.minorList}>
                    {day.minorReleases.map((release, idx) => (
                      <li key={idx} className={commonStyles.minorItem}>
                        {typeof release === 'string' ? (
                          <>• {release}</>
                        ) : (
                          <>
                            • {release.name}
                            {release.blogPost && release.blogPost.url && (
                              <Link
                                to={release.blogPost.url}
                                className={commonStyles.minorBlogLink}
                              >
                                {' '}
                                → read more
                              </Link>
                            )}
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : (
            <div className={commonStyles.lockedContent}>
              <div className={commonStyles.lockedMessage}>
                🔒 Coming {day.day}, {day.date}
              </div>
              <div className={commonStyles.lockedPreview}>{day.mainRelease}</div>
            </div>
          )}
        </div>
      ))}
    </div>
  )
}

function LaunchWeekPage() {
  const [activeDay, setActiveDay] = useState(-1)
  const [activeArchiveDay, setActiveArchiveDay] = useState(-1)
  const [showArchive, setShowArchive] = useState(false)

  return (
    <Layout
      title="Launch Week 2 (Dec 7–11, 2026) - PostgresAI"
      description="PostgresAI Launch Week 2 runs December 7–11, 2026. Five days of launches, unlocked daily."
    >
      <main className={styles.container}>
        <div className={styles.terminal}>
          <div className={styles.terminalHeader}>
            <div className={styles.terminalButtons}>
              <span className={styles.close}></span>
              <span className={styles.minimize}></span>
              <span className={styles.maximize}></span>
            </div>
            <div className={styles.terminalTitle}>postgres-ai@launch-week:~$</div>
          </div>

          <div className={styles.terminalContent}>
            <div className={styles.welcome}>
              <div className={styles.prompt}>$</div>
              <div className={styles.command}>
                echo "PostgresAI Launch Week 2 — December 7–11, 2026"
              </div>
            </div>

            <div className={styles.output}>
              PostgresAI Launch Week 2 — December 7–11, 2026. Five days of launches, unlocked daily.
            </div>

            <div className={styles.welcome}>
              <div className={styles.prompt}>$</div>
              <div className={styles.command}>cat launch-week-2-schedule.txt</div>
            </div>

            {renderDayCards(launchWeekData, activeDay, setActiveDay, 'lw2')}

            <div className={styles.welcome}>
              <div className={styles.prompt}>$</div>
              <div className={styles.command}>
                echo "Check back each day Dec 7–11 as each release unlocks."
              </div>
            </div>

            <div className={styles.output}>
              Check back each day Dec 7–11 as each release unlocks.
            </div>

            <div className={styles.archiveSection}>
              <button
                type="button"
                className={styles.archiveToggle}
                onClick={() => setShowArchive((prev) => !prev)}
                aria-expanded={showArchive}
              >
                <span className={styles.prompt}>$</span>
                <span>
                  {showArchive
                    ? 'hide archive/launch-week-1-july-2025.txt'
                    : 'cat archive/launch-week-1-july-2025.txt (view Launch Week 1 — July 2025)'}
                </span>
              </button>

              {showArchive &&
                renderDayCards(
                  launchWeek1Data,
                  activeArchiveDay,
                  setActiveArchiveDay,
                  'lw1',
                )}
            </div>
          </div>
        </div>
      </main>
    </Layout>
  )
}

export default LaunchWeekPage
