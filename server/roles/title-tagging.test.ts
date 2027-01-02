// Unit tests for title cleanup and role rules. Run: npm run test:roles
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adjacentRoles, roleGroups, roleRules } from "./role-rules.config.ts";
import {
  adjacentRoleIds,
  cleanTitle,
  compileRules,
  isPlaceLike,
  sameRoleIds,
  tagTitle,
} from "./title-tagging.ts";

const rules = compileRules();
const productDesign = new Set(roleGroups["product-design"]);
const role = (title: string) => tagTitle(title, rules);

describe("cleanTitle", () => {
  const cases: [string, string][] = [
    ["Senior Graphic Designer", "graphic designer"],
    ["UI/UX Designer II", "ui ux designer"],
    ["Sr. Product Designer - Bengaluru, India", "product designer"],
    ["Lead UX Designer (Remote)", "ux designer"],
    ["Product Designer – Remote (US)", "product designer"],
    ["Staff Software Engineer III", "software engineer"],
    ["Data Scientist (m/f/d)", "data scientist"],
    ["Designer (UI/UX)", "designer ui ux"],
    ["Interaction Designer | London, UK", "interaction designer"],
    ["Junior Visual Designer [Contract, 6 months]", "visual designer"],
    ["Product Designer, Growth", "product designer growth"],
    ["Software Engineer R-102345", "software engineer"],
    ["Lead Generation Specialist", "lead generation specialist"],
    ["Designer &amp; Illustrator", "designer illustrator"],
    ["Principal Product Designer @ Bangalore", "product designer"],
  ];
  for (const [raw, clean] of cases)
    it(`${raw} → ${clean}`, () => assert.equal(cleanTitle(raw), clean));

  it("recognises place-only fragments", () => {
    assert.ok(isPlaceLike("Remote, India"));
    assert.ok(isPlaceLike("Bengaluru"));
    assert.ok(isPlaceLike("New York"));
    assert.ok(!isPlaceLike("Growth"));
    assert.ok(!isPlaceLike("Payments"));
  });
});

describe("only real frontend jobs (Durga, 2 Jan 2027)", () => {
  for (const title of [
    "Assistant Manager, Guest Service and Front End",
    "Front End Maintenance Supervisor",
    "ASIC Front End Design Engineer",
    "RTL Design Engineer, Front-End",
  ])
    it(`${title} is not a Frontend Developer`, () =>
      assert.notEqual(role(title).role_id, "frontend-developer"));
  for (const title of ["Frontend Engineer", "Front End Developer (React)"])
    it(`${title} is one`, () =>
      assert.equal(role(title).role_id, "frontend-developer"));
});

describe("rule matching", () => {
  it("Senior Graphic Designer is not a Product Designer", () => {
    const tag = role("Senior Graphic Designer");
    assert.equal(tag.status, "matched");
    assert.equal(tag.role_id, "graphic-designer");
    assert.ok(!productDesign.has(String(tag.role_id)));
  });

  it("UI/UX Designer II is in the Product Designer group", () => {
    const tag = role("UI/UX Designer II");
    assert.equal(tag.status, "matched");
    assert.ok(productDesign.has(String(tag.role_id)));
    // So a Product Designer sees it by default.
    assert.ok(sameRoleIds(["product-designer"]).has(String(tag.role_id)));
  });

  it("Designer alone is unclear", () => {
    const tag = role("Designer");
    assert.notEqual(tag.status, "matched");
    assert.equal(tag.role_id, null);
  });

  it("exclude terms win over include terms", () => {
    // "ux" is a Product Designer include term, "writer" an exclude term.
    assert.equal(role("UX Writer").role_id === "product-designer", false);
    assert.equal(role("Graphic & UI Designer").role_id, "graphic-designer");
    for (const title of [
      "Senior Motion Designer",
      "Visual Designer",
      "Industrial Designer",
      "Interior Designer",
      "Fashion Designer",
      "Instructional Designer",
      "Motion Graphic Designer",
      "Lead Visual Designer, Brand",
    ])
      assert.ok(
        !productDesign.has(String(role(title).role_id)),
        `${title} → ${role(title).role_id}`,
      );
  });

  it("product design titles land in the product design group", () => {
    for (const title of [
      "Product Designer",
      "Senior Product Designer (UX/UI) - Bengaluru, India",
      "Lead Product Designer, Growth",
      "UX Designer",
      "UI Designer",
      "Interaction Designer",
      "User Experience Designer",
      "UX/UI Designer",
      "Principal Product Design Lead",
    ])
      assert.ok(
        productDesign.has(String(role(title).role_id)),
        `${title} → ${role(title).role_id}`,
      );
  });

  it("the longest matching term wins", () => {
    assert.equal(role("Staff UX Researcher").role_id, "ux-researcher");
    assert.equal(role("Motion Graphic Designer").role_id, "motion-designer");
    assert.equal(
      role("Senior Software Engineer in Test").role_id,
      "qa-engineer",
    );
    assert.equal(
      role("Product Marketing Manager").role_id,
      "product-marketing-manager",
    );
  });

  it("an exact role name beats a group sibling's alias", () => {
    assert.equal(role("Interaction Designer").role_id, "interaction-designer");
  });

  it("a tie between unrelated roles is reported as multiple", () => {
    const tied = compileRules(
      [
        { id: "a", name: "Alpha" },
        { id: "b", name: "Beta" },
      ],
      {
        a: { name: "Alpha", include: ["widget lead"], exclude: [] },
        b: { name: "Beta", include: ["widget maker"], exclude: [] },
      },
    );
    assert.equal(tagTitle("Widget Maker", tied).role_id, "b");
    const both = compileRules(
      [
        { id: "a", name: "Alpha" },
        { id: "b", name: "Beta" },
      ],
      {
        a: { name: "Alpha", include: ["widget"], exclude: [] },
        b: { name: "Beta", include: ["widget"], exclude: [] },
      },
    );
    const tie = tagTitle("Widget", both);
    assert.equal(tie.status, "multiple");
    assert.deepEqual(tie.tied.sort(), ["a", "b"]);
  });

  it("roles missing from the config use their name and aliases", () => {
    const extra = compileRules([
      {
        id: "prompt-engineer",
        name: "Prompt Engineer",
        aliases: ["LLM Prompt Designer"],
      },
    ]);
    assert.equal(
      tagTitle("Senior Prompt Engineer", extra).role_id,
      "prompt-engineer",
    );
    assert.equal(
      tagTitle("LLM Prompt Designer", extra).role_id,
      "prompt-engineer",
    );
  });
});

describe("role scope", () => {
  it("adjacent roles are opt-in and never include the role itself", () => {
    const same = sameRoleIds(["product-designer"]);
    assert.ok(!same.has("visual-designer"));
    assert.ok(!same.has("graphic-designer"));
    const adjacent = adjacentRoleIds(["product-designer"]);
    assert.ok(adjacent.has("visual-designer"));
    assert.ok(!adjacent.has("product-designer"));
    assert.ok(!adjacent.has("ux-designer"));
  });

  it("database relationships add adjacent roles", () => {
    const adjacent = adjacentRoleIds(
      ["management-consultant"],
      [
        {
          role_id: "management-consultant",
          related_role_id: "strategy-consultant",
        },
      ],
    );
    assert.deepEqual([...adjacent], ["strategy-consultant"]);
  });

  it("every role id in groups and adjacent roles exists in the rules", () => {
    for (const id of [
      ...Object.values(roleGroups).flat(),
      ...Object.keys(adjacentRoles),
      ...Object.values(adjacentRoles).flat(),
    ])
      assert.ok(roleRules[id], `unknown role id ${id}`);
  });
});
