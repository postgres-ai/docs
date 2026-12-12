---
author: "Nikolay Samokhvalov"
linktitle: "Database Lab Engine for AWS Marketplace. Fast, fixed-cost branching for your Postgres is just a step away"
title: "Database Lab Engine for AWS Marketplace. Fast, fixed-cost branching for your Postgres is just a step away"
date: 2022-07-03 23:59:00
publishDate: 2022-07-03 23:59:00
description: "Database Lab Engine for AWS Marketplace provides fast, fixed-cost branching for your Postgres databases with instant provisioning."
weight: 0
image: /assets/thumbnails/20220703-dle-in-aws-marketplace-2.png
tags:
  - Product announcements
  - Database Lab Engine
  - AWS Marketplace
---

import { BlogFooter } from '@site/src/components/BlogFooter'
import { nik } from '@site/src/config/authors'

I'm very pleased to announce the very first preview version of [Database Lab Engine (DLE) for AWS Marketplace](https://aws.amazon.com/marketplace/pp/prodview-wlmm2satykuec). If you're using AWS, this is the fastest way to have powerful database branching for any database, including RDS and RDS Aurora. But not only RDS: any Postgres and Postgres-compatible database is supported as a source for DLE.

Now, for a fixed price (paying just for one EC2 instance and an EBS volume), you can have dozens of DB clones being provisioned in seconds and delivering independent databases for your Git branches, CI/CD pipelines, as well as manual optimization and testing activities.

<!--truncate-->

Achieving the lowest entry barrier for the new DLE users remains to be one of our primary goals. In addition to the tutorials (we have several, including [one for the RDS users](https://postgres.ai/docs/tutorials/database-lab-tutorial-amazon-rds)) and [Terraform module template for DLE](https://gitlab.com/postgres-ai/terraform-postgres-ai-database-lab), we now offer a way to install DLE on AWS only using a web browser.

## What's included:

1. DLE (same as Community Edition; the latest minor versions of DLE are available)
2. Automated data provisioning at the logical level from live Postgres database (can be any Postgres, version 9.6 or newer)
3. Automated refresh using two or more snapshots, using one EBS volume (of a bigger size), with configurable full refresh schedule
4. Full refresh schedule can be defined when DLE instance is created
5. UI, CLI, and API to work with any number of thin clones – as usual
6. Optional generation of certificates and access to UI and API via HTTPS (via Envoy proxy), as well as access to the Postgres clones created by DLE users
7. Guaranteed support via [one of the available channels](https://postgres.ai/contact)

## What's not yet included in this "preview" version:

1. Physical mode (for those who manage Postgres themselves)
2. Many advanced DLE configuration options are not available in AWS Marketplace / CloudFormation interface; however, they can still be adjusted once the instance is created

To start, please read the documentation: ["How to install DLE from the AWS Marketplace"](/docs/dblab-howtos/administration/install-dle-from-aws-marketplace).

[![pgTrue fact-check](https://pgtrue.postgres.ai/badge/01a25456-d585-7cea-b3af-26d795917fb3/radar.svg?v=13)](https://pgtrue.postgres.ai/shared/brief/01a25456-d585-7cea-b3af-26d795917fb3)

<BlogFooter author={nik} />
