"use client";

import { useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { companySlug } from "@/lib/company";

export default function ShareCompanyButton({
  companyName,
  compact = false,
}: {
  companyName: string;
  compact?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    const url = new URL(`/share/company/${companySlug(companyName)}`, window.location.origin).toString();
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Copy this company experiences link:", url);
    }
  };

  return (
    <button
      type="button"
      onClick={copyLink}
      aria-label={`Share ${companyName} experiences`}
      className="inline-flex items-center justify-center gap-1.5 rounded border border-ox-edge bg-ox-surface px-2.5 py-1.5 text-xs font-medium text-ox-ink transition-colors hover:border-ox-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ox-accent"
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : compact ? <Copy className="h-3.5 w-3.5" /> : <Share2 className="h-3.5 w-3.5" />}
      <span>{copied ? "Copied" : compact ? "Share" : "Share experiences"}</span>
    </button>
  );
}
