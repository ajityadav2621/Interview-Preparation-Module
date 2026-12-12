import type { Metadata } from "next";

import { DocPage } from "@/components/doc-page";
import { DocsShell } from "@/components/docs-shell";
import { getHomeDoc } from "@/lib/content";

export const metadata: Metadata = {
  title: "Introduction",
  description:
    "Start here — a complete, indexed interview preparation library covering Java, Spring, distributed systems, AI engineering, system design and more.",
};

export default async function HomePage() {
  const doc = await getHomeDoc();

  return (
    <DocsShell>
      <DocPage doc={doc} />
    </DocsShell>
  );
}
