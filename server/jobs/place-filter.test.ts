import assert from "node:assert/strict";
import test from "node:test";
import { placeDecision } from "./place-filter.ts";

const place = (
  country_code: string | null,
  location_type: "city" | "country" | "region" | "remote" | "unknown" = "city",
) => ({
  original_location: country_code ?? "?",
  city: null,
  state_or_region: null,
  country: null,
  country_code,
  location_type,
  normalization_status: "normalized" as const,
});
const job = (
  workplace_type: "remote" | "hybrid" | "onsite" | "unknown",
  locations: ReturnType<typeof place>[],
  remote_eligible_countries: string[] = [],
) => ({ workplace_type, locations, remote_eligible_countries });

test("US, India and remote jobs are kept; on-site or hybrid elsewhere is skipped", () => {
  assert.equal(placeDecision(job("onsite", [place("US")])), "keep");
  assert.equal(placeDecision(job("hybrid", [place("IN")])), "keep");
  assert.equal(
    placeDecision(job("unknown", [place("DE"), place("US")])),
    "keep",
  );
  assert.equal(placeDecision(job("remote", [place("DE")])), "keep");
  assert.equal(placeDecision(job("unknown", [place(null, "remote")])), "keep");
  assert.equal(placeDecision(job("hybrid", [place("GB")], ["US"])), "keep");
  assert.equal(placeDecision(job("onsite", [place("DE")])), "skip");
  assert.equal(
    placeDecision(job("hybrid", [place("GB"), place("FR")])),
    "skip",
  );
  assert.equal(placeDecision(job("unknown", [place("SG")])), "skip");
});

test("a job whose place cannot be read is kept", () => {
  assert.equal(placeDecision(job("unknown", [])), "keepUnknown");
  assert.equal(
    placeDecision(job("onsite", [place(null, "unknown")])),
    "keepUnknown",
  );
});
