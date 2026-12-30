/**
 * Is a job title a tech job? Used to keep ApplyStraight to IT and digital
 * jobs (Durga, 30 Dec 2026: "I don't want to miss any tech job").
 *
 * The rule leans to keeping: a title is only treated as surely not tech when
 * it has no tech role, no tech word and the AI also says no. This file holds
 * the word part:
 *  - "strong": a clear tech word (software, developer, DevOps, cyber, IT
 *    support, UX, SAP...). The job is always saved, whatever the AI says.
 *  - "weak": a word that is often tech but not always (engineer, data,
 *    systems, analyst, digital...). The AI decides; a "no" puts the title on
 *    the admin list of possibly missed tech titles instead of dropping it
 *    silently.
 *  - "none": no tech word at all. The AI decides.
 * Accents are removed first, so "Ingénieur Cybersécurité" matches "cybersecurite".
 */

const strongWords = [
  "software", "developer", "developers", "development engineer", "programmer",
  "programador", "programmeur", "devops", "devsecops", "dataops", "mlops",
  "sre", "site reliability", "front ?-?end", "back ?-?end", "full ?-?stack",
  "web (developer|engineer|designer|programmer)", "mobile (developer|engineer|app)",
  "ios", "android", "data (engineer|engineering|scientist|science|analyst|analytics|architect|platform|ops|governance|quality|warehouse|modeler|modeller)",
  "analytics engineer", "database", "dba", "machine learning", "ml engineer",
  "ai (engineer|scientist|architect|researcher|research|tech lead|lead|developer|specialist|safety|product|platform)",
  "(ai|ml)( \\p{L}+)? (engineer|developer|architect|scientist)",
  "digital forensics", "incident response", "threat (intelligence|detection|hunting)",
  "genai", "llm", "llms", "nlp", "computer vision", "deep learning",
  "cloud", "aws", "azure", "gcp", "kubernetes", "terraform",
  "cyber ?security", "cybersecurite", "cyber", "information security",
  "infosec", "security (engineer|analyst|architect|operations|system engineer|systems engineer|researcher)",
  "soc analyst", "penetration", "pentest", "pentester",
  "it (support|technician|engineer|manager|project|security|infrastructure|specialist|analyst|administrator|consultant|operations|director|lead|transformation|service|services|asset|auditor|architect|business partner|coordinator)",
  "help ?desk", "desktop support", "service desk", "technical support",
  "tech support", "support engineer", "systems? administrator", "sysadmin",
  "network (engineer|administrator|architect|security|specialist)",
  "qa", "quality assurance engineer", "test (engineer|automation|analyst|lead|manager|architect)",
  "sdet", "software test", "ux", "ui", "user experience", "user interface",
  "interaction designer", "product (designer|design|manager|management|owner|engineer|analyst|lead|director|operations)",
  "vp,? product", "head of product", "chief product", "scrum master",
  "agile coach", "technical (program|project|product)", "salesforce", "sap",
  "servicenow", "sharepoint", "erp", "crm (developer|engineer|administrator|consultant)",
  "python", "java", "javascript", "typescript", "golang", "elixir", "\\.net",
  "angular", "react", "node\\.?js", "php", "ruby", "scala", "kotlin", "c\\+\\+",
  "c#", "rust", "blockchain", "solidity", "web3", "embedded software", "firmware",
  "platform engineer", "infrastructure engineer", "solutions? architect",
  "cloud architect", "integration (engineer|developer|architect|specialist|manager|lead)",
  "bi (developer|engineer|analyst)", "business intelligence", "power bi",
  "tableau", "forward deployed", "systems analyst", "business analyst",
  "product support", "cisco", "identity and access", "iam",
  "application (engineer|developer|support|analyst|architect)", "applications (engineer|developer|support)",
  "cto", "chief technology", "chief information", "ciso", "cio",
  "informatique", "informatik", "informatica", "entwickler", "entwicklerin",
  "desarrollador", "desarrolladora", "sviluppatore", "developpeur", "developpeuse",
  "ingenieur logiciel", "ingeniero de software", "engenheiro de software",
];
// Chinese, Japanese and Korean have no spaces between words, so these match anywhere.
const strongCjk = [
  "软件", "開発エンジニア", "开发工程师", "算法", "大模型", "前端", "后端",
  "运维", "网络安全", "测试工程师", "数据(工程|分析|科学|开发)", "ソフトウェア",
  "データ(エンジニア|サイエンティスト|アナリスト)", "インフラエンジニア", "소프트웨어",
  "개발자", "데이터", "프론트엔드", "백엔드",
];
const weakWords = [
  "engineer", "engineers", "engineering", "ingenieur", "ingeniero", "engenheiro",
  "ingegnere", "data", "systems?", "analyst", "analytics", "digital", "tech",
  "technical", "technology", "technologies", "technologie", "tecnologia",
  "platform", "infrastructure", "network", "networking", "security",
  "automation", "integration", "solutions", "architect", "architecture",
  "design", "designer", "product", "test", "tester", "testing", "computer",
  "computing", "application", "applications", "ai", "ml", "it", "web",
  "mobile", "online", "robotics", "electronics", "hardware", "semiconductor",
  "fpga", "asic", "verification", "simulation", "scientist", "research",
  "crm", "agile", "telecom", "cad", "gis",
];
const weakCjk = ["工程师", "エンジニア", "엔지니어", "技术", "技術"];

const bounded = (words: string[]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(${words.join("|")})(?![\\p{L}\\p{N}])`, "iu");
const STRONG = bounded(strongWords);
const STRONG_CJK = new RegExp(strongCjk.join("|"), "u");
const WEAK = bounded(weakWords);
const WEAK_CJK = new RegExp(weakCjk.join("|"), "u");

/** Lower case, accents removed, separators as spaces. */
export function foldTitle(title: string) {
  return (title || "")
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .replace(/[_/|·•–—]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export type TechSignal = "strong" | "weak" | "none";

export function techSignal(title: string): TechSignal {
  const text = foldTitle(title);
  if (!text) return "none";
  if (STRONG.test(text) || STRONG_CJK.test(text)) return "strong";
  if (WEAK.test(text) || WEAK_CJK.test(text)) return "weak";
  return "none";
}
