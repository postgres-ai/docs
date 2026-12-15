const {test, mock} = require('bun:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');
mock.module(path.join(__dirname, '../src/components/ProductBridgeCard/styles.module.css'), () => ({default:{}}));
const {default: Card} = require('../src/components/ProductBridgeCard/index.tsx');
const read = file => fs.readFileSync(path.join(__dirname,'..',file),'utf8');
test('semantic card renders a title, description and linked list without a button wrapper', () => {
 const html=renderToStaticMarkup(React.createElement(Card,{title:'Test safely',links:[{href:'/pricing',label:'Pricing'}]},React.createElement('p',null,'Use thin clones.')));
 assert.match(html, /<aside[^>]*aria-label="Test safely"/);
 assert.match(html, /<h3[^>]*>Test safely<\/h3>/);
 assert.match(html, /<p[^>]*>Use thin clones.<\/p>/);
 assert.match(html, /<ul[^>]*><li><a href="\/pricing">Pricing<\/a><\/li><\/ul>/);
 assert(!html.includes('<button')); assert(!/<p[^>]*>\s*<p/.test(html));
});
test('neutral four-sided border, wrap-safe actions and no accent stripes', () => {
 const css=read('src/components/ProductBridgeCard/styles.module.css');
 assert.match(css,/border: 1px solid var\(--ifm-color-emphasis-300\)/);
 assert.match(css,/border-radius: 8px/);assert.match(css,/background: var\(--ifm-color-emphasis-100\)/);
 assert(!/border-(left|right|top|bottom|inline|block)/.test(css));assert.match(css,/flex-wrap: wrap/);
});
test("blog/20261105-uuidv4-vs-uuidv7.md has one topic-matched bridge with expected links", () => {
 const source=read("blog/20261105-uuidv4-vs-uuidv7.md"); const cards=source.match(/<ProductBridgeCard[\s\S]*?<\/ProductBridgeCard>/g); assert.equal(cards?.length,1);
 assert(!cards[0].includes("\u2014"));
 assert(cards[0].includes("/docs/monitoring/cliffs-and-walls"));
 assert(cards[0].includes("https://console.postgres.ai/addorg"));
 assert(cards[0].includes("/products/dblab-forge"));
 const links=JSON.parse(cards[0].match(/links=\{(\[[\s\S]*?\])\}/)[1].replace(/,\s*]/, ']')); const html=renderToStaticMarkup(React.createElement(Card,{title:"Find index and WAL cliffs",links},"Track index and WAL pressure with Cliffs & Walls before throughput drops, then test changes with DBLab Forge.")); assert(html.includes("<aside"));
});
test("blog/20261028-dump-restore-now-what.md has one topic-matched bridge with expected links", () => {
 const source=read("blog/20261028-dump-restore-now-what.md"); const cards=source.match(/<ProductBridgeCard[\s\S]*?<\/ProductBridgeCard>/g); assert.equal(cards?.length,1);
 assert(!cards[0].includes("\u2014"));
 assert(cards[0].includes("/blog/20261211-dblab-5-and-dblab-cloud"));
 assert(cards[0].includes("/products/dblab_engine"));
 assert(cards[0].includes("/tools/explain"));
 assert(cards[0].includes("https://console.postgres.ai/addorg"));
 const links=JSON.parse(cards[0].match(/links=\{(\[[\s\S]*?\])\}/)[1].replace(/,\s*]/, ']')); const html=renderToStaticMarkup(React.createElement(Card,{title:"Test what changed after restore",links},"Use DBLab 5 instant thin clones to test restored data, check heap-fetches and row-misestimate findings with EXPLAIN, and monitor the result.")); assert(html.includes("<aside"));
});
test("blog/20261103-what-postgres-is-waiting-for.mdx has one topic-matched bridge with expected links", () => {
 const source=read("blog/20261103-what-postgres-is-waiting-for.mdx"); const cards=source.match(/<ProductBridgeCard[\s\S]*?<\/ProductBridgeCard>/g); assert.equal(cards?.length,1);
 assert(!cards[0].includes("\u2014"));
 assert(cards[0].includes("/blog/20261207-pg-ash-2-0"));
 assert(cards[0].includes("https://console.postgres.ai/addorg"));
 assert(cards[0].includes("/supabase"));
 const links=JSON.parse(cards[0].match(/links=\{(\[[\s\S]*?\])\}/)[1].replace(/,\s*]/, ']')); const html=renderToStaticMarkup(React.createElement(Card,{title:"Turn wait events into a diagnosis",links},"Use pg_ash 2.0 and PostgresAI Monitoring to keep wait-event history and connect Supabase through 1-click OAuth.")); assert(html.includes("<aside"));
});
test("blog/20261207-pg19-repack-concurrently.md has one topic-matched bridge with expected links", () => {
 const source=read("blog/20261207-pg19-repack-concurrently.md"); const cards=source.match(/<ProductBridgeCard[\s\S]*?<\/ProductBridgeCard>/g); assert.equal(cards?.length,1);
 assert(!cards[0].includes("\u2014"));
 assert(cards[0].includes("/docs/monitoring/cliffs-and-walls"));
 assert(cards[0].includes("https://console.postgres.ai/addorg"));
 assert(cards[0].includes("/products/dblab_engine"));
 assert(cards[0].includes("/products/dblab-forge"));
 const links=JSON.parse(cards[0].match(/links=\{(\[[\s\S]*?\])\}/)[1].replace(/,\s*]/, ']')); const html=renderToStaticMarkup(React.createElement(Card,{title:"Rehearse repack and track its limits",links},"Use thin clones to rehearse repack, track bloat and lock waits with Cliffs & Walls, and test workload limits with DBLab Forge.")); assert(html.includes("<aside"));
});
test("blog/20261118-hidden-costs-of-create-temp-table.md has one topic-matched bridge with expected links", () => {
 const source=read("blog/20261118-hidden-costs-of-create-temp-table.md"); const cards=source.match(/<ProductBridgeCard[\s\S]*?<\/ProductBridgeCard>/g); assert.equal(cards?.length,1);
 assert(!cards[0].includes("\u2014"));
 assert(cards[0].includes("/docs/monitoring/cliffs-and-walls"));
 assert(cards[0].includes("https://console.postgres.ai/addorg"));
 assert(cards[0].includes("/products/dblab-forge"));
 const links=JSON.parse(cards[0].match(/links=\{(\[[\s\S]*?\])\}/)[1].replace(/,\s*]/, ']')); const html=renderToStaticMarkup(React.createElement(Card,{title:"Track the cost of temp-table churn",links},"Track catalog bloat and LWLock:SInvalWrite / LockManager pressure with Cliffs & Walls, then test workload changes with DBLab Forge.")); assert(html.includes("<aside"));
});
test("docs/postgres-howtos/database-administration/backup-recovery/how-to-speed-up-pg-dump.md has one topic-matched bridge with expected links", () => {
 const source=read("docs/postgres-howtos/database-administration/backup-recovery/how-to-speed-up-pg-dump.md"); const cards=source.match(/<ProductBridgeCard[\s\S]*?<\/ProductBridgeCard>/g); assert.equal(cards?.length,1);
 assert(!cards[0].includes("\u2014"));
 assert(cards[0].includes("/products/dblab_engine"));
 assert(cards[0].includes("/pricing#dblab-pricing"));
 assert(cards[0].includes("https://console.postgres.ai/addorg"));
 const links=JSON.parse(cards[0].match(/links=\{(\[[\s\S]*?\])\}/)[1].replace(/,\s*]/, ']')); const html=renderToStaticMarkup(React.createElement(Card,{title:"Use thin clones for repeated tests",links},"After initial seeding, use DBLab 5 instant thin clones instead of repeated dumps, with DBLab Cloud from $49/mo + $0.15/GiB/mo of provisioned storage.")); assert(html.includes("<aside"));
});
test("src/pages/products/how-it-works.md has one topic-matched bridge with expected links", () => {
 const source=read("src/pages/products/how-it-works.md"); const cards=source.match(/<ProductBridgeCard[\s\S]*?<\/ProductBridgeCard>/g); assert.equal(cards?.length,1);
 assert(!cards[0].includes("\u2014"));
 assert(cards[0].includes("https://console.postgres.ai/"));
 assert(cards[0].includes("/pricing#dblab-pricing"));
 assert(cards[0].includes("/blog/20261211-dblab-5-and-dblab-cloud"));
 assert(cards[0].includes("/supabase"));
 assert(cards[0].includes("/products/monitoring"));
 const links=JSON.parse(cards[0].match(/links=\{(\[[\s\S]*?\])\}/)[1].replace(/,\s*]/, ']')); const html=renderToStaticMarkup(React.createElement(Card,{title:"DBLab 5 (beta) and DBLab Cloud",links},"DBLab Cloud starts at $49/mo + $0.15/GiB/mo of provisioned storage, with zero-copy branching, Savepoints & Rewind, and continuous CDC with in-flight masking.")); assert(html.includes("<aside"));
});
