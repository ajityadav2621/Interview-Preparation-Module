import { Children, isValidElement, type ReactNode } from "react";

import { CopyButton } from "@/components/copy-button";
import { MermaidBlock } from "@/components/mermaid-block";

function nodeToString(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(nodeToString).join("");
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return nodeToString(node.props.children);
  }
  return "";
}

function languageFromChildren(children: ReactNode) {
  const child = Children.toArray(children)[0];
  if (!isValidElement<{ className?: string; "data-language"?: string }>(child)) {
    return undefined;
  }
  return (
    child.props["data-language"] ??
    child.props.className?.match(/language-([\w-]+)/)?.[1]
  );
}

interface CodeBlockProps {
  children: ReactNode;
  language?: string;
}

export function CodeBlock({ children, language }: CodeBlockProps) {
  const code = nodeToString(children).replace(/\n$/, "");
  const detectedLanguage = language ?? languageFromChildren(children);
  const label =
    detectedLanguage && detectedLanguage !== "plaintext"
      ? detectedLanguage
      : "text";

  if (label === "mermaid") {
    return <MermaidBlock code={code} />;
  }

  return (
    <div className="code-block not-prose">
      <div className="code-block__header">
        <span className="code-block__language">{label}</span>
        <CopyButton
          value={code}
          className="rounded-md p-1.5 text-zinc-400 hover:bg-white/10 hover:text-zinc-100"
        />
      </div>
      <pre>{children}</pre>
    </div>
  );
}
