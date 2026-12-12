import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DocPage } from "@/components/doc-page";
import { DocsShell } from "@/components/docs-shell";
import { getAllDocs, getDocBySlug } from "@/lib/content";
import { siteConfig } from "@/lib/site";

export const dynamicParams = false;

interface DocRouteProps {
  params: Promise<{ slug: string[] }>;
}

export async function generateStaticParams() {
  const docs = await getAllDocs();
  return docs
    .filter((doc) => doc.slug.length > 0)
    .map((doc) => ({ slug: doc.slug }));
}

export async function generateMetadata({
  params,
}: DocRouteProps): Promise<Metadata> {
  const { slug } = await params;
  const doc = await getDocBySlug(slug);
  if (!doc) return {};

  return {
    title: doc.title,
    description: doc.description || siteConfig.description,
    openGraph: {
      title: doc.title,
      description: doc.description || siteConfig.description,
      type: "article",
    },
  };
}

export default async function DocRoute({ params }: DocRouteProps) {
  const { slug } = await params;
  const doc = await getDocBySlug(slug);
  if (!doc) notFound();

  return (
    <DocsShell>
      <DocPage doc={doc} />
    </DocsShell>
  );
}
