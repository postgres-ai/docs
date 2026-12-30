const path = require('path')
const { makeParseFrontMatter } = require('./plugins/description-fallback')

// Site-wide constants (single source of truth)
const { SITE_NAME, SITE_SLOGAN } = require('./src/config/site.json')

const URL = !!process.env.URL ? process.env.URL : 'https://v2.postgres.ai/'
const COLOR_MODE = typeof window !== 'undefined' && window.localStorage.getItem('theme') === 'dark' ? 'dark' : 'light'
const API_URL_PREFIX = !!process.env.API_URL_PREFIX ? process.env.API_URL_PREFIX : 'https://postgres.ai/api/general' // was: 'https://v2.postgres.ai/api/general/'
const BASE_URL = !!process.env.BASE_URL ? process.env.BASE_URL : '/'
const REPOSITORY_URL = 'https://github.com/postgres-ai/database-lab-engine'
const UMAMI_WEBSITE_ID = process.env.UMAMI_WEBSITE_ID || ''
const UMAMI_SCRIPT_URL = process.env.UMAMI_SCRIPT_URL || ''
const IS_PROD = process.env.NODE_ENV === 'production'

const scripts = [
  BASE_URL + 'js/githubButton.js',
  BASE_URL + 'js/trackingCapture.js',
]

if (IS_PROD && UMAMI_WEBSITE_ID && UMAMI_SCRIPT_URL) {
  scripts.push({
    src: UMAMI_SCRIPT_URL,
    async: true,
    'data-website-id': UMAMI_WEBSITE_ID,
  })
}
const SIGN_IN_URL = !!process.env.SIGN_IN_URL
  ? process.env.SIGN_IN_URL
  : '/signin'
const BOT_WS_URL = !!process.env.BOT_WS_URL ? process.env.BOT_WS_URL : '/ai-bot-ws/'
const CONSULTING_WEBHOOK = process.env.CONSULTING_WEBHOOK ? process.env.CONSULTING_WEBHOOK : ''

module.exports = {
  // Use the native bundler and share MDX compilation across client/server.
  // Keep existing HTML/CSS minifiers and rendering semantics.
  future: {
    experimental_faster: {
      swcJsLoader: true,
      swcJsMinimizer: true,
      mdxCrossCompilerCache: true,
      rspackBundler: true,
      rspackPersistentCache: true,
    },
  },
  title: SITE_NAME,
  tagline: SITE_SLOGAN,
  url: URL, // Your website URL.
  baseUrl: BASE_URL, // Base URL for your project.
  onBrokenLinks: 'warn', //'throw' — tracked in #189 (fix pre-existing broken links first)
  favicon: '/favicon.svg',
  organizationName: 'postgres-ai',
  projectName: 'docs',

  // Treat all .md files as MDX for easier reviewing
  // Files with <placeholder> text need HTML entities: &lt;placeholder&gt;
  markdown: {
    format: 'mdx',
    mermaid: true,
    // Docs without a frontmatter description get one built from their first
    // paragraph (whole sentences, at most 160 chars) instead of its first line.
    parseFrontMatter: makeParseFrontMatter({ docsDir: path.resolve(__dirname, 'docs') }),
  },

  customFields: {
    signInUrl: SIGN_IN_URL,
    apiUrlPrefix: API_URL_PREFIX,
    botWSUrl: BOT_WS_URL,
    consultingWebhook: CONSULTING_WEBHOOK,
    umamiWebsiteId: UMAMI_WEBSITE_ID,
    umamiScriptUrl: UMAMI_SCRIPT_URL,
  },

  scripts,

  headTags: [
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/png',
        href: '/favicon-96x96.png',
        sizes: '96x96',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'icon',
        type: 'image/svg+xml',
        href: '/favicon.svg',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'shortcut icon',
        href: '/favicon.ico',
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'apple-touch-icon',
        sizes: '180x180',
        href: '/apple-touch-icon.png',
      },
    },
    {
      tagName: 'meta',
      attributes: {
        name: 'apple-mobile-web-app-title',
        content: SITE_NAME,
      },
    },
    {
      tagName: 'link',
      attributes: {
        rel: 'manifest',
        href: '/site.webmanifest',
      },
    },
  ],

  themes: ['@docusaurus/theme-mermaid'],

  themeConfig: {
    // A square fallback stays legible in compact link previews. Page images override it.
    image: 'img/social-icon.png',
    colorMode: {
      // Follow the OS until the visitor explicitly chooses Light or Dark.
      defaultMode: 'light',
      respectPrefersColorScheme: true,
    },

    metadata: [
      // This options will overwrite options from pages with the same name/property.
      { 'http-equiv': 'x-dns-prefetch-control', content: 'on' },
      { property: 'og:locale', content: 'en_US' },
      { property: 'og:site_name', content: SITE_NAME },
      {
        property: 'article:publisher',
        content: 'https://www.linkedin.com/company/postgres-ai/',
      },
      { name: 'twitter:site', content: '@Database_Lab' },
      { name: 'twitter:creator', content: '@Database_Lab' },
      { name: 'twitter:card', content: 'summary_large_image' }
    ],

    announcementBar: {
      id: 'launch_week_2_day5_20261211',
      content:
        "Launch Week 2, Day 5 is live: <a href='/blog/20261211-dblab-5-and-dblab-cloud'>DBLab 5 (beta) &amp; DBLab Cloud</a> · <a href='/launch-week'>all 5 days →</a>",
      backgroundColor: '#D7EEF2',
      textColor: '#013A44',
      isCloseable: true,
    },

    navbar: {
        title: SITE_NAME,
      logo: {
        alt: 'PostgresAI logo',
        src: 'img/logo.svg',
        width: '32px',
        height: '32px',
      },
      items: [
        {
          label: 'Products',
          position: 'right',
          to: '/',
          activeBaseRegex: '^/(products|auditor)',
          items: [
            {
              label: 'PostgresAI monitoring',
              to: '/products/monitoring'
            },
            {
              label: 'PostgresAI Auditor',
              to: '/auditor'
            },
            {
              label: 'DBLab Engine',
              to: '/products/dblab_engine'
            },
            {
              label: 'DBLab Forge',
              to: '/products/dblab-forge'
            },
            {
              label: 'Zero-downtime upgrades',
              to: '/products/postgres-ai-zdu'
            },
            {
              label: 'PostgresAI for Supabase',
              to: '/supabase',
            },
            {
              label: 'PostgresAI for ClickHouse',
              to: '/clickhouse',
            },
          ],
        },
        {
          to: '/pricing',
          label: 'Pricing',
          position: 'right',
        },
        {
          label: 'Docs',
          to: '/docs',
          activeBaseRegex: '^/docs',
          position: 'right',
          items: [
            {
              label: 'Documentation home',
              to: '/docs',
              activeBaseRegex: '^/docs',
            },
            {
              label: 'DBLab for Amazon RDS',
              to: '/docs/tutorials/database-lab-tutorial-amazon-rds',
            },
            {
              label: 'DBLab how-tos',
              to: '/docs/dblab-howtos',
            },
          ],
        },
        {
          to: '/blog',
          label: 'Blog',
          position: 'right',
        },
        {
          to: '/resources/',
          label: 'Resources',
          position: 'right',
          items: [
            { label: 'EXPLAIN analyzer', to: '/tools/explain' },
            { label: 'Research stats', to: '/stats' },
            { label: 'Postgres reference', to: '/pg-reference' },
            { label: 'Podcast', href: 'https://postgres.fm' },
            { label: 'YouTube', href: 'https://www.youtube.com/PostgresTV' },
            { label: 'Case studies', to: '/resources/' },
            { label: 'Compare', to: '/compare' },
            { label: 'SOC2', to: '/security' },
            { label: 'Questions & answers', to: '/docs/questions-and-answers' },
          ],
        },
        {
          to: '/consulting',
          label: 'Consulting',
          position: 'right',
        },
        {
          type: 'html',
          className: 'menu__list-item--sign-in-button',
          value: `<a href=${SIGN_IN_URL} class="get-started-button">Get started</a>`,
          position: 'right',
        },
        {
          type: 'html',
          className: 'menu__list-item--sign-in-button',
          value: `<a href=${SIGN_IN_URL} class="sign-in-button">Sign in</a>`,
          position: 'right',
        },
      ],
    },

    algolia: {
      apiKey: 'b7b181027b0780f2526b7cdf86bb6d24',
      appId: 'X8XMQ9JWX7',
      indexName: 'postgres_algolia',
    },
    footer: {
      style: 'light',
      logo: {
        alt: 'PostgresAI logo',
        src: 'img/logo.svg',
        width: '64px',
        height: '64px',
      },
      links: [
        {
          items: [
            {
              html: `
                <iframe title="PostgresAI system status"
                src=https://postgresai.instatus.com/embed-status/2c18fe48/${COLOR_MODE}-sm 
                width="260"
                height="61" 
                frameBorder="0" 
                scrolling="no" 
                class="footer-status-iframe"
              >
              </iframe>            
                `,
            },
            {
              // Attestation badges. Both marks use the supplied files and are
              // swapped by theme - never a CSS filter, altering them is barred.
              // The AICPA seal MUST link to aicpa.org/soc4so (its terms), while
              // the Sensiba badge points at our own /security page.
              // AICPA usage rights expire 2027-06-04 unless a new report issues.
              html: `
                <div class="footer-attestations">
                  <a href="/security" class="footer-soc2-badge" aria-label="SOC 2® Type 2 attested - see security and compliance">
                    <img
                      src="/assets/compliance/soc2-type2-sensiba.png"
                      alt="SOC 2® Type 2 attested — audited by Sensiba LLP"
                      width="160"
                      height="75"
                      loading="lazy"
                      class="footer-soc2-badge-light"
                    />
                    <img
                      src="/assets/compliance/soc2-type2-sensiba-white.png"
                      alt="SOC 2® Type 2 attested — audited by Sensiba LLP"
                      width="160"
                      height="75"
                      loading="lazy"
                      class="footer-soc2-badge-dark"
                    />
                  </a>
                  <a href="https://www.aicpa.org/soc4so" target="_blank" rel="noopener noreferrer" class="footer-aicpa-seal">
                    <img
                      src="/assets/compliance/aicpa-soc2-seal-k.png"
                      alt="AICPA SOC for Service Organizations seal (SOC 2®)"
                      width="64"
                      height="64"
                      loading="lazy"
                      class="footer-aicpa-seal-light"
                    />
                    <img
                      src="/assets/compliance/aicpa-soc2-seal.png"
                      alt="AICPA SOC for Service Organizations seal (SOC 2®)"
                      width="64"
                      height="64"
                      loading="lazy"
                      class="footer-aicpa-seal-dark"
                    />
                  </a>
                </div>
                `,
            },
          ],
        },
        {
          title: 'DOCS',
          items: [
            {
              label: 'PostgresAI docs',
              to: '/docs/',
            },
            {
              label: 'DBLab docs',
              to: '/docs/database-lab',
            },
            {
              label: 'AI rules',
              to: '/rules',
            },
          ],
        },
        {
          title: 'PRODUCTS',
          items: [
            {
              label: 'PostgresAI Console',
              href: SIGN_IN_URL,
            },
            {
              label: 'PostgresAI monitoring',
              to: '/products/monitoring',
            },
            {
              label: 'DBLab Engine',
              to: '/products/dblab_engine',
            },
            {
              label: 'DBLab Forge',
              to: '/products/dblab-forge',
            },
            {
              label: 'Zero-downtime upgrades',
              to: '/products/postgres-ai-zdu',
            },
            {
              label: 'Assistant (Joe)',
              to: '/products/joe',
            },
            {
              label: 'PostgresAI for Supabase',
              to: '/supabase',
            },
            {
              label: 'PostgresAI for ClickHouse',
              to: '/clickhouse',
            },
            {
              label: 'Pricing',
              to: '/pricing',
            },
          ],
        },
        {
          title: 'COMMUNITY',
          items: [
            { label: 'Postgres FM (podcast)', href: 'https://postgres.fm' },
            { label: 'Postgres.TV (YouTube)', href: 'https://www.youtube.com/PostgresTV' },
            { label: 'Community Slack', href: 'https://slack.postgres.ai/' },
            { label: 'LinkedIn', href: 'https://www.linkedin.com/company/postgres-ai' },
            { label: 'X @postgres_ai', href: 'https://twitter.com/postgres_ai' },
            { label: 'X @Database_Lab', href: 'https://twitter.com/Database_Lab' },
          ],
        },
        {
          title: 'RESOURCES',
          items: [
            {
              label: 'EXPLAIN analyzer',
              to: '/tools/explain',
            },
            {
              label: 'Research stats',
              to: '/stats',
            },
            {
              label: 'Postgres reference',
              to: '/pg-reference',
            },
            {
              label: 'Questions & answers',
              to: '/docs/questions-and-answers',
            },
            {
              label: 'GitLab',
              href: 'https://gitlab.com/postgres-ai',
            },
            {
              label: 'GitHub',
              href: 'https://github.com/postgres-ai',
            },
            {
              label: 'Blog',
              to: '/blog',
            },
            {
              label: 'Case studies',
              to: '/resources/',
            },
            {
              label: 'Compare',
              to: '/compare',
            },
            {
              label: 'Security & compliance',
              to: '/security/',
            },
            {
              label: 'Terms of service',
              to: '/tos/',
            },
            {
              label: 'Privacy policy',
              to: '/privacy/',
            },
            {
              label: 'Contact us',
              to: '/contact/',
            },
          ],
        },
      ],
      copyright: `<p>Knowledge open. Evidence on real data. Keys with the owner.</p>Copyright © ${new Date().getFullYear()} ${SITE_NAME}`,
    },

    prism: {
      theme: require('prism-react-renderer').themes.nightOwlLight,
      darkTheme: require('prism-react-renderer').themes.nightOwl,
    },
  },

  clientModules: [require.resolve('./src/clientModules/footnotePopover.js'), require.resolve('./src/clientModules/umamiCtaTracking.js')],
  
  plugins: [
    // Fix cytoscape module resolution for mermaid
    function () {
      return {
        name: 'webpack-cytoscape-fix',
        configureWebpack() {
          return {
            resolve: {
              alias: {
                'cytoscape/dist/cytoscape.umd.js': require.resolve('cytoscape'),
              },
            },
          };
        },
      };
    },
    [
      '@docusaurus/plugin-ideal-image',
      {
        quality: 70,
        max: 1030, // max resized image's size.
        min: 640, // min resized image's size. if original is lower, use that size.
        steps: 2, // the max number of images generated between min and max (inclusive)
      },
    ],
    [
      '@docusaurus/plugin-client-redirects',
      {
        redirects: [
          { from: "/tools", to: "/tools/explain" },
          // Partner landing page shortlinks
          { from: '/partner/supabase', to: '/supabase' },
          { from: '/partner/clickhouse', to: '/clickhouse' },
          // Retired duplicate Supabase checkup page (consolidated into /supabase)
          { from: '/supabase-check', to: '/supabase' },
          // High-value GSC 404 backlink recovery redirects
          { from: '/products/dblab', to: '/products/dblab_engine' },
          { from: '/products/database-lab-engine', to: '/products/dblab_engine' },
          { from: '/products/dblab-forgeEpisodes', to: '/products/dblab-forge' },
          { from: '/products/checkup', to: '/docs/monitoring' },
          { from: '/docs/monitoring/checkup', to: '/docs/monitoring' },
          { from: '/docs/monitoring/quick-start', to: '/docs/monitoring/getting-started' },
          { from: '/pricing/table', to: '/pricing' },
          { from: '/docs/database-lab/6_cli_reference', to: '/docs/reference-guides/dblab-client-cli-reference' },
          { from: '/careers', to: '/contact/' },
          { from: '/careers/dbe', to: '/contact/' },
          { from: '/careers/frontend', to: '/contact/' },
          { from: '/careers/fullstack', to: '/contact/' },
          { from: '/careers/godeveloper', to: '/contact/' },
          { from: '/blog/20210923-zero-downtime-postgres-schema-', to: '/blog/20210923-zero-downtime-postgres-schema-migrations-lock-timeout-and-retries' },
          { from: '/blog/joe-0.5', to: '/blog/joe-0-5' },
          { from: '/blog/joe-0.6', to: '/blog/joe-0-6' },
          { from: '/blog/joe-0.7', to: '/blog/joe-0-7' },
          { from: '/blog/dblab-0.2', to: '/blog/dblab-0-2' },
          { from: '/blog/dblab-0.3', to: '/blog/dblab-0-3' },
          { from: '/blog/dblab-2.0', to: '/blog/dblab-2-0-beta' },
          { from: '/blog/dle-2.0-release', to: '/blog/dle-2-0-release' },
          { from: '/get-whitepaper-how-to-prepare-postgreqsl-databases-for-black-friday-and-cyber-monday', to: '/resources/' },
          // Retired monitoring product page.
          { from: '/products/postgres-ai-monitoring', to: '/products/monitoring/' },
          // Blog post URL improvements
          { from: '/blog/20251105-postgres-marathon-2-012', to: '/blog/20251105-postgres-marathon-2-012-ultra-fast-replica-creation-pgbackrest' },
          // UUID post moved from Nov 4 to Nov 5 (the Forge page links the old URL)
          { from: '/blog/20261104-uuidv4-vs-uuidv7', to: '/blog/20261105-uuidv4-vs-uuidv7' },
          // PGAIBench v0.2 post moved from Nov 22 to Nov 23
          { from: '/blog/20261122-pgaibench', to: '/blog/20261123-pgaibench' },

          // PostgresAI how-tos redirects (moved from monitoring and platform)
          { from: '/docs/monitoring/how-to-install', to: '/docs/postgresai-howtos/install-postgres-ai-monitoring-from-postgresai-console' },
          { from: '/docs/monitoring/administration/how-to-install', to: '/docs/postgresai-howtos/install-postgres-ai-monitoring-from-postgresai-console' },
          { from: '/docs/monitoring/administration/install-postgres-ai-monitoring-from-postgresai-console', to: '/docs/postgresai-howtos/install-postgres-ai-monitoring-from-postgresai-console' },
          { from: '/docs/monitoring/cli/postgresai-cli', to: '/docs/postgresai-howtos/postgresai-cli' },
          { from: '/docs/platform/how-to-install-mcp', to: '/docs/postgresai-howtos/how-to-install-mcp' },
          { from: '/docs/platform/how-to-work-with-issues', to: '/docs/postgresai-howtos/how-to-work-with-issues' },

          // Performance optimization redirects (moved from statistics to monitoring / other categories)
          { from: '/docs/postgres-howtos/performance-optimization/statistics', to: '/docs/postgres-howtos/performance-optimization/monitoring' },
          { from: '/docs/postgres-howtos/performance-optimization/statistics/index', to: '/docs/postgres-howtos/performance-optimization/monitoring' },
          { from: '/docs/postgres-howtos/performance-optimization/statistics/ad-hoc-monitoring', to: '/docs/postgres-howtos/performance-optimization/monitoring/ad-hoc-monitoring' },
          { from: '/docs/postgres-howtos/performance-optimization/statistics/how-to-monitor-transaction-id-wraparound-risks', to: '/docs/postgres-howtos/performance-optimization/monitoring/how-to-monitor-transaction-id-wraparound-risks' },
          { from: '/docs/postgres-howtos/performance-optimization/statistics/how-to-monitor-xmin-horizon', to: '/docs/postgres-howtos/performance-optimization/monitoring/how-to-monitor-xmin-horizon' },
          { from: '/docs/postgres-howtos/performance-optimization/statistics/how-to-troubleshoot-streaming-replication-lag', to: '/docs/postgres-howtos/advanced-topics/replication/how-to-troubleshoot-streaming-replication-lag' },
          { from: '/docs/postgres-howtos/performance-optimization/statistics/how-to-run-analyze', to: '/docs/postgres-howtos/database-administration/maintenance/how-to-run-analyze' },

          // DBLab how-tos redirects (moved from /docs/how-to-guides to /docs/dblab-howtos)
          { from: '/docs/how-to-guides', to: '/docs/dblab-howtos' },
          
          // Administration redirects
          { from: '/docs/how-to-guides/administration', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/administration/index', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/administration/add-disk-space-to-zfs-pool', to: '/docs/dblab-howtos/administration/add-disk-space-to-zfs-pool' },
          { from: '/docs/how-to-guides/administration/ci-observer-postgres-log-masking', to: '/docs/reference-guides/database-lab-engine-configuration-reference' },
          { from: '/docs/how-to-guides/administration/engine-manage', to: '/docs/dblab-howtos/administration/engine-manage' },
          { from: '/docs/how-to-guides/administration/engine-secure', to: '/docs/platform/security' },
          { from: '/docs/how-to-guides/administration/install-database-lab-with-terraform', to: '/docs/dblab-howtos/administration/install-dle-from-postgres-ai' },
          { from: '/docs/how-to-guides/administration/install-dle-from-aws-marketplace', to: '/docs/dblab-howtos/administration/install-dle-from-aws-marketplace' },
          { from: '/docs/how-to-guides/administration/install-dle-from-postgres-ai', to: '/docs/dblab-howtos/administration/install-dle-from-postgres-ai' },
          { from: '/docs/how-to-guides/administration/install-dle-manually', to: '/docs/dblab-howtos/administration/install-dle-manually' },
          { from: '/docs/how-to-guides/administration/joe-manage', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/administration/logical-full-refresh', to: '/docs/dblab-howtos/administration/logical-full-refresh' },
          { from: '/docs/how-to-guides/administration/postgresql-configuration', to: '/docs/dblab-howtos/administration/postgresql-configuration' },
          { from: '/docs/how-to-guides/administration/run-database-lab-on-mac', to: '/docs/dblab-howtos/administration/run-database-lab-on-mac' },
          
          // Data sources redirects
          { from: '/docs/how-to-guides/administration/data', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/administration/data/index', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/administration/data/custom', to: '/docs/dblab-howtos/administration/data/custom' },
          { from: '/docs/how-to-guides/administration/data/dump', to: '/docs/dblab-howtos/administration/data/dump' },
          { from: '/docs/how-to-guides/administration/data/pg_basebackup', to: '/docs/dblab-howtos/administration/data/pg_basebackup' },
          { from: '/docs/how-to-guides/administration/data/pgbackrest', to: '/docs/dblab-howtos/administration/data/pgbackrest' },
          { from: '/docs/how-to-guides/administration/data/rds', to: '/docs/dblab-howtos/administration/data/rds' },
          { from: '/docs/how-to-guides/administration/data/rsync', to: '/docs/dblab-howtos/administration/data/rsync' },
          { from: '/docs/how-to-guides/administration/data/wal-g', to: '/docs/dblab-howtos/administration/data/wal-g' },
          
          // CLI redirects
          { from: '/docs/how-to-guides/cli', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/cli/index', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/cli/cli-install-init', to: '/docs/dblab-howtos/cli/cli-install-init' },
          
          // Cloning redirects
          { from: '/docs/how-to-guides/cloning', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/cloning/index', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/cloning/clone-protection', to: '/docs/dblab-howtos/cloning/clone-protection' },
          { from: '/docs/how-to-guides/cloning/clone-upgrade', to: '/docs/dblab-howtos/cloning/clone-upgrade' },
          { from: '/docs/how-to-guides/cloning/connect-clone', to: '/docs/dblab-howtos/cloning/connect-clone' },
          { from: '/docs/how-to-guides/cloning/create-clone', to: '/docs/dblab-howtos/cloning/create-clone' },
          { from: '/docs/how-to-guides/cloning/destroy-clone', to: '/docs/dblab-howtos/cloning/destroy-clone' },
          { from: '/docs/how-to-guides/cloning/reset-clone', to: '/docs/dblab-howtos/cloning/reset-clone' },
          
          // Branching redirects
          { from: '/docs/how-to-guides/branching', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/branching/index', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/branching/create-branch', to: '/docs/dblab-howtos/branching/create-branch' },
          { from: '/docs/how-to-guides/branching/delete-branch', to: '/docs/dblab-howtos/branching/delete-branch' },
          
          // Snapshots redirects
          { from: '/docs/how-to-guides/snapshots', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/snapshots/index', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/snapshots/create-snapshot', to: '/docs/dblab-howtos/snapshots/create-snapshot' },
          { from: '/docs/how-to-guides/snapshots/delete-snapshot', to: '/docs/dblab-howtos/snapshots/delete-snapshot' },
          
          // Joe Bot redirects (superseded by pgai joe CLI)
          { from: '/docs/how-to-guides/joe-bot', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/joe-bot/index', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/joe-bot/count-rows', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/joe-bot/create-index', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/joe-bot/get-database-table-index-size', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/joe-bot/get-query-plan', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/joe-bot/query-activity-and-termination', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/joe-bot/reset-session', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/how-to-guides/joe-bot/sql-optimization-history', to: '/blog/20261211-sql-optimization-history-pgprism' },
          { from: '/docs/how-to-guides/joe-bot/visualize-query-plan', to: '/docs/postgresai-howtos/joe-cli' },

          // Platform redirects
          { from: '/docs/how-to-guides/platform', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/platform/index', to: '/docs/dblab-howtos' },
          { from: '/docs/how-to-guides/platform/audit-logs', to: '/docs/dblab-howtos/platform/audit-logs' },
          { from: '/docs/how-to-guides/platform/onboarding', to: '/docs/dblab-howtos/platform/start-using-platform' },
          { from: '/docs/how-to-guides/platform/start-using-platform', to: '/docs/dblab-howtos/platform/start-using-platform' },
          { from: '/docs/how-to-guides/platform/tokens', to: '/docs/dblab-howtos/platform/tokens' },
          
          // Existing redirects
          {
            to: '/docs/reference-guides/database-lab-engine-api-reference',
            from: '/docs/database-lab/api-reference',
          },
          {
            from: '/docs/database-lab/cli-reference',
            to: '/docs/reference-guides/dblab-client-cli-reference'
          },
          {
            from: '/docs/database-lab/components',
            to: '/docs/reference-guides/database-lab-engine-components'
          },
          {
            from: '/docs/database-lab/config-reference',
            to: '/docs/reference-guides/database-lab-engine-configuration-reference'
          },
          {
            from: '/docs/joe-bot/config-reference',
            to: '/docs/reference-guides/joe-bot-configuration-reference'
          },
          {
            from: '/docs/joe-bot/commands-reference',
            to: '/docs/reference-guides/joe-bot-commands-reference'
          },
          {
            from: '/docs/db-migration-checker/config-reference',
            to: '/docs/reference-guides/db-migration-checker-configuration-reference'
          },
          {
            to: '/blog/20220106-explain-analyze-needs-buffers-to-improve-the-postgres-query-optimization-process',
            from: '/blog/20220106-explain-analyze-needs-buffers-to-improve-postgres-query-optimization process',
          },
          { to: '/docs/dblab-howtos', from: '/docs/guides' },
          { from: '/docs/guides/administration', to: '/docs/dblab-howtos' },
          { from: '/docs/guides/data', to: '/docs/dblab-howtos' },
          { from: '/docs/guides/cli', to: '/docs/dblab-howtos' },
          { from: '/docs/guides/cloning', to: '/docs/dblab-howtos' },
          { from: '/docs/guides/joe-bot', to: '/docs/dblab-howtos' },
          { from: '/docs/guides/platform', to: '/docs/dblab-howtos' },
          { from: '/docs/tutorials/onboarding', to: '/docs/dblab-howtos/platform/start-using-platform' },
          { from: '/support', to: '/contact/' },
          {
            from: '/docs/how-to-guides/administration/machine-setup',
            to: '/docs/dblab-howtos/administration/install-dle-manually' 
          },
          {
            from: '/blog/20240127-postges-ai-bot',
            to: '/blog/20240127-postgres-ai-bot' 
          },
          {
            from: '/docs/db-migration-checker',
            to: '/docs/database-lab/db-migration-checker'
          },
          {
            from: '/blog/20250725-selft-driving-postgres',
            to: '/blog/20250725-self-driving-postgres'
          },

          // Pruned outdated DBLab and legacy Joe Bot docs
          { from: '/docs/all-features', to: '/pricing' },
          { from: '/docs/data-access', to: '/docs/database-lab' },
          { from: '/docs/data-recovery', to: '/docs/database-lab' },
          { from: '/docs/joe-bot/example', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/administration/engine-secure', to: '/docs/platform/security' },
          { from: '/docs/dblab-howtos/administration/ci-observer-postgres-log-masking', to: '/docs/reference-guides/database-lab-engine-configuration-reference' },
          { from: '/docs/dblab-howtos/administration/install-database-lab-with-terraform', to: '/docs/dblab-howtos/administration/install-dle-from-postgres-ai' },
          { from: '/docs/dblab-howtos/administration/joe-manage', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/platform/onboarding', to: '/docs/dblab-howtos/platform/start-using-platform' },
          { from: '/docs/dblab-howtos/joe-bot', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/joe-bot/count-rows', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/joe-bot/create-index', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/joe-bot/get-database-table-index-size', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/joe-bot/get-query-plan', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/joe-bot/query-activity-and-termination', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/joe-bot/reset-session', to: '/docs/postgresai-howtos/joe-cli' },
          { from: '/docs/dblab-howtos/joe-bot/sql-optimization-history', to: '/blog/20261211-sql-optimization-history-pgprism' },
          { from: '/docs/dblab-howtos/joe-bot/visualize-query-plan', to: '/docs/postgresai-howtos/joe-cli' }
        ],
      },
    ],
    [
      path.resolve(__dirname, 'plugins/dynamic-routes'),
      {
        // this is the options object passed to the plugin
        routes: [
          {
            // using Route schema from react-router
            path: '/universe',
            exact: false, // this is needed for sub-routes to match!
            component: path.resolve(__dirname, 'src/dynamicPages/universe'),
          },
          {
            path: '/universe/aws-postgres',
            exact: true,
            component: path.resolve(__dirname, 'src/dynamicPages/universe'),
          },
          {
            path: '/universe/connection-pooling',
            exact: true,
            component: path.resolve(__dirname, 'src/dynamicPages/universe'),
          },
          {
            path: '/universe/postgresql-cli',
            exact: true,
            component: path.resolve(__dirname, 'src/dynamicPages/universe'),
          },
          {
            path: '/universe/postgresql-in-containers',
            exact: true,
            component: path.resolve(__dirname, 'src/dynamicPages/universe'),
          },
          {
            path: '/universe/sql-query-micro-optimization',
            exact: true,
            component: path.resolve(__dirname, 'src/dynamicPages/universe'),
          },
          {
            path: '/chats/:chatId',
            exact: false,
            component: path.resolve(__dirname, 'src/dynamicPages/chats'),
          },

        ],
      },
    ],
    // Google Tag Manager disabled
    // Meta Pixel (Facebook) disabled
    path.resolve(__dirname, 'plugins/route-change'),
    // /compare and one page per file in src/data/compare/pages
    path.resolve(__dirname, 'plugins/compare-pages'),
    // /llms.txt and /llms-full.txt for AI agents (https://llmstxt.org)
    path.resolve(__dirname, 'plugins/llms-txt'),
  ],

  presets: [
    [
      '@docusaurus/preset-classic',
      {
        docs: {
          sidebarPath: require.resolve('./sidebars.js'),
          editUrl: 'https://gitlab.com/postgres-ai/docs/-/edit/master/',
          routeBasePath: '/docs/',
          sidebarCollapsible: true,
          sidebarCollapsed: true,
        },
        blog: {
          showReadingTime: true,
          // Count prose only: fenced code, collapsed <details> blocks, JSX components
          // (TldrTabs and its aiContext) and image alt text (markdown and alt="...") are not read linearly.
          // Back matter is not read either: everything from the first Method,
          // References, Acknowledgments, Sources or Appendix heading on, and
          // footnote definitions ([^id]: ...), which hold provenance.
          readingTime: ({content, defaultReadingTime}) =>
            defaultReadingTime({
              content: content
                .split(/^#{2,3} (?:Method|References|Acknowledg|Sources|Appendix)/m)[0]
                .replace(/^\[\^[^\]]+\]:.*$/gm, '')
                .replace(/```[\s\S]*?```/g, '')
                .replace(/<details>[\s\S]*?<\/details>/g, '')
                .replace(/^<[A-Z][A-Za-z]*[\s\S]*?\/>$/gm, '')
                .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
                .replace(/\balt="[^"]*"/g, '')
                // Link targets and HTML tags are not read: keep link text only.
                .replace(/\]\([^)]*\)/g, ']')
                .replace(/https?:\/\/\S+/g, '')
                .replace(/<\/?[A-Za-z][^>]*>/g, ''),
            }),
          editUrl: 'https://gitlab.com/postgres-ai/docs/-/edit/master/',
          // Print/PDF only: "[n]" after each link and a "Links" list with
          // the full URLs at the end of the post (src/css/print-link-refs.css).
          // Canonical host, not URL: a preview build must not print its own host.
          remarkPlugins: [[require('./plugins/print-link-refs'), {siteUrl: 'https://postgres.ai'}]],
          path: 'blog',
          onInlineTags: 'ignore',
          routeBasePath: 'blog',
          postsPerPage: 10,
          blogSidebarTitle: 'Categories',
          blogSidebarCount: 5, // Recent posts for the "Latest" list in src/theme/BlogSidebar/Desktop
          blogTagsListComponent: '@theme/BlogTagsListPage',
          blogTagsPostsComponent: '@theme/BlogTagsPostsPage',
          feedOptions: {
            type: 'all',
            title: 'PostgresAI Blog',
            description:
              'PostgreSQL engineering, performance, health analysis, and AI-assisted database workflows',
            copyright: SITE_NAME,
            language: 'en',
            createFeedItems: async ({
              blogPosts,
              siteConfig,
              outDir,
              defaultCreateFeedItems,
            }) => {
              const { buildFeedItemPreview } = require('./src/utils/rssFeed');
              const recentPosts = blogPosts.slice(0, 20);
              const items = await defaultCreateFeedItems({
                blogPosts: recentPosts,
                siteConfig,
                outDir,
              });
              return items.map((item, idx) =>
                buildFeedItemPreview({
                  item,
                  blogPost: recentPosts[idx],
                  siteUrl: siteConfig.url,
                }),
              );
            },
          },
        },
        theme: {
          customCss: [
            require.resolve('./src/css/custom.css'),
            require.resolve('./src/css/print-link-refs.css'),
            require.resolve('./src/css/blog-tables.css'),
            require.resolve('./src/css/blog-layout.css'),
          ],
        },
        sitemap: {
          // Tag listings, blog pagination and search only dilute the sitemap.
          ignorePatterns: ['/blog/tags/**', '/docs/tags/**', '/blog/page/**', '/search', '/chats/:chatId', '/console', '/signin', '/bot/signupForm/**'],
          lastmod: 'date',
          createSitemapItems: require('./plugins/sitemap-lastmod').createSitemapItems,
        },
        pages: {
          exclude: [
            '**/_*.{js,jsx,ts,tsx,md,mdx}',
            '**/*.test.{js,ts}',
            '**/__tests__/**',
            '**/console',
            '**/bot/signupForm/**',
          ],
        },
      },
    ],
  ],
}
