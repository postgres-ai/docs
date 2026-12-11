const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const plans = require('../src/data/dblabCloudPlans.json');
const pricingPagePath = path.join(__dirname, '..', 'src', 'pages', 'pricing', 'index.tsx');
const pricingPageSource = fs.readFileSync(pricingPagePath, 'utf8');

test('DBLab Cloud self-serve tiers use crisp vCPU/GiB labels and match locked-in Hetzner pricing', () => {
  assert.equal(plans.storagePricePerGibMonth, 0.15);
  assert.equal(plans.storageUnit, 'GiB');
  assert.equal(plans.exampleStorageGib, 100);
  assert.equal(plans.tiers.length, 3);

  const expected = [
    { id: '2vcpu-8gib', name: '2 vCPU / 8 GiB', vcpus: 2, ramGib: 8, computePriceMonthly: 49, exampleTotalMonthly: 64 },
    { id: '4vcpu-16gib', name: '4 vCPU / 16 GiB', vcpus: 4, ramGib: 16, computePriceMonthly: 99, exampleTotalMonthly: 114 },
    { id: '8vcpu-32gib', name: '8 vCPU / 32 GiB', vcpus: 8, ramGib: 32, computePriceMonthly: 199, exampleTotalMonthly: 214 },
  ];

  for (let i = 0; i < expected.length; i += 1) {
    const actual = plans.tiers[i];
    const exp = expected[i];
    assert.equal(actual.id, exp.id);
    assert.equal(actual.name, exp.name);
    assert.equal(actual.vcpus, exp.vcpus);
    assert.equal(actual.ramGib, exp.ramGib);
    assert.equal(actual.computePriceMonthly, exp.computePriceMonthly);
    assert.equal(actual.exampleTotalMonthly, exp.exampleTotalMonthly);
    assert.equal(
      actual.computePriceMonthly + plans.exampleStorageGib * plans.storagePricePerGibMonth,
      actual.exampleTotalMonthly,
      `example total mismatch for ${actual.name}`,
    );
    assert.ok(Array.isArray(actual.features) && actual.features.length >= 3);
  }
});

test('DBLab Cloud tiers omit Small/Medium/Large labels and show scaling beyond 8 vCPU', () => {
  const jsonText = JSON.stringify(plans);
  assert.doesNotMatch(jsonText, /\b(Small|Medium|Large)\b/);
  assert.match(jsonText, /16 vCPU \/ 64 GiB/);
  assert.match(jsonText, /32 vCPU \/ 128 GiB/);

  const start = pricingPageSource.indexOf('{/* DBLab Cloud Section */}');
  const end = pricingPageSource.indexOf('{/* Trusted By Section */}');
  assert.ok(start !== -1 && end > start, 'DBLab Cloud section markers not found');
  const section = pricingPageSource.slice(start, end);
  assert.doesNotMatch(section, /\b(Small|Medium|Large)\b/);
  assert.match(section, /16 vCPU \/ 64/);
});

test('DBLab Cloud Enterprise covers larger sizes, AWS, GCP, PrivateLink, and BYOC', () => {
  assert.equal(plans.enterprise.priceLabel, 'Contact us');
  assert.match(plans.enterprise.spec, /16\+ vCPU/);
  assert.match(plans.enterprise.spec, /AWS/);
  assert.match(plans.enterprise.spec, /GCP/);
  assert.match(plans.enterprise.spec, /PrivateLink/);
  assert.match(plans.enterprise.spec, /BYOC/);
  assert.equal(plans.enterprise.ctaLink, 'mailto:sales@postgres.ai');
});

test('pricing page replaces legacy DBLab SE copy and keeps DBLab Cloud pricing expanded', () => {
  assert.match(pricingPageSource, /import dblabCloudPlans from '\.\.\/\.\.\/data\/dblabCloudPlans\.json'/);
  assert.match(pricingPageSource, /id="dblab-pricing"/);
  assert.match(pricingPageSource, /git worktree/);
  assert.doesNotMatch(pricingPageSource, /isDblabPricingExpanded/);
  assert.doesNotMatch(pricingPageSource, /dle_se_price_hourly/);
  assert.doesNotMatch(pricingPageSource, /DBLab SE/);
  assert.doesNotMatch(pricingPageSource, /Set up in 3 minutes/);
  assert.doesNotMatch(pricingPageSource, /2000 GiB/);
});

test('DBLab Cloud section contains zero em-dashes', () => {
  const start = pricingPageSource.indexOf('{/* DBLab Cloud Section */}');
  const end = pricingPageSource.indexOf('{/* Trusted By Section */}');
  assert.ok(start !== -1 && end > start, 'DBLab Cloud section markers not found');
  const section = pricingPageSource.slice(start, end);
  assert.equal(section.includes('\u2014'), false, 'Found em-dash in DBLab Cloud section');
  const jsonText = JSON.stringify(plans);
  assert.equal(jsonText.includes('\u2014'), false, 'Found em-dash in dblabCloudPlans.json');
});
