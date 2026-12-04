import React, { useState } from 'react'
import AgentOneLiner from '@site/src/components/AgentOneLiner';
import Layout from '@theme/Layout'

import styles from './styles.module.css'
import { SupabaseLogo, SupabaseMark, GitLabLogo, SunoLogo, MiroLogo } from '../pricing'

// Check items for "What We Check" section
const checkItems = [
  {
    title: 'Table & index bloat',
    description: 'Tables and indexes grow 2–10× larger than needed. We detect and quantify it.',
  },
  {
    title: 'Index hygiene',
    description: 'Missing and unused indexes cause slow reads and heavy writes. We identify them.',
  },
  {
    title: 'Query performance',
    description: 'Slow queries hide inside application traffic. We surface them.',
  },
  {
    title: 'Configuration optimization',
    description: 'Default Postgres settings waste performance headroom. We identify tuning opportunities.',
  },
  {
    title: 'Autovacuum control',
    description: 'Autovacuum falls behind under real workloads. We identify tuning opportunities.',
  },
  {
    title: 'Database observability',
    description: 'Problems appear before outages do. We make them visible.',
  },
]

// Setup expectations are visible before the user leaves for Console.
const quickStartUrl = '/docs/monitoring/getting-started/quickstart-supabase'
const steps = [
  {
    number: '1',
    title: 'Create your organization and choose a plan',
    description: 'Create an organization in PostgresAI Console. Choose Starter ($16/cluster/month) or Scale ($512/cluster/month), and add a payment method for self-pay plans. Eligible partner-sponsored organizations use Scale billed to the partner.',
  },
  {
    number: '2',
    title: 'Connect Supabase with OAuth',
    description: 'Open DB health — Getting started and choose Connect Supabase. Authorize Projects:read, Database:write, and Secrets:read. Database:write is used to create the monitoring role through the Supabase Management API. Select your projects, confirm billing, and deploy.',
  },
  {
    number: '3',
    title: 'Review daily checkup reports and issues',
    description: 'After deployment, continuous monitoring produces daily checkup reports and recommended actions in Console. You can also choose “Set up with your AI agent” in Console and follow the getting-started guide.',
  },
]

const faqItems = [
  {
    question: 'Which plan do I need?',
    answer: 'Starter is $16/cluster/month and Scale is $512/cluster/month. Both include continuous monitoring, daily checkup reports, agent workflows, and issues. Self-pay plans require a payment method. Eligible partner-sponsored organizations use Scale billed to the partner; a Supabase referral alone does not imply sponsorship.',
  },
  {
    question: 'What access does Supabase setup require?',
    answer: 'OAuth requests Projects:read, Database:write, and Secrets:read. PostgresAI uses the Supabase Management API to create the monitoring role. For host statistics, it reads the project secret key on demand, does not store it, and audit-logs each use. This is ongoing monitoring, not a one-off connection-string scan.',
  },
  {
    question: 'What data is collected?',
    answer: 'Monitoring collects database metadata, including statistics, wait events, object names, and normalized query texts, not table data. By default, the checkup also captures the first 500 characters of the query holding the xmin horizon, which can contain literal values. Set postgresai.capture_query_preview=off to disable that exception; see the quick start for details.',
  },
  {
    question: 'Can I set it up with my AI agent?',
    answer: 'Yes. Create an organization in PostgresAI Console, then choose “Set up with your AI agent” and follow the getting-started instructions. Review the plan, billing, and access requirements before deployment.',
  },
]

// Trusted companies for this page
const trustedCompanies = [
  { name: 'Supabase', Logo: SupabaseLogo, logoScale: 1.2 },
  { name: 'GitLab', Logo: GitLabLogo, logoScale: 2.2 },
  { name: 'Suno', Logo: SunoLogo, logoScale: 0.68 },
  { name: 'Miro', Logo: MiroLogo, logoScale: 1.4 },
]

interface FAQItemProps {
  question: string
  answer: string
}

const FAQItem: React.FC<FAQItemProps> = ({ question, answer }) => {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <div className={styles.faqItem}>
      <button
        className={styles.faqQuestion}
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
      >
        <span>{question}</span>
        <span className={`${styles.faqArrow} ${isOpen ? styles.faqArrowOpen : ''}`}>
          &#9660;
        </span>
      </button>
      {isOpen && <div className={styles.faqAnswer}>{answer}</div>}
    </div>
  )
}

function SupabaseCheckPage() {
  return (
    <Layout
      title="Supabase monitoring and daily checkup reports"
      description="Continuous monitoring and daily checkup reports for Supabase. Choose Starter or Scale, create a Console organization, and connect with Supabase OAuth."
    >
      <main className={styles.mainContainer}>
        {/* Hero Section */}
        <section className={styles.heroSection}>
          <div className={styles.heroContent}>
            <div className={styles.supabaseBadge}>
              <SupabaseMark className={styles.supabaseBadgeLogo} />
              <span>
                Works with <strong>Supabase</strong>
              </span>
            </div>
            <h1 className={styles.heroTitle}>
              Your Supabase database has hidden problems. Let's find them.
            </h1>
            <p className={styles.heroSubtitle}>
              Continuous monitoring and daily checkup reports. Starter $16/cluster/month or Scale $512/cluster/month.
            </p>
            <a href={quickStartUrl} className={styles.heroCta}>
              Set up Supabase monitoring
            </a>
            <p><a href="/pricing">Compare Starter and Scale</a></p>
            <p className={styles.heroTrust}>
              Create a Console organization, confirm billing, and authorize Supabase OAuth. Self-pay plans require a payment method.
            </p>
          </div>
        </section>
        <AgentOneLiner hideLocalDemo />

        {/* What We Check Section */}
        <section className={styles.checksSection}>
          <h2 className={styles.sectionTitle}>
            We scan for the issues that kill Supabase projects at scale
          </h2>
          <div className={styles.checksGrid}>
            {checkItems.map((item) => (
              <div key={item.title} className={styles.checkCard}>
                <h3 className={styles.checkTitle}>{item.title}</h3>
                <p className={styles.checkDescription}>{item.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* How It Works Section */}
        <section className={styles.howItWorksSection}>
          <h2 className={styles.sectionTitle}>
            From setup to continuous monitoring
          </h2>
          <div className={styles.stepsContainer}>
            {steps.map((step) => (
              <div key={step.number} className={styles.step}>
                <div className={styles.stepNumber}>{step.number}</div>
                <div className={styles.stepContent}>
                  <h3 className={styles.stepTitle}>{step.title}</h3>
                  <p className={styles.stepDescription}>{step.description}</p>
                </div>
              </div>
            ))}
          </div>
          <div className={styles.stepsCta}>
            <a href={quickStartUrl} className={styles.ctaButton}>
              Read the Supabase quick start
            </a>
          </div>
        </section>

        {/* Sample Results Section */}
        <section className={styles.sampleSection}>
          <h2 className={styles.sectionTitle}>Examples of findings</h2>
          <div className={styles.sampleContainer}>
            <pre className={styles.sampleOutput}>{`EXAMPLE FINDINGS — illustrative, not a live report
================================================
Unused indexes consuming disk space
Redundant or invalid indexes
Autovacuum tuning opportunities
PostgreSQL minor version updates

Review findings and recommended actions in Console Issues.`}</pre>
            <p className={styles.sampleCaption}>
              Review recommended actions with your team or AI agent before applying changes.
            </p>
          </div>
        </section>

        {/* Social Proof Section */}
        <section className={styles.socialProofSection}>
          <p className={styles.socialProofTitle}>Trusted by teams running serious Postgres</p>
          <div className={styles.logoGrid}>
            {trustedCompanies.map(({ name, Logo, logoScale }) => (
              <div key={name} className={styles.logoCard}>
                {Logo ? (
                  <Logo
                    className={styles.logoSvg}
                    aria-label={name}
                    style={
                      logoScale
                        ? { transform: `scale(${logoScale})`, transformOrigin: 'center' }
                        : undefined
                    }
                  />
                ) : (
                  <span className={styles.logoText}>{name}</span>
                )}
              </div>
            ))}
          </div>
          <blockquote className={styles.testimonial}>
            <p>
              "The PostgresAI team’s forensic approach to our database incident provided the technical evidence we needed to gain support and resolution with our infrastructure provider, and their subsequent health check showed valuable insights into our platform’s scaling needs."
            </p>
            <cite>
              — Andrew Gershman
              <br />
              Staff SRE at{' '}
              <a href="https://www.linkedin.com/company/cinder-intelligence/" target="_blank" rel="noopener noreferrer">
                Cinder
              </a>
              , USA
              <br />
              Cinder is the industry’s first Trust and Safety operations platform to help organizations combat Internet abuse at scale.
            </cite>
          </blockquote>
        </section>

        {/* FAQ Section */}
        <section className={styles.faqSection}>
          <h2 className={styles.sectionTitle}>Questions & answers</h2>
          <div className={styles.faqList}>
            {faqItems.map((item) => (
              <FAQItem key={item.question} question={item.question} answer={item.answer} />
            ))}
          </div>
        </section>

        {/* Final CTA Section */}
        <section className={styles.finalCtaSection}>
          <h2 className={styles.finalCtaTitle}>
            Your database is trying to tell you something.
          </h2>
          <p className={styles.finalCtaSubtitle}>Monitor it continuously and review daily checkup reports.</p>
          <a href={quickStartUrl} className={styles.finalCtaButton}>
            Read the Supabase quick start
          </a>
          <p className={styles.finalCtaNote}>
            <a href="https://console.postgres.ai/addorg">Create a Console organization</a>{' · '}<a href="/docs/monitoring/getting-started">Set up with your AI agent</a>{' · '}<a href="/pricing">Compare plans and pricing</a>
          </p>
        </section>
      </main>
    </Layout>
  )
}

export default SupabaseCheckPage
