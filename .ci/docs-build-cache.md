# Docs image build caching

All image jobs use BuildKit and export inline cache metadata. `--cache-from`
imports that metadata directly from the registry; an explicit `docker pull`
would download and unpack the entire previous image before cache selection,
including obsolete generated pages. Missing cache tags permit a cold build.

Review builds import both the existing branch image and the shared review cache.
This keeps a branch's reusable layers available when a different MR overwrites
the shared tag. Neither cache is trusted as a finished site: BuildKit checks
source inputs and build arguments, including the environment URL, normally.

Keep image publication tags and deployment behavior unchanged. Do not remove
pages, plugins, search, redirects, feeds, or validation checks for speed. Cache
changes should not require changing the Docusaurus build or runtime server.

When benchmarking, distinguish an unchanged-image cache hit from a content
edit that actually runs the site compiler, and report build-and-push separately
from deployment time. Inspect the trace for cache hits and compilation steps.

Docker 27 review and main-staging jobs publish all existing tags directly with
`docker buildx build --push`. Production retains its Docker 20 build/push path.

The image build runs the existing xmllint/jq checks on generated RSS, Atom and
JSON feeds before it can publish. This replaces the standalone branch-only,
allow-failure feed job, not its checks. MR images now receive the same checks,
and invalid or missing feeds fail the build. For local validation, the script
still builds by default; `--skip-build` validates existing `build/` files.

To verify the validation gate, test valid generated feeds, malformed RSS/Atom XML,
malformed JSON, and a missing feed. The latter cases must return a nonzero exit
status; run these checks on temporary copies, never alter published output.
When timing this path, report the first validator-tools installation separately
from subsequent builds with that layer cached. Change a tracked build-context
file to force compilation; retrying an identical commit only measures a cache hit.

## Build memory

The Docker compilation step caps Rayon and Tokio pools at two workers, Git
metadata subprocesses at four, and page-render concurrency at four. These
build-only settings prevent parallel work from scaling with the shared runner's
CPU count independently of its available memory. They apply inside BuildKit
for review, staging, and production images; setting them only on the outer CI
job would not pass them into `docker build`.

Compiler pool settings: https://rspack.dev/guide/diagnostics/profile#working-thread-pool-size

Keep feed validation and all site content enabled. Validate changes with a cold
compilation in the MR pipeline, not only a Docker layer cache hit.

## Sitemap dates and production notifications

Before a local Docker build, run `node scripts/sitemap-source-dates.js` from a
full-history checkout (`git fetch --unshallow` if needed). `do.sh run_local`
and the three CI image jobs do this automatically. Regenerate the map after
switching branches or committing content. The ignored `.sitemap-source-dates.json`
reaches Docker with the source copy; `.git` stays excluded and dependency layers
remain reusable. Without git or a map, unknown dates are omitted, never replaced
with build time; the image validation gate requires real docs/blog dates.

Docker validates the sitemap as well as the feeds. For a full canonical URL-set
comparison, pass a baseline sitemap to `node scripts/validate-sitemap.js <file>`.

Production deployment now waits up to 600 seconds for a healthy Kubernetes
rollout; a failed rollout fails the deploy job. Only after that job succeeds,
`indexnow_production` reads the live production sitemap in pinned Bun and submits
it, with a 90-second whole-command timeout. Submission failure is visible but
nonblocking. `indexnow_dry_run` tests the same runtime/live-read path on applicable
MRs with `--dry-run`; review and staging deployments never submit URLs.
