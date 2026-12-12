---
author: 'Nikolay Samokhvalov'
date: 2020-05-23 21:19:00
linktitle: 'plan-exporter: visualize PostgreSQL EXPLAIN data right from psql'
title: 'plan-exporter: visualize PostgreSQL EXPLAIN data right from psql'
description: No more headache with copy-pasting huge plans from psql to explain.dalibo.com and explain.depesz.com
weight: 0
image: /assets/plan-exporter2.png
tags:
  - Product announcements
  - psql
  - EXPLAIN
  - visualization
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

If you love and use psql (like I do), you're equipped with a lot of power. However, when you want to visualize execution plans — using such services as good old [explain.depesz.com](https://explain.depesz.com) or modern [explain.dalibo.com](https://explain.dalibo.com) — you need to deal with inconvenient copy-pasting.

To solve this problem, my colleague Artyom Kartasov has developed a small utility called [plan-exporter](https://github.com/agneum/plan-exporter). It allows sending EXPLAIN data with minimal efforts:

<iframe
  width="560"
  height="315"
  src="https://www.youtube.com/embed/8H-Gu-bt5AU"
  frameborder="0"
  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
  allowfullscreen
></iframe>

<!--truncate-->

<aside className="article-corrections" aria-label="Article corrections">
<details>
<summary>1 correction made on <time dateTime="2026-12-08">2026-12-08</time></summary>

<p className="article-corrections-topic">Startup \o pipe in ~/.psqlrc overrides psql -o output files</p>
<div className="article-corrections-pair">
<div className="article-corrections-removed">

**− Removed**

Recommended appending `\o | plan-exporter --target=dalibo` unconditionally to `~/.psqlrc` without warning about non-interactive `psql -o` runs.

</div>
<div className="article-corrections-added">

**+ Added**

Added a safety warning: `psql` processes `-o` before reading `~/.psqlrc`, so an unconditional `\o | ...` in `~/.psqlrc` closes the `-o` file and redirects output to the pipe, leaving batch output files empty even when queries succeed. Pass `psql -X` for batch exports using `-o`, or enable `\o | plan-exporter` only in interactive sessions.

</div>
</div>

Verified against PostgreSQL 12.3 `psql` source (`src/bin/psql/startup.c`, `src/bin/psql/common.c`) and the [pgTrue audit](https://pgtrue.postgres.ai/shared/brief/01a25482-def8-74e1-bd7d-8ba28f3cdaff).

</details>
</aside>

To enable plan-exporter you need to use `\o` with a pipe:

```
\o | plan-exporter
```

After this, psql will start mirroring the output to plan-exporter. When plan-exporter sees the EXPLAIN data, it suggests you sending it to a visualization service.

Both services mentioned above are supported and can be chosen using `--target` option. The default is explain.depesz.com.

To reset, just use `\o` command without parameters -- and `plan-exporter` will stop receiving the data. If you want it enabled automatically in interactive `psql` sessions, you can add it to `~/.psqlrc`:

```bash
echo '\o | plan-exporter --target=dalibo' >> ~/.psqlrc
```

**Important caveat:** `psql` opens any `-o <file>` output file *before* reading `~/.psqlrc`. Putting `\o | plan-exporter ...` unconditionally in `~/.psqlrc` will close the `-o` file and redirect output to the pipe instead, so batch commands like `psql -o report.txt -f query.sql` can exit with status 0 while leaving `report.txt` empty. Always pass `psql -X` (skip `~/.psqlrc`) in batch scripts and exports that depend on `-o`, or run `\o | plan-exporter` manually only in interactive sessions.

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25482-def8-74e1-bd7d-8ba28f3cdaff/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25482-def8-74e1-bd7d-8ba28f3cdaff)

<BlogFooter author={nik} />
