export const siteConfig = {
  name: "Interview Prep",
  title: "Interview Prep Docs",
  description:
    "A complete, searchable interview preparation library covering Java, Spring, distributed systems, AI engineering, system design and more.",
  github: "https://github.com/ajityadav2621/Interview-Preparation-Module",
  branch: "main",
  nav: [
    { title: "Docs", href: "/" },
    { title: "Sections", href: "/sections" },
  ],
} as const;

export function githubFileUrl(source: string) {
  return `${siteConfig.github}/blob/${siteConfig.branch}/${source
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;
}
