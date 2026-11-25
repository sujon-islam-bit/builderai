"use client";

import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { WEBHOOK_METHODS, type WebhookNodeData } from "@/lib/agents/schema";
import { Field, Section } from "./fields";

/**
 * Webhook trigger settings — n8n's structure: the public URL up top, then
 * the HTTP method. The URL only answers while the workflow is Published;
 * each call runs the workflow once and spends 1 credit.
 */
export function WebhookConfig({
  agentId,
  nodeId,
  data,
  onChange,
}: {
  agentId: string;
  nodeId: string;
  data: WebhookNodeData;
  onChange: (patch: Partial<WebhookNodeData>) => void;
}) {
  const [copied, setCopied] = useState(false);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const url = `${origin}/api/webhook/${agentId}/${nodeId}`;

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
      <Section title="Webhook URL">
        <Field label="URL" hint="Anyone with this URL can start the workflow. It only works while the workflow is Published.">
          {() => (
            <div className="flex gap-1.5">
              <Input readOnly value={url} className="font-mono text-[11px]" />
              <Button type="button" variant="outline" size="icon" onClick={copy} aria-label="Copy webhook URL">
                {copied ? <CheckIcon className="size-4" /> : <CopyIcon className="size-4" />}
              </Button>
            </div>
          )}
        </Field>
      </Section>
      <Section title="Parameters">
        <Field label="HTTP Method" hint="The request body becomes the run's input. For GET, the query string is passed as JSON.">
          {(id) => (
            <Select value={data.method} onValueChange={(value) => onChange({ method: value as WebhookNodeData["method"] })}>
              <SelectTrigger id={id}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WEBHOOK_METHODS.map((method) => (
                  <SelectItem key={method} value={method}>
                    {method}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      </Section>
      <p className="rounded-xl bg-muted px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
        Each call runs the workflow once and spends 1 credit (free with your own API key). The caller gets the
        workflow&apos;s answer back as JSON.
      </p>
    </div>
  );
}
