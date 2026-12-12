# pgprism (vendored)

Apache-2.0-licensed pgprism (main after 0.1.0-beta.3), built from
https://github.com/NikolayS/pgprism/commit/162877fd91e1ebcbb79d0cda0a53198efe0ec17a
(the same build is served at https://pgprism.dev/dist/).

No npm release was available at integration time. Keep this pinned, local bundle
so rendering requires no third-party script fetch or plan upload.

To update: check out the desired upstream commit, run `npm ci --ignore-scripts`
and `npm run build`, copy `dist/pgprism.js` to `pgprism.mjs`, all `dist/**/*.d.ts`
to `types/` (preserving paths), and `LICENSE`. Update this commit reference.
The bundle is generated; do not edit it directly.
