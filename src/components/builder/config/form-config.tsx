"use client";

import { CheckIcon, CopyIcon, ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { FormNodeData } from "@/lib/agents/schema";
import { Field, Section } from "./fields";

/**
 * Form trigger settings — n8n's structure: the public form URL up top, then
 * the form's own fields. The page only opens while the workflow is
 * Published; each submission runs the workflow once and spends 1 credit.
 */
export function FormConfig({
  agentId,
  nodeId,
  data,
  onChange,
}: {
  agentId: string;
  nodeId: string;
  data: FormNodeData;
  onChange: (patch: Partial<FormNodeData>) => void;
}) {
  const [copied, setCopied] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const url = `${origin}/f/${agentId}/${nodeId}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="grid gap-5">
      <Section title="Form URL">
        <Field label="URL" hint="Share this link with anyone. The form only opens while the workflow is Published.">
          {() => (
            <div className="flex gap-1.5">
              <Input readOnly value={url} className="font-mono text-[11px]" />
              <Button type="button" variant="outline" size="icon" onClick={copy} aria-label="Copy form URL">
                {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
              </Button>
              <Button type="button" variant="outline" size="icon" asChild aria-label="Open form">
                <Link href={`/f/${agentId}/${nodeId}`} target="_blank">
                  <ExternalLinkIcon className="size-4" />
                </Link>
              </Button>
            </div>
          )}
        </Field>
      </Section>
      <Section title="Parameters">
        <Field label="Form Title" hint="The heading on the public page. Empty = the workflow's name.">
          {(id) => (
            <Input
              id={id}
              value={data.title}
              onChange={(event) => onChange({ title: event.target.value })}
              placeholder="Contact us"
            />
          )}
        </Field>
        <Field
          label="Fields"
          hint="One field per line, up to 8. End a label with * to make it required. The answers reach the workflow as its input, one “Label: value” per line."
        >
          {(id) => (
            <Textarea
              id={id}
              rows={5}
              value={data.fieldsText}
              onChange={(event) => onChange({ fieldsText: event.target.value })}
              placeholder={"Name*\nEmail*\nMessage"}
            />
          )}
        </Field>
      </Section>
      <p className="rounded-xl bg-muted px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        Each submission runs the workflow once and spends 1 credit (free with your own API key). The person who
        submitted sees the workflow&apos;s answer on the page.
      </p>
    </div>
  );
}
