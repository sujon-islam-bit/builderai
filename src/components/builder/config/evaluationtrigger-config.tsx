"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { listDataTables, type DataTableSummary } from "@/lib/actions/data-tables";
import type { EvaluationtriggerNodeData } from "@/lib/agents/schema";
import { Field, Section } from "./fields";

function PlainNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-muted/60 px-3 py-2 text-[13px] leading-relaxed text-muted-foreground">{children}</p>;
}

/**
 * Settings for the Evaluation Trigger: pick the data table that holds the
 * test dataset. An evaluation run starts here and runs the workflow once
 * per row, in order.
 */
export function EvaluationtriggerConfig({
  data,
  onChange,
}: {
  data: EvaluationtriggerNodeData;
  onChange: (patch: Partial<EvaluationtriggerNodeData>) => void;
}) {
  const [tables, setTables] = useState<DataTableSummary[] | null>(null);

  useEffect(() => {
    let live = true;
    listDataTables()
      .then((rows) => {
        if (live) setTables(rows);
      })
      .catch(() => {
        if (live) setTables([]);
      });
    return () => {
      live = false;
    };
  }, []);

  return (
    <div className="grid gap-6">
      <Section title="Test dataset">
        <PlainNote>
          When you run an evaluation, the workflow runs once for each row of this table — the
          row&apos;s text becomes the run&apos;s input.
        </PlainNote>
        <Field label="Name">
          {(id) => (
            <Input id={id} value={data.label} maxLength={80} onChange={(e) => onChange({ label: e.target.value })} />
          )}
        </Field>
        <Field label="Data table" hint="One input per row. Tables live under Overview → Data tables.">
          {(id) =>
            tables === null ? (
              <p className="text-sm text-muted-foreground">Loading your tables…</p>
            ) : tables.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                You have no data tables yet.{" "}
                <Link href="/dashboard/datatables" className="font-medium text-primary underline underline-offset-2">
                  Create one first
                </Link>
                .
              </p>
            ) : (
              <Select value={data.tableId || undefined} onValueChange={(v) => onChange({ tableId: v })}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue placeholder="Choose..." />
                </SelectTrigger>
                <SelectContent>
                  {tables.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} ({t.rowCount} {t.rowCount === 1 ? "row" : "rows"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          }
        </Field>
        <Field label="Limit rows" hint="Only test the first rows of the table.">
          {(id) => (
            <Switch id={id} checked={data.limitRows} onCheckedChange={(limitRows) => onChange({ limitRows })} />
          )}
        </Field>
        {data.limitRows && (
          <Field label="Max rows to process">
            {(id) => (
              <Input
                id={id}
                type="number"
                min={1}
                max={200}
                value={data.maxRows}
                onChange={(e) => onChange({ maxRows: Math.max(1, Math.min(200, Number(e.target.value) || 10)) })}
              />
            )}
          </Field>
        )}
      </Section>
    </div>
  );
}
