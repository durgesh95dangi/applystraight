import assert from "node:assert/strict";
import { test } from "node:test";
import type { CustomerJobDetail } from "../../src/shared/customer-completion.ts";
import {
  deadlinePassed,
  jobSummary,
  visaAnswer,
} from "../../src/shared/job-summary.ts";
import { parseDeadline } from "./job-detail.ts";

// The words are from real job posts (names left out).
test("the visa line: a clear yes, a clear no, and nothing in between", () => {
  const cases: Array<[ReturnType<typeof visaAnswer>, string]> = [
    ["yes", "Compensation & Benefits. Visa sponsorship is available."],
    ["yes", "Visa sponsorship: Yes, we sponsor visas."],
    ["no", "We are not able to sponsor visas for this position."],
    ["no", "Visa sponsorship is not available for this role."],
    ["no", "UK visa sponsorship is unavailable for this role."],
    ["no", "This role is not eligible for visa sponsorship."],
    ["no", "We are unable to provide a work permit for this position"],
    [
      "no",
      "Must be authorized to work in the United States without sponsorship.",
    ],
    [
      "mentioned",
      "We do sponsor visas! However, we aren't able to successfully sponsor visas for every role and every candidate.",
    ],
    [
      "mentioned",
      "Visa sponsorship: We sponsor visas on a case-by-case basis.",
    ],
    ["mentioned", "Will you now or in the future require visa sponsorship?"],
    ["unsaid", "Health and vision benefits. Employer-sponsored 401(k)."],
    ["unsaid", "Build trust with executive sponsors and stakeholders."],
    [
      "unsaid",
      "Authorization to receive software controlled under U.S. export laws without sponsorship for an export license.",
    ],
    ["unsaid", "We do not discriminate by citizenship or immigration status."],
    ["unsaid", ""],
  ];
  for (const [expected, text] of cases)
    assert.equal(visaAnswer(text), expected, text);
});

test("a company's last day to apply", () => {
  assert.equal(
    parseDeadline("2027-01-04 22:59:59 UTC"),
    "2027-01-04T22:59:59.000Z",
  );
  assert.equal(
    parseDeadline("2027-01-04T23:59:00-05:00"),
    "2027-01-05T04:59:00.000Z",
  );
  for (const nothing of [null, undefined, "", "soon", 5])
    assert.equal(parseDeadline(nothing), null);
  assert.equal(
    deadlinePassed({ application_deadline: "2020-01-01T00:00:00.000Z" }),
    true,
  );
  assert.equal(
    deadlinePassed({ application_deadline: "2999-01-01T00:00:00.000Z" }),
    false,
  );
  assert.equal(deadlinePassed({ application_deadline: null }), false);
});

test("the summary has every line, also when the company says little", () => {
  const job = {
    title: "Designer",
    company_name: "Example",
    salary_ranges: [],
    locations: [],
    workplace_type: "unknown",
    remote_eligibility: "unknown",
    remote_eligible_countries: [],
    remote_eligible_regions: [],
    seniority_level: "unknown",
    description_text: "Design things.",
    source_published_at: "2026-12-01T00:00:00.000Z",
    discovered_at: "2026-12-02T00:00:00.000Z",
    last_checked_at: "2026-12-25T00:00:00.000Z",
    application_deadline: null,
  } as unknown as CustomerJobDetail;
  const terms = jobSummary(job).map((row) => row.term);
  assert.deepEqual(terms, [
    "Pay",
    "Where",
    "Visa",
    "Level",
    "Posted",
    "Freshness",
  ]);
  for (const row of jobSummary(job)) {
    assert.ok(row.value.trim(), row.term);
    assert.doesNotMatch(row.value, /unknown|null|undefined|NaN/, row.term);
  }
  const more = jobSummary({
    ...job,
    source_published_at: null,
    application_deadline: "2027-01-04T22:59:59.000Z",
  }).map((row) => row.term);
  assert.ok(!more.includes("Posted"));
  assert.ok(more.includes("Apply by"));
});
