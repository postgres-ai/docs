---
title: PostgresAI Platform security
sidebar_label: Security
description: Architecture, data isolation, network access, data sent to the Platform, SOC 2 Type 2 compliance, and incident response for PostgresAI Platform, monitoring, and DBLab Engine.
keywords:
  - "PostgresAI security"
  - "DBLab Engine security"
  - "PostgresAI SOC 2"
  - "zero-egress PII isolation"
  - "Postgres monitoring security"
---

PostgresAI monitoring and DBLab Engine run either self-hosted in your own cloud or on-premises network, or hosted by PostgresAI in PostgresAI Cloud. The PostgresAI Console runs as the control and metadata plane.

## Architecture and data isolation

- **Self-hosted components:** When you run PostgresAI monitoring or DBLab Engine inside your own cloud or on-premises network, PostgresAI cannot connect directly to your production databases, read table rows, or SSH into your hosts. When DBLab Engine or Joe is connected to the Console, the Console sends control requests and Joe commands to that endpoint. Joe `exec` commands can change clone data. Treat DBLab hosts that hold production copies with the same firewall and access controls you apply to production.
- **Hosted by PostgresAI (PostgresAI Cloud):** When you choose hosted monitoring, a PostgresAI-operated VM connects to your Postgres instance with a read-only monitoring role (over TLS or AWS PrivateLink) and collects metadata only; it never reads table rows or query parameter values. When you deploy DBLab Engine and Joe in PostgresAI Cloud (`pgai dblab deploy`), the hosted DBLab VM holds a full copy of the database data inside a dedicated instance.

PostgresAI monitoring with the optional [`instance-jobs`](/docs/monitoring/advanced/architecture#instance-jobs--outbound-collection-channel-optional) container uses only outbound HTTPS. This channel is off by default, and PostgresAI must also enable it on the Platform side. A DBLab Engine or Joe instance connected to the Console needs an HTTPS endpoint that the Console can reach, or a tunnel. Do not open this endpoint to the world.

## What leaves your infrastructure

- **PostgresAI monitoring:** The monitoring role has read-only access to Postgres metadata only: system statistics, wait events, object sizes, and normalized query text. It never reads table rows. It does not read query parameter values, with [one exception](/docs/monitoring/#data-privacy-metadata-only): the `pgai checkup` health check includes the first 500 characters of the query that holds the xmin horizon, as written, so it can contain literal values. To disable it, set `postgresai.capture_query_preview = off`. See [Monitoring security](/docs/monitoring/advanced/security) and [Monitoring telemetry](/docs/monitoring/advanced/telemetry) for credential isolation, VictoriaMetrics auth, and exact payloads.
- **DBLab Engine:** Control requests (such as creating, resetting, or destroying clones) do not expose table data to the Platform. Users connect to Postgres clones inside your network (or via the hosted instance's SSH tunnel), and PostgresAI never stores clone passwords. For zero-trust access to self-hosted DBLab APIs and clones, use private networking, SSH port forwarding, or [Teleport integration](/docs/dblab-howtos/administration/teleport-integration).
- **Observed sessions (DB Migration Checker, CI Observer):** DBLab Engine sends the Postgres logs and artifacts of observed clone sessions to the Platform. Log messages can contain query literals and data values. [`observer.replacementRules`](/docs/reference-guides/database-lab-engine-configuration-reference#section-observer-ci-observer-configuration) masks matching text in selected fields of the PostgreSQL CSV log before upload. DBLab uploads artifacts separately, and artifacts such as `log_errors` can still contain original values.
- **Zero-egress PII isolation:** To keep sensitive rows off developer and CI clones, mask PII before DBLab creates the snapshot. An anonymized dump keeps original values off the DBLab host. In-place masking leaves old row versions on disk until you rebuild the tables and planner statistics, and WAL files can still hold earlier values. See [Data masking and obfuscation](/docs/database-lab/masking).
- **Query analysis (`pgai joe`):** Joe returns `EXPLAIN` plans and metadata instead of table rows. Error messages and actual row counts can still reveal values indirectly. Avoid putting sensitive literal values in queries if Console history is enabled, and use [audit logs](/docs/dblab-howtos/platform/audit-logs) to review team activity.

## Compliance and subprocessors

The PostgresAI Platform has completed a SOC 2 Type 2 examination for the Security and Availability Trust Services Criteria, performed by Sensiba LLP.

- Download the public SOC 3 report or request the SOC 2 Type 2 report under NDA on the [Security and compliance](/security) page.
- Review the current list of [third-party subprocessors](/docs/platform/service-providers).
- Data in transit is encrypted with TLS, and Platform volumes holding customer metadata are encrypted at rest.

## Vulnerability reporting and incident response

If you find a security issue or have an urgent security question, email [security@postgres.ai](mailto:security@postgres.ai).

When the engineer on call receives an incident report, we triage it, register the incident, assign a severity level, and check whether customer data is at risk. For any severe incident that risks customer data, we notify affected customers within 24 hours with:

- The date and time of the incident
- Scope and current status
- Affected data
- The mitigation plan
- Direct contacts for follow-up
