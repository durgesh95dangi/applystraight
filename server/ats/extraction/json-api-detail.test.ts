// JSON API detail requests and relative links (31 Dec 2026: Eightfold lists
// such as Qualcomm, Ford and Lockheed Martin carry no description and give
// the job page as a path, so those jobs waited in review for good).
import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import {
  JsonApiConfigError,
  jsonApiDetailUrl,
  validateJsonApiConfig,
  type JsonApiConfig,
} from "../../../src/shared/json-api.ts";
import { applyJsonApiDetail, jsonApi } from "./json-api.ts";

const eightfold = {
  list_url: "https://jobs.example.com/api/pcsx/search?domain=example.com",
  pagination: {
    type: "offset",
    page_size: 10,
    max_pages: 5,
    offset_param: "start",
  },
  records_path: "data.positions",
  fields: { id: "id", title: "name", url: "positionUrl" },
  detail: {
    url: "https://jobs.example.com/api/pcsx/position_details?position_id={id}&domain=example.com",
    description_path: "data.jobDescription",
    url_path: "data.publicUrl",
  },
};
const board = (source_config: JsonApiConfig) => ({
  provider: "json_api" as const,
  board_identifier: "example-jobs",
  api_region: "global" as const,
  source_config,
  id: randomUUID(),
  company_id: randomUUID(),
});

test("detail settings are validated", () => {
  const config = validateJsonApiConfig(eightfold);
  assert.equal(config.detail?.description_path, "data.jobDescription");
  assert.equal(
    jsonApiDetailUrl(config, "12 3"),
    "https://jobs.example.com/api/pcsx/position_details?position_id=12%203&domain=example.com",
  );
  assert.throws(
    () =>
      validateJsonApiConfig({
        ...eightfold,
        detail: { ...eightfold.detail, url: "https://jobs.example.com/x" },
      }),
    JsonApiConfigError,
    "needs {id}",
  );
  assert.throws(
    () =>
      validateJsonApiConfig({
        ...eightfold,
        detail: {
          ...eightfold.detail,
          url: "https://elsewhere.example.org/x?id={id}",
        },
      }),
    JsonApiConfigError,
    "another host needs to be a listed job page host",
  );
  assert.equal(
    jsonApiDetailUrl(
      validateJsonApiConfig({ ...eightfold, detail: undefined }),
      "1",
    ),
    null,
  );
});

test("a path link becomes a full link on the list's host", () => {
  const source = board(validateJsonApiConfig(eightfold));
  const job = jsonApi.map(
    { id: 7, name: "Software Engineer", positionUrl: "/careers/job/7" },
    source,
    new Date().toISOString(),
  )!;
  assert.equal(job.source_job_url, "https://jobs.example.com/careers/job/7");
  assert.equal(job.apply_url, "https://jobs.example.com/careers/job/7");
});

test("the detail response fills the description and a missing link", () => {
  const source = board(
    validateJsonApiConfig({
      ...eightfold,
      fields: { id: "id", title: "name" },
    }),
  );
  const listed = jsonApi.map(
    { id: 9, name: "QA Engineer" },
    source,
    new Date().toISOString(),
  )!;
  assert.equal(listed.description_text, null);
  assert.equal(listed.apply_url, null);
  const filled = applyJsonApiDetail(
    listed,
    {
      data: {
        jobDescription: "<p>Test the payments platform.</p>",
        publicUrl: "https://jobs.example.com/careers/job/9",
      },
    },
    source,
  );
  assert.match(filled.description_text ?? "", /Test the payments platform/);
  assert.equal(filled.apply_url, "https://jobs.example.com/careers/job/9");
  assert.equal(listed.description_text, null, "the listed job is not changed");
});
