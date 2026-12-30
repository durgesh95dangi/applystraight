import assert from "node:assert/strict";
import test from "node:test";
import { techSignal } from "./tech-title.ts";

// Real live titles from 23-30 Dec 2026 that match no role by the title rules.
// Each one is a tech job and must be imported without asking the AI. If a
// change to the word lists drops any of these, this test fails and the
// release stops (Durga, 30 Dec 2026: "I don't want to miss any tech job").
const mustKeep = [
  "Software Development Intern",
  "AI Evaluation Engineer",
  "Integration Architect",
  "Vice President, Information Security & CISO",
  "Vice President, Information Security",
  "Director of Engineering — Multi-Cloud Observability",
  "Senior Python Developer",
  "Lead Developer (.Net + Angular)",
  "Senior Elixir Engineer",
  "DevSecOps Engineer - A26513",
  "Platform / DevOps / SRE Engineer",
  "Cyber Defense Engineer",
  "Senior Digital Forensics & Incident Response Engineer (Microsoft Security)",
  "Information Security Incident Response Engineer",
  "IT Support Engineer | Worldwide Events",
  "Junior IT Support Technician",
  "IT Support Associate",
  "IT Infrastructure Security Manager",
  "IT Security Manager – Global Infrastructure",
  "Desktop Support Specialist",
  "Retail tech Support Analyst",
  "Technical Support Specialist (TSS)",
  "Security System Engineer (m/w/d) - PKI",
  "Track Manager - GCP Security, Palo Alto Firewall",
  "Track Manager - Microsoft Azure - IaaS, Azure Kubernetes Service",
  "SAP Consultant_PS_RBCW",
  "SAP S/4HANA Test Specialist",
  "FBS SAP PaPM Developer",
  "SharePoint Senior Technical Lead",
  "Full Stack Web Engineer – Client facing (Gallup Access)",
  "Site Reliability Engineering (Team Lead - Manager)",
  "Associate Staff Engineer - DataOps",
  "Senior Software Eng",
  "Senior Software Engineer - Networking",
  "Manufacturing Software Engineer",
  "Automotive Software Test Engineer",
  "QA Engineer - Puzzle Games - Turkey",
  "Insider Threat System Analyst - Data Scientist - #977",
  "Senior Retail Systems Analyst",
  "Senior Technical Project Manager",
  "Chief Product & Technology Officer (CPTO)",
  "VP Product (AI)",
  "Senior Product Engineer (m/f/x)",
  "Founding Product Engineer",
  "Product Analyst - Intern",
  "Forward Deployed Engineer (FDE) - Talent Pool",
  "Application Engineer",
  "Solution Architect - Pre Sales",
  "Epic Owner / IT Project Manager",
  "AI Tech Lead",
  "AI Safety & Red Teaming Lead",
  "Senior IT Engineer, AI and Automation",
  "[Job-33189] Security Data & Analytics Developer Pleno, Brasil",
  "[Job-33185] Mid-Level Backend & Platform Developer, Brasil",
  "CDI | Consultant.e Junior en Transformation IT (Cybersécurité / IA & Technologies) | Nantes",
  "Ingénieur Cybersécurité H/F",
  "Principal Blockchain, Payments, Gambling & Exchange Architect Rust",
  "端到端大模型算法工程师/专家_XC",
  "AI Planner 算法工程师_XC",
  "Senior UX Designer",
  "UI Designer",
  "Data Engineer",
  "Machine Learning Engineer",
  "Cloud Engineer",
  "Frontend Developer (React)",
  "Backend-Entwickler (m/w/d)",
  "Desarrollador Java",
  "Développeur Full Stack",
  "Scrum Master",
  "Help Desk Analyst",
];

// Real live titles that are not tech jobs: no tech word at all, so only the
// AI can still keep them.
const noTechWord = [
  "Mapping Driver in Alzira, Spain (Company Car Provided)",
  "Paramedic | PRN | 2 days per month",
  "Sales Representative",
  "Customer Service Representative I (onsite)",
  "Staff Nurse",
  "Warehouse Associate",
  "Accounting Manager",
  "Kennel Assistant",
  "Auxiliaire de vie à domicile H/F",
  "HR Generalist (m/w/d)",
  "Store Supervisor (Part-Time)",
  "Finance Director",
];

test("every known tech title has a clear tech word", () => {
  const missed = mustKeep.filter((title) => techSignal(title) !== "strong");
  assert.deepEqual(missed, []);
});

test("titles without any tech word are left to the AI", () => {
  const flagged = noTechWord.filter((title) => techSignal(title) !== "none");
  assert.deepEqual(flagged, []);
});

test("maybe-tech words are weak, not strong", () => {
  assert.equal(techSignal("Senior Electrical Engineer"), "weak");
  assert.equal(techSignal("Lead Civil Engineer"), "weak");
  assert.equal(techSignal("Business Analyst - CVM"), "strong");
  assert.equal(techSignal(""), "none");
});
