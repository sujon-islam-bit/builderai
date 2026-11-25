"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { connectGoogleStatus } from "@/lib/actions/credentials";
import type { GoogleSheetsNodeData } from "@/lib/agents/schema";
import { Field, Section } from "./fields";

/**
 * Google Sheets step settings. There is no account picker here: the step
 * uses the Google account the user connected through the BuilderAI
 * Connect service (Credentials page) — one connection covers the whole
 * Google family.
 */

const TEMPLATE_HINT = "You can use {{input}}, {{lastOutput}} and {{variables}}.";

export function GoogleSheetsConfig({
  data,
  onChange,
}: {
  data: GoogleSheetsNodeData;
  onChange: (patch: Partial<GoogleSheetsNodeData>) => void;
}) {
  const [status, setStatus] = useState<{ configured: boolean; connected: boolean } | null>(null);

  useEffect(() => {
    let live = true;
    connectGoogleStatus()
      .then((s) => {
        if (live) setStatus(s);
      })
      .catch(() => {
        if (live) setStatus({ configured: false, connected: false });
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="grid gap-5">
      <Section title="Google Sheets">
        {status === null ? (
          <p className="text-xs text-muted-foreground">Checking your Google connection…</p>
        ) : status.connected ? (
          <p className="rounded-lg border border-green-600/30 bg-green-600/5 px-3 py-2 text-xs text-green-700 dark:text-green-400">
            Your Google account is connected — this step will use it.
          </p>
        ) : (
          <div className="grid gap-2 rounded-lg border px-3 py-2.5">
            <p className="text-xs text-muted-foreground">
              {status.configured
                ? "No Google account is connected through the Connect service yet, so this step cannot run."
                : "Google connections are not switched on for this workspace yet, so this step cannot run."}
            </p>
            <Link href="/personal/credentials" className="w-fit rounded-md border px-3 py-1.5 text-xs font-medium shadow-sm hover:bg-muted">
              Connect your Google account first (Credentials page)
            </Link>
          </div>
        )}
        <Field label="Operation *">
          {(id) => (
            <Select value={data.operation} onValueChange={(v) => onChange({ operation: v as GoogleSheetsNodeData["operation"] })}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="readRows">Read rows</SelectItem>
                <SelectItem value="appendRow">Append row</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field label="Spreadsheet ID *" hint="The long code in the spreadsheet's web address, after /spreadsheets/d/.">
          {(id) => (
            <Input
              id={id}
              value={data.spreadsheetId}
              onChange={(e) => onChange({ spreadsheetId: e.target.value })}
              placeholder="e.g. 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
            />
          )}
        </Field>
        <Field label="Range *" hint={`A1 notation, for example Sheet1!A1:Z100. ${TEMPLATE_HINT}`}>
          {(id) => <Input id={id} value={data.range} onChange={(e) => onChange({ range: e.target.value })} placeholder="A1:Z100" />}
        </Field>
        {data.operation === "appendRow" ? (
          <Field label="Values *" hint={`The new row as one line of comma-separated values. ${TEMPLATE_HINT}`}>
            {(id) => (
              <Input id={id} value={data.values} onChange={(e) => onChange({ values: e.target.value })} placeholder="e.g. Apples, 12, In stock" />
            )}
          </Field>
        ) : null}
      </Section>
    </div>
  );
}
