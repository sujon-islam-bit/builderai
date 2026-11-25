"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import type {
  CodeNodeData,
  ConditionOperator,
  DatetimeNodeData,
  IfNodeData,
  LoopNodeData,
  MergeNodeData,
  NoopNodeData,
  SetNodeData,
  ApprovalNodeData,
  StopNodeData,
  SwitchNodeData,
  TextSource,
  WaitNodeData,
} from "@/lib/agents/schema";
import { Field, Section } from "./fields";

/* — Shared bits — */

const OPERATOR_OPTIONS: { value: ConditionOperator; label: string }[] = [
  { value: "contains", label: "Contains" },
  { value: "not_contains", label: "Does not contain" },
  { value: "equals", label: "Equals (exact)" },
  { value: "not_equals", label: "Does not equal" },
  { value: "starts_with", label: "Starts with" },
  { value: "ends_with", label: "Ends with" },
  { value: "is_empty", label: "Is empty" },
  { value: "is_not_empty", label: "Is not empty" },
  { value: "greater_than", label: "Greater than" },
  { value: "less_than", label: "Less than" },
];

const SOURCE_OPTIONS: { value: TextSource; label: string }[] = [
  { value: "text", label: "The flowing text" },
  { value: "input", label: "The user's message" },
  { value: "last_output", label: "The last agent's answer" },
  { value: "var", label: "A variable" },
];

function NameField({ value, onChange }: { value: string; onChange: (label: string) => void }) {
  return (
    <Field label="Name">
      {(id) => <Input id={id} value={value} maxLength={80} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

function OperatorField({ value, onChange }: { value: ConditionOperator; onChange: (op: ConditionOperator) => void }) {
  return (
    <Field label="Check">
      {(id) => (
        <Select value={value} onValueChange={(v) => onChange(v as ConditionOperator)}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {OPERATOR_OPTIONS.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  );
}

function SourceFields({
  source,
  varName,
  onChange,
  allowVar = true,
}: {
  source: TextSource;
  varName: string;
  onChange: (patch: { source?: TextSource; varName?: string }) => void;
  allowVar?: boolean;
}) {
  const options = allowVar ? SOURCE_OPTIONS : SOURCE_OPTIONS.filter((o) => o.value !== "var");
  return (
    <>
      <Field label="Read from" hint="The flowing text starts as the user's message; Set, Code and agent steps can rewrite it.">
        {(id) => (
          <Select value={source} onValueChange={(v) => onChange({ source: v as TextSource })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      {allowVar && source === "var" && (
        <Field label="Variable name">
          {(id) => (
            <Input
              id={id}
              value={varName}
              maxLength={60}
              onChange={(e) => onChange({ varName: e.target.value })}
              placeholder="result"
              className="font-mono text-xs"
            />
          )}
        </Field>
      )}
    </>
  );
}

function ValueField({ value, onChange, hidden }: { value: string; onChange: (v: string) => void; hidden?: boolean }) {
  if (hidden) return null;
  return (
    <Field label="Compare with" hint="Text checks ignore upper/lower case, except Equals.">
      {(id) => <Input id={id} value={value} maxLength={2000} onChange={(e) => onChange(e.target.value)} placeholder="hello" />}
    </Field>
  );
}

/* — If — */

export function IfConfig({ data, onChange }: { data: IfNodeData; onChange: (patch: Partial<IfNodeData>) => void }) {
  return (
    <Section title="If">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
      <OperatorField value={data.operator} onChange={(operator) => onChange({ operator })} />
      <ValueField value={data.value} onChange={(value) => onChange({ value })} hidden={data.operator === "is_empty" || data.operator === "is_not_empty"} />
      <p className="text-[11px] text-muted-foreground">
        When the check passes, the run takes the <strong>True</strong> path; otherwise the <strong>False</strong> path.
      </p>
    </Section>
  );
}

/* — Switch — */

export function SwitchConfig({
  data,
  onChange,
  onCaseRemoved,
}: {
  data: SwitchNodeData;
  onChange: (patch: Partial<SwitchNodeData>) => void;
  onCaseRemoved: (caseId: string) => void;
}) {
  const updateCase = (index: number, patch: Partial<SwitchNodeData["cases"][number]>) =>
    onChange({ cases: data.cases.map((c, i) => (i === index ? { ...c, ...patch } : c)) });

  return (
    <Section title="Switch">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
      <div className="grid gap-3">
        {data.cases.map((c, index) => (
          <div key={c.id} className="grid gap-2 rounded-lg border p-2.5">
            <div className="flex items-center gap-1.5">
              <Input
                value={c.label}
                maxLength={60}
                onChange={(e) => updateCase(index, { label: e.target.value })}
                className="h-8 flex-1 text-xs font-medium"
                aria-label="Case name"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={data.cases.length <= 1}
                onClick={() => {
                  onChange({ cases: data.cases.filter((_, i) => i !== index) });
                  onCaseRemoved(c.id);
                }}
                aria-label="Remove case"
              >
                <XIcon />
              </Button>
            </div>
            <OperatorField value={c.operator} onChange={(operator) => updateCase(index, { operator })} />
            {c.operator !== "is_empty" && c.operator !== "is_not_empty" && (
              <Input
                value={c.value}
                maxLength={2000}
                onChange={(e) => updateCase(index, { value: e.target.value })}
                placeholder="Compare with…"
                className="h-8 text-xs"
                aria-label="Case value"
              />
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={data.cases.length >= 8}
          onClick={() =>
            onChange({
              cases: [
                ...data.cases,
                {
                  id: `case_${Math.random().toString(36).slice(2, 7)}`,
                  label: `Case ${data.cases.length + 1}`,
                  operator: "contains" as ConditionOperator,
                  value: "",
                },
              ],
            })
          }
        >
          <PlusIcon /> Add case
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        The first case whose check passes wins. If none pass, the run takes the <strong>Default</strong> path.
      </p>
    </Section>
  );
}

/* — Set — */

export function SetConfig({ data, onChange }: { data: SetNodeData; onChange: (patch: Partial<SetNodeData>) => void }) {
  const updateField = (index: number, patch: Partial<SetNodeData["fields"][number]>) =>
    onChange({ fields: data.fields.map((f, i) => (i === index ? { ...f, ...patch } : f)) });

  return (
    <Section title="Set">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <div className="grid gap-1.5">
        {data.fields.map((f, index) => (
          <div key={index} className="flex gap-1.5">
            <Input
              value={f.name}
              onChange={(e) => updateField(index, { name: e.target.value })}
              placeholder="name"
              className="h-8 w-2/5 font-mono text-xs"
              aria-label="Variable name"
            />
            <Input
              value={f.value}
              onChange={(e) => updateField(index, { value: e.target.value })}
              placeholder="value or {{template}}"
              className="h-8 flex-1 font-mono text-xs"
              aria-label="Variable value"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={data.fields.length <= 1}
              onClick={() => onChange({ fields: data.fields.filter((_, i) => i !== index) })}
              aria-label="Remove value"
            >
              <XIcon />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={data.fields.length >= 10}
          onClick={() => onChange({ fields: [...data.fields, { name: "", value: "" }] })}
        >
          <PlusIcon /> Add value
        </Button>
      </div>
      <Field
        label="Replace the flowing text with"
        hint="Optional. Use {{input}}, {{text}}, {{lastOutput}} or {{yourVariable}}. Later steps and If/Switch checks read the flowing text."
      >
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            maxLength={4000}
            value={data.outputTemplate}
            onChange={(e) => onChange({ outputTemplate: e.target.value })}
            placeholder="Leave empty to keep the text as it is"
            className="font-mono text-xs"
          />
        )}
      </Field>
    </Section>
  );
}

/* — Code — */

export function CodeConfig({ data, onChange }: { data: CodeNodeData; onChange: (patch: Partial<CodeNodeData>) => void }) {
  return (
    <Section title="Code">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <Field
        label="JavaScript"
        hint="You get input, text, lastOutput and vars. Return a value to replace the flowing text, or set vars.name to keep values for later steps. Runs in a small sandbox with a 1 second limit."
      >
        {(id) => (
          <Textarea
            id={id}
            rows={10}
            maxLength={20_000}
            value={data.code}
            onChange={(e) => onChange({ code: e.target.value })}
            className="font-mono text-xs"
            spellCheck={false}
          />
        )}
      </Field>
    </Section>
  );
}

/* — Wait — */

export function WaitConfig({ data, onChange }: { data: WaitNodeData; onChange: (patch: Partial<WaitNodeData>) => void }) {
  return (
    <Section title="Wait">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <Field label="Pause for (seconds)" hint="The run pauses here, up to 120 seconds.">
        {(id) => (
          <Input
            id={id}
            type="number"
            min={1}
            max={120}
            value={data.seconds}
            onChange={(e) => onChange({ seconds: Math.min(120, Math.max(1, Number(e.target.value) || 1)) })}
          />
        )}
      </Field>
    </Section>
  );
}

/* — Loop — */

export function LoopConfig({ data, onChange }: { data: LoopNodeData; onChange: (patch: Partial<LoopNodeData>) => void }) {
  return (
    <Section title="Loop">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <SourceFields
        source={data.source}
        varName=""
        onChange={(patch) => {
          if (patch.source && patch.source !== "var") onChange({ source: patch.source });
        }}
        allowVar={false}
      />
      <Field label="At most this many items" hint="The text is split into lines; each line runs the Loop path once.">
        {(id) => (
          <Input
            id={id}
            type="number"
            min={1}
            max={10}
            value={data.maxItems}
            onChange={(e) => onChange({ maxItems: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })}
          />
        )}
      </Field>
      <p className="text-[11px] text-muted-foreground">
        Connect the <strong>Loop</strong> path to the steps for each item, and wire the last step <strong>back into this Loop</strong>.
        When every line is done, the run continues on the <strong>Done</strong> path.
      </p>
    </Section>
  );
}

/* — Date & Time — */

export function DatetimeConfig({ data, onChange }: { data: DatetimeNodeData; onChange: (patch: Partial<DatetimeNodeData>) => void }) {
  return (
    <Section title="Date & Time">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <Field label="Do this">
        {(id) => (
          <Select value={data.operation} onValueChange={(v) => onChange({ operation: v as DatetimeNodeData["operation"] })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="now">Use the current date & time</SelectItem>
              <SelectItem value="format">Reformat the date in the flowing text</SelectItem>
              <SelectItem value="add">Add time to a date</SelectItem>
              <SelectItem value="subtract">Subtract time from a date</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      {(data.operation === "add" || data.operation === "subtract") && (
        <div className="flex gap-1.5">
          <Field label="Amount" className="flex-1">
            {(id) => (
              <Input
                id={id}
                type="number"
                min={0}
                max={100_000}
                value={data.amount}
                onChange={(e) => onChange({ amount: Math.max(0, Number(e.target.value) || 0) })}
              />
            )}
          </Field>
          <Field label="Unit" className="flex-1">
            {(id) => (
              <Select value={data.unit} onValueChange={(v) => onChange({ unit: v as DatetimeNodeData["unit"] })}>
                <SelectTrigger id={id} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="minutes">Minutes</SelectItem>
                  <SelectItem value="hours">Hours</SelectItem>
                  <SelectItem value="days">Days</SelectItem>
                  <SelectItem value="weeks">Weeks</SelectItem>
                  <SelectItem value="months">Months</SelectItem>
                </SelectContent>
              </Select>
            )}
          </Field>
        </div>
      )}
      <Field label="Write it as" hint="Times are in UTC. The result replaces the flowing text.">
        {(id) => (
          <Select value={data.format} onValueChange={(v) => onChange({ format: v as DatetimeNodeData["format"] })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="readable">Readable — 25 Nov 2026, 9:41 am</SelectItem>
              <SelectItem value="date">Date — 2026-11-25</SelectItem>
              <SelectItem value="time">Time — 09:41</SelectItem>
              <SelectItem value="datetime">Date + time — 2026-11-25 09:41</SelectItem>
              <SelectItem value="iso">Full ISO — 2026-11-25T09:41:00.000Z</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
    </Section>
  );
}

/* — Merge / No Operation / Stop — */

export function MergeConfig({ data, onChange }: { data: MergeNodeData; onChange: (patch: Partial<MergeNodeData>) => void }) {
  return (
    <Section title="Merge">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <p className="text-[11px] text-muted-foreground">
        Joins separate paths back into one. Whichever path arrives here continues to the next step; nothing is changed on the way.
      </p>
    </Section>
  );
}

export function NoopConfig({ data, onChange }: { data: NoopNodeData; onChange: (patch: Partial<NoopNodeData>) => void }) {
  return (
    <Section title="No operation">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <p className="text-[11px] text-muted-foreground">
        Does nothing and passes the text through unchanged. Handy as a placeholder while you design a flow.
      </p>
    </Section>
  );
}

export function ApprovalConfig({ data, onChange }: { data: ApprovalNodeData; onChange: (patch: Partial<ApprovalNodeData>) => void }) {
  return (
    <Section title="Human approval">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <Field label="Question" hint="Shown in the Inbox. The run pauses here until someone approves or rejects it there, then continues down that output.">
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            maxLength={1000}
            value={data.message}
            onChange={(e) => onChange({ message: e.target.value })}
            placeholder="Approve this step?"
          />
        )}
      </Field>
      <p className="text-[11px] text-muted-foreground">
        Wire the Approved output to what should happen on a yes, and the Rejected output for a no. Leave one unwired to end the run there.
      </p>
    </Section>
  );
}

export function StopConfig({ data, onChange }: { data: StopNodeData; onChange: (patch: Partial<StopNodeData>) => void }) {
  return (
    <Section title="Stop">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <Field label="Message" hint="Becomes the run's final text. Steps wired after a Stop never run.">
        {(id) => (
          <Textarea
            id={id}
            rows={2}
            maxLength={1000}
            value={data.message}
            onChange={(e) => onChange({ message: e.target.value })}
            placeholder="Stopped: nothing more to do."
          />
        )}
      </Field>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium">Record the run as failed</p>
          <p className="text-[11px] text-muted-foreground">On: the run shows as an error in Executions. Off: it ends as a success.</p>
        </div>
        <Switch checked={data.failRun} onCheckedChange={(checked) => onChange({ failRun: checked })} aria-label="Record the run as failed" />
      </div>
    </Section>
  );
}
