"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { listDataTables, type DataTableSummary } from "@/lib/actions/data-tables";
import type { DatatableNodeData } from "@/lib/agents/schema";
import { Field, Section } from "./fields";

function PlainNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-muted/60 px-3 py-2 text-[13px] leading-relaxed text-muted-foreground">{children}</p>;
}

/**
 * Settings for the Data Table block: pick one of the user's tables, choose
 * what to do with its rows, and (for update/delete) the filter that keeps
 * the block from touching every row.
 */
export function DatatableConfig({
  data,
  onChange,
}: {
  data: DatatableNodeData;
  onChange: (patch: Partial<DatatableNodeData>) => void;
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

  const chosen = tables?.find((t) => t.id === data.tableId) ?? null;
  const columns = chosen?.columns ?? [];
  const isWrite = data.operation === "insert" || data.operation === "update";
  const needsFilter = data.operation !== "insert";

  return (
    <div className="grid gap-6">
      <Section title="Data Table">
        <PlainNote>
          This block works with one of your own tables — read its rows, add a row, or change rows.
        </PlainNote>
        <Field label="Name">
          {(id) => (
            <Input id={id} value={data.label} maxLength={80} onChange={(e) => onChange({ label: e.target.value })} />
          )}
        </Field>
        <Field label="Table" hint="Tables live under Overview → Data tables.">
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
              <Select
                value={data.tableId || undefined}
                onValueChange={(v) => onChange({ tableId: v, filterColumn: "" })}
              >
                <SelectTrigger id={id} className="w-full">
                  <SelectValue placeholder="Choose a table" />
                </SelectTrigger>
                <SelectContent>
                  {tables.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name} ({t.rowCount} row{t.rowCount === 1 ? "" : "s"})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )
          }
        </Field>
        {data.tableId && tables !== null && !chosen && (
          <p className="text-sm text-destructive">The table this block points at no longer exists — pick another.</p>
        )}
        <Field label="Operation" hint="Get hands the rows to the next step as JSON items.">
          {(id) => (
            <Select value={data.operation} onValueChange={(v) => onChange({ operation: v as DatatableNodeData["operation"] })}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="get">Get rows — read the table</SelectItem>
                <SelectItem value="insert">Insert row — add one row</SelectItem>
                <SelectItem value="update">Update rows — change matching rows</SelectItem>
                <SelectItem value="delete">Delete rows — remove matching rows</SelectItem>
              </SelectContent>
            </Select>
          )}
        </Field>

        {needsFilter && (
          <>
            <Field
              label="Only rows where…"
              hint={
                data.operation === "get"
                  ? "Leave the column empty to read every row."
                  : "A filter is required here, so the block can never change every row by accident."
              }
            >
              {(id) => (
                <Select
                  value={data.filterColumn || "__none__"}
                  onValueChange={(v) => onChange({ filterColumn: v === "__none__" ? "" : v })}
                >
                  <SelectTrigger id={id} className="w-full">
                    <SelectValue placeholder="Choose a column" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">No filter</SelectItem>
                    {columns.map((c) => (
                      <SelectItem key={c.name} value={c.name}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
            {data.filterColumn && (
              <Field label="…equals" hint="You can use {{input}}, {{variables}} and {{$vars.key}} here.">
                {(id) => (
                  <Input
                    id={id}
                    value={data.filterValue}
                    maxLength={2000}
                    placeholder="e.g. pending"
                    onChange={(e) => onChange({ filterValue: e.target.value })}
                  />
                )}
              </Field>
            )}
          </>
        )}

        {isWrite && (
          <Field
            label="Values"
            hint="One per line, like: email = {{input}}. Columns that don't exist in the table are ignored when the row is saved."
          >
            {(id) => (
              <Textarea
                id={id}
                value={data.valuesText}
                rows={5}
                maxLength={10_000}
                placeholder={"name = {{input}}\nstatus = new"}
                onChange={(e) => onChange({ valuesText: e.target.value })}
              />
            )}
          </Field>
        )}

        {data.operation === "get" && (
          <Field label="Max rows">
            {(id) => (
              <Input
                id={id}
                type="number"
                min={1}
                max={1000}
                value={data.limit}
                onChange={(e) => onChange({ limit: Math.min(1000, Math.max(1, Number(e.target.value) || 100)) })}
              />
            )}
          </Field>
        )}
      </Section>
    </div>
  );
}
