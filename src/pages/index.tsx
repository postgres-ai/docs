import React from 'react'
import Layout from '@theme/Layout'
import Head from '@docusaurus/Head'
import useDocusaurusContext from '@docusaurus/useDocusaurusContext'

import AgentOneLiner from '@site/src/components/AgentOneLiner';

import Home from '../components/Home'
import JsonLd, { ORGANIZATION } from '../components/JsonLd'
import { SITE_NAME } from '../config/site'

// Homepage-only SEO experiment; keep the site-wide title and landing-page copy unchanged.
const HOME_TITLE = `${SITE_NAME} | Postgres Monitoring & Expert Help`
const HOME_DESCRIPTION =
  'We fix Postgres trouble and keep it fixed. Every change, upgrades included, is rehearsed on a full copy of your data with evidence before it lands.'

// Testimonials
const testimonials = [
  {
    quote: "PostgresAI was instrumental in driving us toward zero-downtime upgrades and improving our disaster recovery process, achieving 7 TiB/hour restore speeds. Their commitment to putting developers first aligns perfectly with our open-source philosophy",
    name: "Oliver Rice, Ph.D.",
    title: "Head of Engineering",
    company: "Supabase",
    location: "USA",
  },
  {
    quote: "When you're powering thousands of developer apps, database downtime isn't an option — PostgresAI's expertise over the years culminated in a flawless zero-downtime Postgres upgrade that kept our platform running seamlessly while we scaled for the future.",
    name: "Harry Brundage",
    title: "Co-founder & CTO",
    company: "Gadget",
    location: "Canada",
  },
  {
    quote: "The PostgresAI team's forensic approach to our database incident provided the technical evidence we needed to gain support and resolution with our infrastructure provider, and their subsequent health check showed valuable insights into our platform's scaling needs.",
    name: "Andrew Gershman",
    title: "Staff SRE",
    company: "Cinder",
    location: "USA",
  },
]

function IndexPage() {
  const { siteConfig } = useDocusaurusContext()
  const { customFields } = siteConfig
  const { signInUrl } = customFields

  if (typeof signInUrl !== 'string') return null

  return (
    <Layout title={HOME_TITLE} description={HOME_DESCRIPTION}>
      <Head>
        <title>{HOME_TITLE}</title>
        <meta property="og:title" content={HOME_TITLE} />
      </Head>
      <JsonLd data={ORGANIZATION} />
      <main>
        <Home signInUrl={signInUrl} testimonials={testimonials} monitoringCta={<AgentOneLiner />} />
      </main>
    </Layout>
  )
}

export default IndexPage
