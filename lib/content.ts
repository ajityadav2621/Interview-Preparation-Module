import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import GithubSlugger from "github-slugger";
import { siteConfig } from "@/lib/site";

export interface TocHeading {
  id: string;
  text: string;
  level: number;
}

export interface Doc {
  /** URL segments, e.g. ["core-java", "collections", "hashmap-internals"]. */
  slug: string[];
  href: string;
  /** POSIX path of the source markdown, relative to the repository root. */
  source: string;
  fileName: string;
  /** Page title, extracted from the first H1. */
  title: string;
  /** A shorter title that is safe to show in the sidebar. */
  navTitle: string;
  /** Raw markdown without the leading H1. */
  body: string;
  /** Raw markdown, including the H1. */
  raw: string;
  description: string;
  headings: TocHeading[];
  /** Top level directory title, e.g. "Core Java". */
  section: string | null;
  sectionKey: string | null;
  /** Titles of every nested directory between the section and the doc. */
  groupTitles: string[];
  readingTime: number;
}

export interface NavDoc {
  title: string;
  navTitle: string;
  href: string;
  source: string;
}

export interface NavGroup {
  key: string;
  title: string;
  docs: NavDoc[];
  groups: NavGroup[];
  count: number;
}

export interface NavSection extends NavGroup {
  /** The overview (README) document, when the section has one. */
  overview: NavDoc | null;
}

export interface SearchEntry {
  title: string;
  href: string;
  section: string;
  group: string;
  keywords: string;
}

interface ContentData {
  home: Doc;
  docs: Doc[];
  docsBySlug: Map<string, Doc>;
  docsBySource: Map<string, Doc>;
  sections: NavSection[];
  searchEntries: SearchEntry[];
  orderedDocs: NavDoc[];
  totalDocs: number;
}

interface RawFolder {
  name: string;
  title: string;
  folders: Map<string, RawFolder>;
  docs: Doc[];
}

const CONTENT_ROOT = process.cwd();

const IGNORED_FILES = new Set(["agents.md", "claude.md"]);

const ROOT_IGNORED = new Set([
  ".git",
  ".idea",
  ".kilo",
  ".next",
  ".vercel",
  "app",
  "components",
  "lib",
  "node_modules",
  "public",
  "scripts",
  "PDF-Merge-Numbering",
]);

// Sections that should appear first, in this order. Everything else follows
// alphabetically.
// Study order: language fundamentals first, then frameworks and data,
// distributed systems and production, and role-specific interview kits last.
const SECTION_ORDER = [
  "Java-Core-Concepts",
  "Java-Intermediate-Concepts",
  "Java-Advanced-Concepts",
  "Java-8",
  "Java-9-10",
  "Java-11",
  "Java-12-16",
  "Java-17",
  "JVM",
  "Concurrency",
  "core-java",
  "Algorithms",
  "coding-questions",
  "Coding-Interview-Questions",
  "Spring",
  "spring-boot",
  "Spring-Boot-Internals",
  "JPA-Hibernate",
  "database",
  "Microservices-Advanced",
  "Distributed-Systems",
  "Messaging",
  "Kafka-Advanced",
  "system-design",
  "Performance",
  "Observability",
  "DevOps",
  "Security-Access-Control",
  "Backend-Preparation",
  "Backend",
  "Frontend-Preparation",
  "Frontend",
  "Interview-Questions",
  "IDBI-Intech",
  "brennanit",
  "AI-FullStack-Lead",
];

const SECTION_TITLE_OVERRIDES: Record<string, string> = {
  "AI-FullStack-Lead": "AI Full-Stack Lead",
  Backend: "Backend Engineering",
  Frontend: "Frontend Engineering",
  "IDBI-Intech": "IDBI Intech",
  brennanit: "Brennan IT",
  "core-java": "Core Java",
  "Spring-Boot-Internals": "Spring Boot Internals",
  Spring: "Spring Framework",
  "spring-boot": "Spring Boot",
  "JPA-Hibernate": "JPA & Hibernate",
  JVM: "JVM Internals",
  Concurrency: "Concurrency",
  Caching: "Caching",
  database: "Databases",
  "Microservices-Advanced": "Microservices",
  "Kafka-Advanced": "Kafka",
  Messaging: "Messaging",
  "Distributed-Systems": "Distributed Systems",
  "system-design": "System Design",
  Observability: "Observability",
  Performance: "Performance",
  DevOps: "DevOps",
  "Security-Access-Control": "Security & Access",
  Algorithms: "Algorithms",
  "coding-questions": "Coding Questions",
  "Coding-Interview-Questions": "Coding Interviews",
  "Interview-Questions": "Interview Questions",
  "Java-8": "Java 8",
  "Java-9-10": "Java 9–10",
  "Java-11": "Java 11",
  "Java-12-16": "Java 12–16",
  "Java-17": "Java 17",
  "Java-Core-Concepts": "Java Core Concepts",
  "Java-Intermediate-Concepts": "Java Intermediate",
  "Java-Advanced-Concepts": "Java Advanced",
};

const GROUP_TITLE_OVERRIDES: Record<string, string> = {
  "system-design": "System Design",
  "coding-questions": "Coding Questions",
  foundations: "Foundations",
  interview: "Interview",
  collections: "Collections",
  "java-8-plus": "Java 8+",
  "jvm-performance": "JVM Performance",
  "memory-management": "Memory Management",
  multithreading: "Multithreading",
  strings: "Strings",
  coding: "Coding",
  "dynamic-programming": "Dynamic Programming",
  "design-patterns": "Design Patterns",
  linkedlist: "Linked List",
  graphs: "Graphs",
  arrays: "Arrays",
  trees: "Trees",
};

const ACRONYMS: Record<string, string> = {
  ai: "AI",
  api: "API",
  apis: "APIs",
  aws: "AWS",
  ci: "CI",
  cd: "CD",
  cli: "CLI",
  dsa: "DSA",
  fde: "FDE",
  gc: "GC",
  http: "HTTP",
  https: "HTTPS",
  idbi: "IDBI",
  jdbc: "JDBC",
  jpa: "JPA",
  json: "JSON",
  jwt: "JWT",
  jvm: "JVM",
  kafka: "Kafka",
  lld: "LLD",
  llm: "LLM",
  llms: "LLMs",
  mcp: "MCP",
  ml: "ML",
  mlops: "MLOps",
  nginx: "Nginx",
  rag: "RAG",
  react: "React",
  redis: "Redis",
  rest: "REST",
  sql: "SQL",
  sre: "SRE",
  stomp: "STOMP",
  tcp: "TCP",
  ui: "UI",
  url: "URL",
  websocket: "WebSocket",
};

const SMALL_WORDS = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "but",
  "by",
  "for",
  "from",
  "in",
  "into",
  "of",
  "on",
  "or",
  "the",
  "to",
  "vs",
  "with",
]);

function prettify(name: string) {
  return name
    .replace(/^\d+[-_]\s*/, "")
    .replace(/\.md$/i, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (ACRONYMS[lower]) return ACRONYMS[lower];
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      if (/^[A-Z0-9.+#]+$/.test(word) && word.length > 1) return word;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

function sectionTitle(name: string) {
  return SECTION_TITLE_OVERRIDES[name] ?? prettify(name);
}

function groupTitle(name: string) {
  return GROUP_TITLE_OVERRIDES[name] ?? prettify(name);
}

function decodeEntities(value: string) {
  return value
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&mdash;/g, "—")
    .replace(/&ndash;/g, "–")
    .replace(/&amp;/g, "&");
}

function cleanInline(value: string) {
  return decodeEntities(
    value
      .replace(/`([^`]*)`/g, "$1")
      .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/\*\*([^*]+)\*\*/g, "$1")
      .replace(/__([^_]+)__/g, "$1")
      .replace(/\*([^*]+)\*/g, "$1")
      .replace(/_([^_]+)_/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/\\([\\`*_{}\[\]()#+\-.!>])/g, "$1")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

function stripLeadingNumber(title: string) {
  return title.replace(/^\d+\s*[.):\-–—]\s+/, "").trim();
}

function shortTitleFor(title: string, fallback: string) {
  const cleaned = stripLeadingNumber(title);
  if (cleaned.length === 0) return fallback;
  if (cleaned.length <= 58) return cleaned;
  const beforeDash = cleaned.split(/\s+[—–]\s+/)[0];
  if (beforeDash.length >= 12 && beforeDash.length <= 58) return beforeDash;
  return fallback;
}

function isReadme(fileName: string) {
  return /^(?:\d+[-_])?readme\.md$/i.test(fileName);
}

function navTitleFor(fileName: string, pageTitle: string) {
  if (isReadme(fileName)) return "Overview";
  return shortTitleFor(pageTitle, prettify(fileName));
}

function slugSegment(value: string) {
  const slug = value
    .replace(/^\d+[-_]\s*/, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "doc";
}

function slugForSource(source: string): string[] {
  if (source === "README.md") return [];
  const parts = source.split("/");
  const fileName = parts.pop() ?? "doc.md";
  const dirs = parts.map(slugSegment);
  const fileSlug = isReadme(fileName)
    ? "overview"
    : slugSegment(fileName.replace(/\.md$/i, ""));
  return [...dirs, fileSlug];
}

function findTitle(lines: string[], fallback: string) {
  let inFence = false;
  let fenceMarker = "";

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fenceMatch[1][0];
      } else if (fenceMatch[1][0] === fenceMarker) {
        inFence = false;
      }
      continue;
    }
    if (!inFence && /^#\s+/.test(line)) {
      return { title: cleanInline(line.replace(/^#\s+/, "")), index };
    }
    // Never pick up a lower-level heading as the page title.
    if (!inFence && /^##\s+/.test(line)) return { title: fallback, index: -1 };
  }
  return { title: fallback, index: -1 };
}

function extractHeadings(body: string) {
  const slugger = new GithubSlugger();
  const headings: TocHeading[] = [];
  const lines = body.split(/\r?\n/);
  let inFence = false;
  let fenceMarker = "";

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      if (!inFence) {
        inFence = true;
        fenceMarker = fenceMatch[1][0];
      } else if (fenceMatch[1][0] === fenceMarker) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!match) continue;

    const level = match[1].length;
    const text = cleanInline(match[2]);
    if (!text) continue;

    const id = slugger.slug(text);
    if (level === 2 || level === 3) {
      headings.push({ id, text, level });
    }
  }

  return headings;
}

function stripMarkdown(value: string) {
  return cleanInline(
    value
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/~~~[\s\S]*?~~~/g, " ")
      .replace(/^\s*>+\s?/gm, "")
      .replace(/^\s*[-*+]\s+/gm, "")
      .replace(/^\s*\d+[.)]\s+/gm, "")
      .replace(/^\s*\|.*\|\s*$/gm, " ")
      .replace(/\|/g, " "),
  );
}

function extractDescription(body: string) {
  const lines = body.split(/\r?\n/);
  let inFence = false;
  let paragraph: string[] = [];
  let collecting = false;

  for (const line of lines) {
    if (/^\s*(```+|~~~+)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;

    const trimmed = line.trim();
    if (trimmed === "") {
      if (collecting) break;
      continue;
    }
    if (/^(#{1,6}\s|>|\||!\[|\[!\[|---+$|===+$|<)/.test(trimmed)) {
      continue;
    }
    if (/^([-*+]\s|\d+[.)]\s)/.test(trimmed)) {
      continue;
    }
    collecting = true;
    paragraph.push(trimmed);
  }

  const text = stripMarkdown(paragraph.join(" "));
  if (!text) return "";
  return text.length > 180 ? `${text.slice(0, 177).trimEnd()}…` : text;
}

function extractPlainText(body: string, limit: number) {
  return stripMarkdown(
    body
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/~~~[\s\S]*?~~~/g, " ")
      .replace(/<!--[\s\S]*?-->/g, " "),
  ).slice(0, limit);
}

async function findMarkdownFiles(dir: string, isRoot = true): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    if (entry.isDirectory()) {
      if (isRoot && ROOT_IGNORED.has(entry.name)) continue;
      if (entry.name === "node_modules") continue;
      const nested = await findMarkdownFiles(path.join(dir, entry.name), false);
      files.push(...nested);
      continue;
    }
    if (
      entry.isFile() &&
      /\.md$/i.test(entry.name) &&
      !IGNORED_FILES.has(entry.name.toLowerCase())
    ) {
      files.push(path.join(dir, entry.name));
    }
  }

  return files;
}

function countGroup(group: NavGroup): number {
  return (
    group.docs.length +
    group.groups.reduce((total, nested) => total + countGroup(nested), 0)
  );
}

function navDoc(doc: Doc): NavDoc {
  return {
    title: doc.title,
    navTitle: doc.navTitle,
    href: doc.href,
    source: doc.source,
  };
}

function compareNames(a: string, b: string) {
  const aNumber = Number(a.match(/^(\d+)[-_]/)?.[1] ?? Number.NaN);
  const bNumber = Number(b.match(/^(\d+)[-_]/)?.[1] ?? Number.NaN);
  const aHasNumber = !Number.isNaN(aNumber);
  const bHasNumber = !Number.isNaN(bNumber);

  if (aHasNumber && bHasNumber && aNumber !== bNumber) return aNumber - bNumber;
  if (aHasNumber !== bHasNumber) return aHasNumber ? -1 : 1;
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
}

function sortDocs(docs: Doc[]) {
  return [...docs].sort((a, b) => {
    const aReadme = isReadme(a.fileName);
    const bReadme = isReadme(b.fileName);
    if (aReadme !== bReadme) return aReadme ? -1 : 1;
    return compareNames(a.fileName, b.fileName);
  });
}

function sortFolders(folders: RawFolder[], topLevel: boolean) {
  return [...folders].sort((a, b) => {
    if (topLevel) {
      const aRank = SECTION_ORDER.indexOf(a.name);
      const bRank = SECTION_ORDER.indexOf(b.name);
      if (aRank !== -1 || bRank !== -1) {
        if (aRank === -1) return 1;
        if (bRank === -1) return -1;
        if (aRank !== bRank) return aRank - bRank;
      }
    }
    return compareNames(a.name, b.name);
  });
}

function buildGroup(folder: RawFolder): NavGroup {
  const childGroups = sortFolders([...folder.folders.values()], false).map(buildGroup);
  const docs = sortDocs(folder.docs).map(navDoc);
  const group: NavGroup = {
    key: folder.name,
    title: folder.title,
    docs,
    groups: childGroups,
    count: 0,
  };
  group.count = countGroup(group);
  return group;
}

function buildSection(folder: RawFolder): NavSection {
  const group = buildGroup(folder);
  const overview = group.docs.find((doc) => doc.navTitle === "Overview") ?? null;
  return {
    ...group,
    overview,
  };
}

function buildRawTree(docs: Doc[]) {
  const root: RawFolder = {
    name: "root",
    title: "Root",
    folders: new Map(),
    docs: [],
  };

  for (const doc of docs) {
    const parts = doc.source.split("/");
    const fileName = parts.pop();
    if (!fileName) continue;
    if (parts.length === 0) continue;

    let folder = root;
    let key = "";
    for (const part of parts) {
      key = key ? `${key}/${part}` : part;
      let child = folder.folders.get(part);
      if (!child) {
        child = {
          name: key,
          title: part,
          folders: new Map(),
          docs: [],
        };
        folder.folders.set(part, child);
      }
      folder = child;
    }
    folder.docs.push(doc);
  }

  return root;
}

function flattenSection(section: NavSection): NavDoc[] {
  const flattenGroup = (group: NavGroup): NavDoc[] => [
    ...group.docs,
    ...group.groups.flatMap(flattenGroup),
  ];
  return [...section.docs, ...section.groups.flatMap(flattenGroup)];
}

async function buildContent(): Promise<ContentData> {
  const absoluteFiles = await findMarkdownFiles(CONTENT_ROOT);
  const usedSlugs = new Set<string>();
  const docs: Doc[] = [];

  for (const absolute of absoluteFiles) {
    const source = path.relative(CONTENT_ROOT, absolute).split(path.sep).join("/");
    const raw = await readFile(absolute, "utf8");
    const lines = raw.split(/\r?\n/);
    const fallback = prettify(source.split("/").pop() ?? source);
    const { title: foundTitle, index: titleIndex } = findTitle(lines, fallback);
    const title = stripLeadingNumber(foundTitle) || fallback;

    let body = raw;
    if (titleIndex !== -1) {
      const bodyLines = [...lines];
      bodyLines.splice(titleIndex, 1);
      body = bodyLines.join("\n").replace(/^\s*\n/, "");
    }

    let slug = slugForSource(source);
    if (slug.length > 0) {
      const original = [...slug];
      const base = original.join("/");
      let candidate = base;
      let suffix = 2;
      while (usedSlugs.has(candidate)) {
        candidate = `${base}-${suffix}`;
        suffix += 1;
      }
      usedSlugs.add(candidate);
      if (candidate !== base) {
        slug = [
          ...original.slice(0, -1),
          `${original[original.length - 1]}-${suffix - 1}`,
        ];
      }
    }

    const sourceParts = source.split("/");
    const fileName = sourceParts[sourceParts.length - 1];
    const isHome = source === "README.md";
    const section = isHome ? null : sectionTitle(sourceParts[0]);
    const sectionKey = isHome ? null : sourceParts[0];
    const groupTitles =
      isHome || sourceParts.length < 3
        ? []
        : sourceParts.slice(1, -1).map((part) => groupTitle(part));

    const wordCount = raw.split(/\s+/).filter(Boolean).length;
    const readingTime = Math.max(1, Math.round(wordCount / 215));

    docs.push({
      slug,
      href: slug.length === 0 ? "/" : `/docs/${slug.join("/")}`,
      source,
      fileName,
      title,
      navTitle: navTitleFor(fileName, title),
      body,
      raw,
      description: extractDescription(body),
      headings: extractHeadings(body),
      section,
      sectionKey,
      groupTitles,
      readingTime,
    });
  }

  const home = docs.find((doc) => doc.source === "README.md");
  if (!home) throw new Error("README.md was not found at the repository root.");

  const contentDocs = docs.filter((doc) => doc !== home);
  const tree = buildRawTree(contentDocs);
  const sections = sortFolders([...tree.folders.values()], true).map((folder) =>
    buildSection({
      ...folder,
      title: sectionTitle(folder.name),
    }),
  );

  const orderedDocs: NavDoc[] = [
    navDoc(home),
    ...sections.flatMap((section) => flattenSection(section)),
  ];

  const searchEntries: SearchEntry[] = docs.map((doc) => ({
    title: doc.title,
    href: doc.href,
    section: doc.section ?? "Overview",
    group: doc.groupTitles.join(" / "),
    keywords: [
      doc.title,
      doc.section ?? "Overview",
      ...doc.groupTitles,
      ...doc.headings.slice(0, 12).map((heading) => heading.text),
      extractPlainText(doc.body, 320),
    ]
      .join(" ")
      .toLowerCase(),
  }));

  return {
    home,
    docs,
    docsBySlug: new Map(docs.map((doc) => [doc.slug.join("/"), doc])),
    docsBySource: new Map(docs.map((doc) => [doc.source.toLowerCase(), doc])),
    sections,
    searchEntries,
    orderedDocs,
    totalDocs: docs.length,
  };
}

let contentPromise: Promise<ContentData> | null = null;

export function getContent() {
  contentPromise ??= buildContent();
  return contentPromise;
}

export async function getHomeDoc() {
  const content = await getContent();
  return content.home;
}

export async function getDocBySlug(slug: string[]) {
  const content = await getContent();
  return content.docsBySlug.get(slug.join("/")) ?? null;
}

export async function getAllDocs() {
  const content = await getContent();
  return content.docs;
}

export async function getSections() {
  const content = await getContent();
  return content.sections;
}

export async function getSearchEntries() {
  const content = await getContent();
  return content.searchEntries;
}

export async function getLibraryStats() {
  const content = await getContent();
  return { totalDocs: content.totalDocs, totalSections: content.sections.length };
}

export async function getAdjacentDocs(source: string) {
  const content = await getContent();
  const index = content.orderedDocs.findIndex((doc) => doc.source === source);
  if (index === -1) return { previous: null, next: null };

  return {
    previous: content.orderedDocs[index - 1] ?? null,
    next: content.orderedDocs[index + 1] ?? null,
  };
}

/** Lower-cased source path -> docs route. Used to rewrite relative .md links. */
export async function getDocHrefMap() {
  const content = await getContent();
  return new Map(
    [...content.docsBySource.entries()].map(([source, doc]) => [source, doc.href]),
  );
}

/**
 * Resolve a relative markdown link in a document to the matching docs route.
 * Unknown markdown links fall back to GitHub so nothing dead-ends.
 */
export function resolveDocHref(
  source: string,
  href: string | undefined,
  hrefBySource: Map<string, string>,
) {
  if (!href) return href;
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(href)) return href;

  const hashIndex = href.indexOf("#");
  const hash = hashIndex === -1 ? "" : href.slice(hashIndex);
  const pathnamePart = (hashIndex === -1 ? href : href.slice(0, hashIndex)).trim();
  if (!pathnamePart) return href;

  let decoded: string;
  try {
    decoded = decodeURIComponent(pathnamePart);
  } catch {
    decoded = pathnamePart;
  }

  if (!/\.md$/i.test(decoded)) return href;

  const absolute = decoded.startsWith("/")
    ? decoded.slice(1)
    : path.posix.normalize(
        path.posix.join(path.posix.dirname(source), decoded),
      );
  const normalized = absolute.replace(/^\.\//, "");
  const match = hrefBySource.get(normalized.toLowerCase());
  if (match) return `${match}${hash}`;

  return `${siteConfig.github}/blob/${siteConfig.branch}/${normalized
    .split("/")
    .map(encodeURIComponent)
    .join("/")}${hash}`;
}
