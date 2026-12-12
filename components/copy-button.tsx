"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

interface CopyButtonProps {
  value: string;
  label?: string;
  className?: string;
  iconClassName?: string;
}

export function CopyButton({
  value,
  label,
  className,
  iconClassName,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = value;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
      setCopied(true);
    }
  }

  return (
    <button
      type="button"
      onClick={copy}
      aria-label={copied ? "Copied" : (label ?? "Copy to clipboard")}
      className={cn(
        "inline-flex items-center gap-1.5 transition-colors",
        className,
      )}
    >
      {copied ? (
        <Check className={cn("size-3.5", iconClassName)} />
      ) : (
        <Copy className={cn("size-3.5", iconClassName)} />
      )}
      {label ? <span>{copied ? "Copied" : label}</span> : null}
    </button>
  );
}
