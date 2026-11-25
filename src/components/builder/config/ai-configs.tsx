"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CLAUDE_MODELS } from "@/lib/agents/models";
import {
  AGGREGATIONS,
  type AggregateNodeData,
  type InfoExtractorNodeData,
  type SummarizerNodeData,
  type TextClassifierNodeData,
  type TextSource,
} from "@/lib/agents/schema";
import { Field, Section } from "./fields";

/* Shared bits (mirroring logic-configs' style) */

function NameField({ value, onChange }: { value: string; onChange: (label: string) => void }) {
  return (
    <Field label="Name">
      {(id) => <Input id={id} value={value} maxLength={80} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

const SOURCE_OPTIONS: { value: TextSource; label: string }[] = [
  { value: "text", label: "The flowing text" },
  { value: "input", label: "The user's message" },
  { value: "last_output", label: "The last agent's answer" },
  { value: "var", label: "A variable" },
];

function SourceFields({
  source,
  varName,
  onChange,
}: {
  source: TextSource;
  varName: string;
  onChange: (patch: { source?: TextSource; varName?: string }) => void;
}) {
  return (
    <>
      <Field label="Read from" hint="The flowing text starts as the user's message; Set, Code and agent steps can rewrite it.">
        {(id) => (
          <Select value={source} onValueChange={(v) => onChange({ source: v as TextSource })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {SOURCE_OPTIONS.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </Field>
      {source === "var" && (
        <Field label="Variable name">
          {(id) => <Input id={id} value={varName} maxLength={60} onChange={(e) => onChange({ varName: e.target.value })} />}
        </Field>
      )}
    </>
  );
}

function ModelField({ value, onChange }: { value: string; onChange: (model: string) => void }) {
  return (
    <Field label="Model" hint="Runs on the workspace AI model — no separate model step to wire, unlike n8n.">
      {(id) => (
        <Select value={value} onValueChange={onChange}>
          <SelectTrigger id={id} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {CLAUDE_MODELS.map((m) => (
              <SelectItem key={m.id} value={m.id}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </Field>
  );
}

function ToggleField({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <Field label={label} hint={hint}>
      {() => <Switch checked={value} onCheckedChange={onChange} />}
    </Field>
  );
}

function TextTemplateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Field label={label} hint="Leave empty to use the text from 'Read from'. {{input}}, {{text}} and {{variable}} placeholders work.">
      {(id) => (
        <Textarea id={id} value={value} maxLength={8000} rows={3} onChange={(e) => onChange(e.target.value)} placeholder="Empty = the flowing text" />
      )}
    </Field>
  );
}

/* — Text Classifier — */

export function ClassifierConfig({
  data,
  onChange,
  onCategoryRemoved,
}: {
  data: TextClassifierNodeData;
  onChange: (patch: Partial<TextClassifierNodeData>) => void;
  onCategoryRemoved: (categoryId: string) => void;
}) {
  const updateCategory = (index: number, patch: Partial<TextClassifierNodeData["categories"][number]>) =>
    onChange({ categories: data.categories.map((c, i) => (i === index ? { ...c, ...patch } : c)) });

  return (
    <Section title="Text Classifier">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
      <TextTemplateField label="Text to classify" value={data.text} onChange={(text) => onChange({ text })} />
      <div className="grid gap-3">
        <p className="text-xs font-medium text-muted-foreground">Categories</p>
        {data.categories.map((c, index) => (
          <div key={c.id} className="grid gap-2 rounded-lg border p-2.5">
            <div className="flex items-center gap-1.5">
              <Input
                value={c.label}
                maxLength={60}
                onChange={(e) => updateCategory(index, { label: e.target.value })}
                className="h-8 flex-1 text-xs font-medium"
                aria-label="Category name"
                placeholder="Category name"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={data.categories.length <= 1}
                onClick={() => {
                  onChange({ categories: data.categories.filter((_, i) => i !== index) });
                  onCategoryRemoved(c.id);
                }}
                aria-label="Remove category"
              >
                <XIcon />
              </Button>
            </div>
            <Textarea
              value={c.description}
              maxLength={500}
              rows={2}
              onChange={(e) => updateCategory(index, { description: e.target.value })}
              className="text-xs"
              aria-label="Category description"
              placeholder="When does a text belong here? (helps the AI decide)"
            />
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={data.categories.length >= 12}
          onClick={() =>
            onChange({
              categories: [
                ...data.categories,
                { id: `category_${Math.random().toString(36).slice(2, 7)}`, label: `Category ${data.categories.length + 1}`, description: "" },
              ],
            })
          }
        >
          <PlusIcon /> Add category
        </Button>
      </div>
      <Field label="When no clear match">
        {(id) => (
          <Select value={data.whenNoMatch} onValueChange={(v) => onChange({ whenNoMatch: v as TextClassifierNodeData["whenNoMatch"] })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="discard">Discard — end this path</SelectItem>
              <SelectItem value="other">Output on an extra 'Other' branch</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      <ToggleField label="Allow multiple classes" hint="The text can belong to more than one category; the run follows the first match." value={data.allowMultiple} onChange={(allowMultiple) => onChange({ allowMultiple })} />
      <ToggleField label="Include confidence scores" value={data.includeConfidence} onChange={(includeConfidence) => onChange({ includeConfidence })} />
      <ToggleField label="Enable auto-fixing" hint="If the model replies with broken JSON, ask it once to fix the reply." value={data.autoFix} onChange={(autoFix) => onChange({ autoFix })} />
      <Field label="System prompt template" hint="{categories} is replaced with your category names.">
        {(id) => (
          <Textarea id={id} value={data.systemPromptTemplate} maxLength={4000} rows={3} onChange={(e) => onChange({ systemPromptTemplate: e.target.value })} className="text-xs" />
        )}
      </Field>
      <ModelField value={data.model} onChange={(model) => onChange({ model })} />
    </Section>
  );
}

/* — Information Extractor — */

const ATTR_TYPES = [
  { value: "string", label: "String" },
  { value: "number", label: "Number" },
  { value: "boolean", label: "Boolean" },
  { value: "date", label: "Date" },
] as const;

export function ExtractorConfig({
  data,
  onChange,
}: {
  data: InfoExtractorNodeData;
  onChange: (patch: Partial<InfoExtractorNodeData>) => void;
}) {
  const updateAttr = (index: number, patch: Partial<InfoExtractorNodeData["attributes"][number]>) =>
    onChange({ attributes: data.attributes.map((a, i) => (i === index ? { ...a, ...patch } : a)) });

  return (
    <Section title="Information Extractor">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
      <TextTemplateField label="Text" value={data.text} onChange={(text) => onChange({ text })} />
      <Field label="Schema type">
        {(id) => (
          <Select value={data.schemaType} onValueChange={(v) => onChange({ schemaType: v as InfoExtractorNodeData["schemaType"] })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="descriptions">From attribute descriptions</SelectItem>
              <SelectItem value="jsonExample">Generate from a JSON example</SelectItem>
              <SelectItem value="jsonSchema">Define using JSON Schema</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      {data.schemaType === "descriptions" && (
        <div className="grid gap-3">
          <p className="text-xs font-medium text-muted-foreground">Attributes</p>
          {data.attributes.map((a, index) => (
            <div key={index} className="grid gap-2 rounded-lg border p-2.5">
              <div className="flex items-center gap-1.5">
                <Input
                  value={a.name}
                  maxLength={60}
                  onChange={(e) => updateAttr(index, { name: e.target.value })}
                  className="h-8 flex-1 font-mono text-xs"
                  aria-label="Attribute name"
                  placeholder="e.g. company_name"
                />
                <Select value={a.type} onValueChange={(v) => updateAttr(index, { type: v as typeof a.type })}>
                  <SelectTrigger className="h-8 w-28 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ATTR_TYPES.map((t) => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => onChange({ attributes: data.attributes.filter((_, i) => i !== index) })}
                  aria-label="Remove attribute"
                >
                  <XIcon />
                </Button>
              </div>
              <Textarea
                value={a.description}
                maxLength={500}
                rows={2}
                onChange={(e) => updateAttr(index, { description: e.target.value })}
                className="text-xs"
                aria-label="Attribute description"
                placeholder="Add description for the attribute"
              />
              <label className="flex items-center gap-2 text-xs text-muted-foreground">
                <Switch checked={a.required} onCheckedChange={(required) => updateAttr(index, { required })} /> Required
              </label>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={data.attributes.length >= 20}
            onClick={() => onChange({ attributes: [...data.attributes, { name: "", type: "string" as const, description: "", required: false }] })}
          >
            <PlusIcon /> Add attribute
          </Button>
        </div>
      )}
      {data.schemaType === "jsonExample" && (
        <Field label="JSON example" hint="An example object with the fields (and value types) to extract.">
          {(id) => (
            <Textarea id={id} value={data.exampleJson} maxLength={8000} rows={5} onChange={(e) => onChange({ exampleJson: e.target.value })} className="font-mono text-xs" placeholder='{"company_name": "Acme", "amount": 120}' />
          )}
        </Field>
      )}
      {data.schemaType === "jsonSchema" && (
        <Field label="JSON Schema" hint="A JSON Schema object; its properties are the fields to extract.">
          {(id) => (
            <Textarea id={id} value={data.jsonSchemaText} maxLength={8000} rows={5} onChange={(e) => onChange({ jsonSchemaText: e.target.value })} className="font-mono text-xs" placeholder='{"type": "object", "properties": {...}}' />
          )}
        </Field>
      )}
      <Field label="System prompt template">
        {(id) => (
          <Textarea id={id} value={data.systemPromptTemplate} maxLength={4000} rows={3} onChange={(e) => onChange({ systemPromptTemplate: e.target.value })} className="text-xs" />
        )}
      </Field>
      <ModelField value={data.model} onChange={(model) => onChange({ model })} />
    </Section>
  );
}

/* — Summarize Text — */

export function SummarizerConfig({
  data,
  onChange,
}: {
  data: SummarizerNodeData;
  onChange: (patch: Partial<SummarizerNodeData>) => void;
}) {
  return (
    <Section title="Summarize Text">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
      <TextTemplateField label="Text to summarize" value={data.text} onChange={(text) => onChange({ text })} />
      <Field label="Length">
        {(id) => (
          <Select value={data.length} onValueChange={(v) => onChange({ length: v as SummarizerNodeData["length"] })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="short">Short — 1–2 sentences</SelectItem>
              <SelectItem value="medium">Medium — a short paragraph</SelectItem>
              <SelectItem value="detailed">Detailed — all key points</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      <Field label="Instructions" hint="Optional: tone, focus or language for the summary.">
        {(id) => (
          <Textarea id={id} value={data.instructions} maxLength={2000} rows={2} onChange={(e) => onChange({ instructions: e.target.value })} placeholder="e.g. Keep all names and numbers" />
        )}
      </Field>
      <ModelField value={data.model} onChange={(model) => onChange({ model })} />
    </Section>
  );
}

/* — Summarize (data) — */

const AGGREGATION_LABELS: Record<(typeof AGGREGATIONS)[number], string> = {
  append: "Append",
  average: "Average",
  concatenate: "Concatenate",
  count: "Count",
  countUnique: "Count Unique",
  max: "Max",
  min: "Min",
  sum: "Sum",
};

export function AggregateConfig({
  data,
  onChange,
}: {
  data: AggregateNodeData;
  onChange: (patch: Partial<AggregateNodeData>) => void;
}) {
  const updateField = (index: number, patch: Partial<AggregateNodeData["fields"][number]>) =>
    onChange({ fields: data.fields.map((f, i) => (i === index ? { ...f, ...patch } : f)) });

  return (
    <Section title="Summarize">
      <NameField value={data.label} onChange={(label) => onChange({ label })} />
      <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
      <div className="grid gap-3">
        <p className="text-xs font-medium text-muted-foreground">Fields to summarize</p>
        {data.fields.map((f, index) => (
          <div key={index} className="grid gap-2 rounded-lg border p-2.5">
            <div className="flex items-center gap-1.5">
              <Select value={f.aggregation} onValueChange={(v) => updateField(index, { aggregation: v as typeof f.aggregation })}>
                <SelectTrigger className="h-8 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AGGREGATIONS.map((a) => (
                    <SelectItem key={a} value={a}>
                      {AGGREGATION_LABELS[a]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                value={f.field}
                maxLength={120}
                onChange={(e) => updateField(index, { field: e.target.value })}
                className="h-8 flex-1 font-mono text-xs"
                aria-label="Field name"
                placeholder="e.g. cost"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={data.fields.length <= 1}
                onClick={() => onChange({ fields: data.fields.filter((_, i) => i !== index) })}
                aria-label="Remove field"
              >
                <XIcon />
              </Button>
            </div>
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={f.includeEmpty} onCheckedChange={(includeEmpty) => updateField(index, { includeEmpty })} /> Include empty values
            </label>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={data.fields.length >= 10}
          onClick={() => onChange({ fields: [...data.fields, { aggregation: "count" as const, field: "", includeEmpty: false }] })}
        >
          <PlusIcon /> Add field
        </Button>
      </div>
      <Field label="Fields to split by" hint="Comma-separated field names to group by. Empty = everything in one group.">
        {(id) => <Input id={id} value={data.splitBy} maxLength={300} onChange={(e) => onChange({ splitBy: e.target.value })} placeholder="e.g. country, city" className="font-mono text-xs" />}
      </Field>
      <Field label="Output format">
        {(id) => (
          <Select value={data.outputFormat} onValueChange={(v) => onChange({ outputFormat: v as AggregateNodeData["outputFormat"] })}>
            <SelectTrigger id={id} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="separate">Each split in a separate item</SelectItem>
              <SelectItem value="single">All splits in a single item</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      <ToggleField label="Ignore items without valid fields to group by" value={data.ignoreInvalid} onChange={(ignoreInvalid) => onChange({ ignoreInvalid })} />
      <ToggleField label="Disable dot notation" hint="Off = a field like address.city reads inside nested objects." value={data.disableDotNotation} onChange={(disableDotNotation) => onChange({ disableDotNotation })} />
    </Section>
  );
}
