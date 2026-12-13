import type {
  NormalizationRule,
  RuleSnapshot,
} from "../../src/shared/normalization.ts";

export const ENGINE_VERSION = "1.0.0";
const categoryRoles: Record<string, [string, string, string[]]> = {
  engineering: [
    "Engineering and Technology",
    "Engineering",
    [
      "Software Engineer",
      "Frontend Developer",
      "Backend Developer",
      "Full Stack Developer",
      "Mobile Developer",
      "DevOps Engineer",
      "Site Reliability Engineer",
      "QA Engineer",
      "Security Engineer",
      "Engineering Manager",
    ],
  ],
  design: [
    "Design and Creative",
    "Design",
    [
      "Product Designer",
      "UX Designer",
      "UI Designer",
      "UI/UX Designer",
      "UX Researcher",
      "Visual Designer",
      "Graphic Designer",
      "Motion Designer",
      "Design Manager",
    ],
  ],
  product: [
    "Product and Project Management",
    "Product and Delivery",
    [
      "Product Manager",
      "Product Owner",
      "Project Manager",
      "Program Manager",
      "Scrum Master",
      "Product Operations",
    ],
  ],
  data: [
    "Data and AI",
    "Data",
    [
      "Data Analyst",
      "Data Scientist",
      "Data Engineer",
      "Business Intelligence Analyst",
      "Machine Learning Engineer",
      "AI Engineer",
    ],
  ],
  marketing: [
    "Marketing and Growth",
    "Marketing",
    [
      "Digital Marketing Specialist",
      "Growth Marketer",
      "SEO Specialist",
      "Content Marketer",
      "Performance Marketing Specialist",
      "Brand Manager",
      "Product Marketing Manager",
    ],
  ],
  sales: [
    "Sales and Customer Success",
    "Sales and Customer",
    [
      "Sales Representative",
      "Account Executive",
      "Account Manager",
      "Business Development Representative",
      "Customer Success Manager",
      "Customer Support Specialist",
      "Sales Engineer",
    ],
  ],
  operations: [
    "Business and Operations",
    "Operations",
    [
      "Business Analyst",
      "Operations Manager",
      "Operations Specialist",
      "Strategy Consultant",
      "Supply Chain Specialist",
    ],
  ],
  finance: [
    "Finance and Accounting",
    "Finance",
    ["Accountant", "Financial Analyst", "Finance Manager", "Auditor"],
  ],
  hr: [
    "Human Resources",
    "People",
    [
      "Recruiter",
      "Talent Acquisition Specialist",
      "HR Manager",
      "HR Business Partner",
    ],
  ],
  healthcare: ["Healthcare", "Healthcare", ["Registered Nurse", "Physician"]],
  legal: ["Legal", "Legal", ["Legal Counsel", "Paralegal"]],
  education: ["Education", "Education", ["Teacher", "Professor"]],
  administration: [
    "Administration",
    "Administration",
    ["Administrative Assistant", "Office Manager"],
  ],
  manufacturing: [
    "Manufacturing",
    "Manufacturing",
    ["Production Operator", "Manufacturing Engineer"],
  ],
  logistics: [
    "Logistics",
    "Logistics",
    ["Logistics Coordinator", "Warehouse Associate"],
  ],
  retail: ["Retail", "Retail", ["Retail Associate", "Store Manager"]],
  hospitality: ["Hospitality", "Hospitality", ["Chef", "Hotel Manager"]],
  construction: [
    "Construction",
    "Construction",
    ["Civil Engineer", "Construction Manager"],
  ],
  other: ["Other", "Other", []],
  unclassified: ["Unclassified", "Unclassified", []],
};
export const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const categories = Object.entries(categoryRoles).map(([id, [name]]) => ({
  id,
  name,
  slug: id,
  description: null,
  is_enabled: true,
}));
const roles = Object.entries(categoryRoles).flatMap(
  ([category_id, [, role_family, names]]) =>
    names.map((name) => ({
      id: slug(name),
      slug: slug(name),
      name,
      category_id,
      role_family,
      description: null,
      is_enabled: true,
    })),
);
const rules: NormalizationRule[] = [];
function add(
  category: NormalizationRule["category"],
  pattern: string,
  value: Record<string, unknown>,
  priority = 100,
  match_type: NormalizationRule["match_type"] = "phrase",
) {
  rules.push({
    id: "seed-" + category.replaceAll("_", "-") + "-" + rules.length,
    category,
    input_pattern: pattern,
    normalized_output: value,
    name:
      pattern +
      " → " +
      String(value.value ?? value.city ?? value.country_code ?? "mapping"),
    priority,
    match_type,
    is_enabled: true,
    description: "Initial curated dictionary v1; editable by administrators.",
  });
}
for (const role of roles)
  add(
    "role",
    role.name,
    { value: role.id },
    100 + role.name.split(/[\s/]+/).length * 10,
  );
for (const [pattern, role] of Object.entries({
  "User Experience Designer": "UX Designer",
  "User Interface Designer": "UI Designer",
  "User Experience Researcher": "UX Researcher",
  "Frontend Engineer": "Frontend Developer",
  "Front End Developer": "Frontend Developer",
  "Backend Engineer": "Backend Developer",
  "Fullstack Engineer": "Full Stack Developer",
  "Software Engineering Intern": "Software Engineer",
  "Talent Acquisition Partner": "Talent Acquisition Specialist",
  SRE: "Site Reliability Engineer",
  "QA Tester": "QA Engineer",
}))
  add("role", pattern, { value: slug(role) }, 180);
for (const [pattern, value] of [
  ["sr.", "Senior"],
  ["jr.", "Junior"],
  ["front end", "Frontend"],
  ["front-end", "Frontend"],
  ["back end", "Backend"],
  ["back-end", "Backend"],
  ["ui / ux", "UI/UX"],
])
  add("title_alias", pattern, { value }, 100, "phrase");
for (const [pattern, value, priority] of [
  ["intern", "internship", 110],
  ["internship", "internship", 110],
  ["entry level", "entry", 100],
  ["junior", "junior", 100],
  ["senior", "senior", 100],
  ["lead", "lead", 120],
  ["staff", "staff", 130],
  ["principal", "principal", 140],
  ["director", "director", 180],
  ["vp", "executive", 200],
  ["vice president", "executive", 200],
  ["chief", "executive", 200],
  ["engineering manager", "manager", 150],
  ["design manager", "manager", 150],
  ["people manager", "manager", 150],
] as const)
  add("seniority", pattern, { value }, priority, "phrase");
for (const [pattern, value] of [
  ["Eng", "Engineering"],
  ["Software Engineering", "Engineering"],
  ["People Ops", "Human Resources"],
  ["HR", "Human Resources"],
  ["Customer Success", "Customer Success"],
])
  add("department_alias", pattern, { value }, 100, "exact");
for (const [pattern, value] of [
  ["Full Time", "full_time"],
  ["Full-time", "full_time"],
  ["Part Time", "part_time"],
  ["Part-time", "part_time"],
  ["Independent Contractor", "contract"],
  ["Contract", "contract"],
  ["Temporary", "temporary"],
  ["Internship", "internship"],
  ["Apprenticeship", "apprenticeship"],
  ["Freelance", "freelance"],
  ["Volunteer", "volunteer"],
])
  add("employment", pattern, { value });
for (const [pattern, value] of [
  ["Permanent", "permanent"],
  ["Fixed-term", "fixed_term"],
  ["Fixed term", "fixed_term"],
  ["Independent Contractor", "independent"],
])
  add("contract", pattern, { value });
for (const [pattern, value] of [
  ["Fully Remote", "remote"],
  ["Remote", "remote"],
  ["Work From Home", "remote"],
  ["Hybrid", "hybrid"],
  ["On-site", "onsite"],
  ["Onsite", "onsite"],
])
  add("workplace", pattern, { value });
for (const [pattern, value] of [
  ["Worldwide", "worldwide"],
  ["Anywhere in the world", "worldwide"],
])
  add("remote_eligibility", pattern, { value }, 100);
for (const [pattern, city, state_or_region, country_code] of [
  ["Bangalore", "Bengaluru", "Karnataka", "IN"],
  ["Bengaluru", "Bengaluru", "Karnataka", "IN"],
  ["Bombay", "Mumbai", "Maharashtra", "IN"],
  ["Mumbai", "Mumbai", "Maharashtra", "IN"],
  ["Hyderabad", "Hyderabad", "Telangana", "IN"],
  ["Pune", "Pune", "Maharashtra", "IN"],
  ["NYC", "New York City", "New York", "US"],
  ["New York City", "New York City", "New York", "US"],
  ["San Francisco, CA", "San Francisco", "California", "US"],
  ["London", "London", "England", "GB"],
  ["Berlin", "Berlin", "Berlin", "DE"],
  ["Sydney", "Sydney", "New South Wales", "AU"],
  ["Toronto", "Toronto", "Ontario", "CA"],
])
  add(
    "city_alias",
    pattern,
    { city, state_or_region, country_code },
    100,
    "exact",
  );
for (const [pattern, value] of [
  ["UK", "GB"],
  ["USA", "US"],
  ["U.S.", "US"],
  ["U.K.", "GB"],
])
  add("country_alias", pattern, { value }, 100, "exact");
for (const region of [
  "EMEA",
  "Europe",
  "APAC",
  "LATAM",
  "North America",
  "Asia",
  "Africa",
])
  add("region_alias", region, { value: region }, 100, "exact");
export function initialSnapshot(): RuleSnapshot {
  return {
    version: 1,
    engine_version: ENGINE_VERSION,
    categories: structuredClone(categories),
    roles: structuredClone(roles),
    rules: structuredClone(rules),
  };
}
