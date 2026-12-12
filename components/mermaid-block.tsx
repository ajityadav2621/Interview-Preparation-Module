"use client";

import { AlertTriangle, Code2, Eye } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useId, useState } from "react";

import { CopyButton } from "@/components/copy-button";
import { cn } from "@/lib/utils";

interface MermaidBlockProps {
  code: string;
}

export function MermaidBlock({ code }: MermaidBlockProps) {
  const { resolvedTheme } = useTheme();
  const reactId = useId();
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCode, setShowCode] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const renderId = `mermaid-${reactId.replace(/[^a-zA-Z0-9]/g, "")}-${Date.now()}`;

    setSvg(null);
    setError(null);

    async function render() {
      try {
        const mermaid = (await import("mermaid")).default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: resolvedTheme === "dark" ? "dark" : "neutral",
          fontFamily: "var(--font-sans), sans-serif",
        });
        const result = await mermaid.render(renderId, code);
        if (!cancelled) setSvg(result.svg);
      } catch (renderError) {
        if (!cancelled) {
          setError(
            renderError instanceof Error
              ? renderError.message
              : "The diagram could not be rendered.",
          );
          setShowCode(true);
        }
        document
          .querySelectorAll(`[id^="d${renderId}"], [id="${renderId}"]`)
          .forEach((node) => node.remove());
      }
    }

    void render();

    return () => {
      cancelled = true;
    };
  }, [code, reactId, resolvedTheme]);

  return (
    <div className="mermaid-block not-prose">
      <div className="mermaid-block__header">
        <span className="mermaid-block__label">
          <span className="mermaid-block__dot" />
          Mermaid diagram
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowCode((current) => !current)}
            className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            {showCode ? (
              <Eye className="size-3.5" />
            ) : (
              <Code2 className="size-3.5" />
            )}
            {showCode ? "Diagram" : "Code"}
          </button>
          <CopyButton
            value={code}
            className={cn(
              "rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          />
        </div>
      </div>

      {showCode ? (
        <pre className="mermaid-block__code">
          <code>{code}</code>
        </pre>
      ) : (
        <div className="mermaid-block__canvas">
          {svg ? (
            <div dangerouslySetInnerHTML={{ __html: svg }} />
          ) : error ? (
            <div className="flex flex-col items-center gap-2 py-6 text-center">
              <AlertTriangle className="size-4 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">
                This diagram could not be rendered.
              </p>
            </div>
          ) : (
            <div className="flex items-center gap-2 py-8 text-xs text-muted-foreground">
              <span className="size-3 animate-pulse rounded-full bg-muted-foreground/30" />
              Rendering diagram…
            </div>
          )}
        </div>
      )}
    </div>
  );
}
