import { Link2 } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import rehypeHighlight from "rehype-highlight";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";

import { CodeBlock } from "@/components/code-block";
import { resolveDocHref } from "@/lib/content";
import { cn } from "@/lib/utils";

type HeadingTag = "h1" | "h2" | "h3" | "h4" | "h5" | "h6";

interface HeadingProps extends ComponentProps<"h2"> {
  node?: unknown;
}

function makeHeading(Tag: HeadingTag, anchor: boolean) {
  return function Heading({
    node: _node,
    id,
    children,
    className,
    ...props
  }: HeadingProps) {
    const content: ReactNode = children;

    if (!anchor) {
      return (
        <Tag id={id} className={className} {...props}>
          {content}
        </Tag>
      );
    }

    return (
      <Tag id={id} className={cn("group", className)} {...props}>
        {content}
        {id ? (
          <a
            href={`#${id}`}
            aria-label="Link to this section"
            className="heading-anchor"
          >
            <Link2 className="size-3.5" />
          </a>
        ) : null}
      </Tag>
    );
  };
}

const h1 = makeHeading("h1", false);
const h2 = makeHeading("h2", true);
const h3 = makeHeading("h3", true);
const h4 = makeHeading("h4", false);
const h5 = makeHeading("h5", false);
const h6 = makeHeading("h6", false);

function MarkdownImage({
  node: _node,
  alt,
  ...props
}: ComponentProps<"img"> & { node?: unknown }) {
  // The notes do not currently use images, but keep local markdown robust.
  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      alt={alt ?? ""}
      loading="lazy"
      className="rounded-lg border bg-muted"
      {...props}
    />
  );
}

interface MarkdownProps {
  body: string;
  source: string;
  hrefBySource: Map<string, string>;
}

export function Markdown({ body, source, hrefBySource }: MarkdownProps) {
  const components: Components = {
    h1,
    h2,
    h3,
    h4,
    h5,
    h6,

    a({ node: _node, href, children, ...props }) {
      if (!href) return <span>{children}</span>;
      const resolved = resolveDocHref(source, href, hrefBySource) ?? href;
      const isExternal = /^(?:https?:)?\/\//i.test(resolved);

      if (resolved.startsWith("/") && !isExternal) {
        return (
          <Link href={resolved} {...props}>
            {children}
          </Link>
        );
      }

      return (
        <a
          href={resolved}
          {...props}
          {...(isExternal ? { target: "_blank", rel: "noreferrer" } : {})}
        >
          {children}
        </a>
      );
    },

    pre({ node: _node, children }) {
      return <CodeBlock>{children}</CodeBlock>;
    },

    table({ node: _node, children, ...props }) {
      return (
        <div className="my-6 overflow-x-auto rounded-lg border">
          <table {...props}>{children}</table>
        </div>
      );
    },

    img: MarkdownImage,
  };

  return (
    <div className="prose prose-docs max-w-none">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[
          rehypeSlug,
          [
            rehypeHighlight,
            {
              detect: false,
              ignoreMissing: true,
            },
          ],
        ]}
        components={components}
      >
        {body}
      </ReactMarkdown>
    </div>
  );
}
