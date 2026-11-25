"use client";

import { PlusIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  FILTER_OPERATORS,
  type CompressionNodeData,
  type CryptoNodeData,
  type DedupeNodeData,
  type EditimageNodeData,
  type FromfileNodeData,
  type TofileNodeData,
  type FilterNodeData,
  type FilterOperator,
  type HtmlNodeData,
  type LimitNodeData,
  type MarkdownNodeData,
  type RenamekeysNodeData,
  type SortNodeData,
  type SplitoutNodeData,
  type TextSource,
  type XmlNodeData,
} from "@/lib/agents/schema";
import { Field, Section } from "./fields";

/* Config panels for the data-transformation batch (clone item 3). Style
   mirrors ai-configs / logic-configs. */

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
      <Field label="Read items from" hint="The input must be JSON items, like [{...}, {...}] — the output of a Set, Code or Summarize step works.">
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

function RowShell({ children, onRemove }: { children: React.ReactNode; onRemove: () => void }) {
  return (
    <div className="grid gap-2 rounded-lg border p-3">
      <div className="flex items-start gap-2">
        <div className="grid flex-1 gap-2">{children}</div>
        <Button type="button" variant="ghost" size="icon" className="size-7 shrink-0" onClick={onRemove} aria-label="Remove row">
          <XIcon className="size-4" />
        </Button>
      </div>
    </div>
  );
}

function AddRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" className="w-fit" onClick={onClick}>
      <PlusIcon className="size-4" /> {label}
    </Button>
  );
}

function SimpleSelect<T extends string>({
  value,
  options,
  onChange,
  label,
  hint,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <Select value={value} onValueChange={(v) => onChange(v as T)}>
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
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

/* — Filter — */

const OPERATOR_LABELS: Record<FilterOperator, string> = {
  exists: "exists",
  not_exists: "does not exist",
  empty: "is empty",
  not_empty: "is not empty",
  equals: "equals",
  not_equals: "does not equal",
  contains: "contains",
  not_contains: "does not contain",
  starts_with: "starts with",
  not_starts_with: "does not start with",
  ends_with: "ends with",
  not_ends_with: "does not end with",
  regex: "matches regex",
  not_regex: "does not match regex",
  gt: "is greater than",
  lt: "is less than",
  gte: "is greater than or equal to",
  lte: "is less than or equal to",
  is_true: "is true",
  is_false: "is false",
  len_equals: "length equals",
  len_not_equals: "length does not equal",
  len_gt: "length is greater than",
  len_lt: "length is less than",
  len_gte: "length is greater than or equal to",
  len_lte: "length is less than or equal to",
};

const NO_VALUE_OPS: FilterOperator[] = ["exists", "not_exists", "empty", "not_empty", "is_true", "is_false"];

export function FilterConfig({ data, onChange, nodeId }: { data: FilterNodeData; onChange: (patch: Partial<FilterNodeData>) => void; nodeId: string }) {
  const setCond = (i: number, patch: Partial<FilterNodeData["conditions"][number]>) =>
    onChange({ conditions: data.conditions.map((c, at) => (at === i ? { ...c, ...patch } : c)) });
  return (
    <div className="grid gap-6">
      <Section title="Filter">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
      </Section>
      <Section title="Conditions">
        {data.conditions.map((c, i) => (
          <RowShell key={i} onRemove={() => onChange({ conditions: data.conditions.filter((_, at) => at !== i) })}>
            <Input placeholder="Field name, e.g. cost" value={c.field} maxLength={120} onChange={(e) => setCond(i, { field: e.target.value })} />
            <Select value={c.operator} onValueChange={(v) => setCond(i, { operator: v as FilterOperator })}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FILTER_OPERATORS.map((op) => (
                  <SelectItem key={op} value={op}>
                    {OPERATOR_LABELS[op]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {!NO_VALUE_OPS.includes(c.operator) && (
              <Input placeholder="Value to compare with" value={c.value} maxLength={2000} onChange={(e) => setCond(i, { value: e.target.value })} />
            )}
          </RowShell>
        ))}
        <AddRow label="Add condition" onClick={() => onChange({ conditions: [...data.conditions, { field: "", operator: "equals", value: "" }] })} />
        {data.conditions.length > 1 && (
          <SimpleSelect
            label="Combine conditions"
            value={data.combinator}
            options={[
              { value: "and", label: "All conditions must match (AND)" },
              { value: "or", label: "Any condition can match (OR)" },
            ]}
            onChange={(combinator) => onChange({ combinator })}
          />
        )}
        <ToggleRow label="Ignore case" hint="Text comparisons ignore upper/lower case." checked={data.ignoreCase} onChange={(ignoreCase) => onChange({ ignoreCase })} />
        <ToggleRow label="Convert types where required" hint='Compare "42" as the number 42.' checked={data.convertTypes} onChange={(convertTypes) => onChange({ convertTypes })} />
        <p className="text-xs text-muted-foreground">
          Items that pass flow out of <strong>Kept</strong>; the rest flow out of <strong>Discarded</strong>. Both sets are also saved as variables:
          kept items in <code>kept-{nodeId}</code>, discarded items in <code>discarded-{nodeId}</code> — a step on the other path can read them with
          &quot;Read items from: A variable&quot;.
        </p>
      </Section>
    </div>
  );
}

/* — Limit — */

export function LimitConfig({ data, onChange }: { data: LimitNodeData; onChange: (patch: Partial<LimitNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="Limit">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        <Field label="Max items">
          {(id) => (
            <Input id={id} type="number" min={1} max={100000} value={data.maxItems} onChange={(e) => onChange({ maxItems: Math.max(1, Number(e.target.value) || 1) })} />
          )}
        </Field>
        <SimpleSelect
          label="Keep"
          value={data.keep}
          options={[
            { value: "first", label: "First items" },
            { value: "last", label: "Last items" },
          ]}
          onChange={(keep) => onChange({ keep })}
        />
      </Section>
    </div>
  );
}

/* — Remove Duplicates — */

export function DedupeConfig({ data, onChange }: { data: DedupeNodeData; onChange: (patch: Partial<DedupeNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="Remove duplicates">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        <SimpleSelect
          label="Compare"
          value={data.compare}
          options={[
            { value: "all", label: "All fields" },
            { value: "except", label: "All fields except…" },
            { value: "selected", label: "Selected fields" },
          ]}
          onChange={(compare) => onChange({ compare })}
        />
        {data.compare !== "all" && (
          <Field label={data.compare === "except" ? "Fields to exclude" : "Fields to compare"} hint="Comma-separated, e.g. email, name">
            {(id) => <Input id={id} value={data.fields} maxLength={500} onChange={(e) => onChange({ fields: e.target.value })} />}
          </Field>
        )}
        <p className="text-xs text-muted-foreground">Removes items repeated within this run&apos;s input; the first of each kind is kept.</p>
      </Section>
    </div>
  );
}

/* — Split Out — */

export function SplitoutConfig({ data, onChange }: { data: SplitoutNodeData; onChange: (patch: Partial<SplitoutNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="Split out">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        <Field label="Field to split out" hint="The array field; each element becomes its own item.">
          {(id) => <Input id={id} value={data.field} maxLength={120} placeholder="e.g. tags" onChange={(e) => onChange({ field: e.target.value })} />}
        </Field>
        <SimpleSelect
          label="Include"
          value={data.include}
          options={[
            { value: "none", label: "No other fields" },
            { value: "all", label: "All other fields" },
            { value: "selected", label: "Selected other fields" },
          ]}
          onChange={(include) => onChange({ include })}
        />
        {data.include === "selected" && (
          <Field label="Fields to include" hint="Comma-separated">
            {(id) => <Input id={id} value={data.includeFields} maxLength={500} onChange={(e) => onChange({ includeFields: e.target.value })} />}
          </Field>
        )}
        <Field label="Destination field name" hint="Defaults to the split field's own name.">
          {(id) => <Input id={id} value={data.destinationField} maxLength={120} onChange={(e) => onChange({ destinationField: e.target.value })} />}
        </Field>
        <ToggleRow label="Disable dot notation" hint='Read "a.b" as one literal field name.' checked={data.disableDotNotation} onChange={(disableDotNotation) => onChange({ disableDotNotation })} />
      </Section>
    </div>
  );
}

/* — Sort — */

export function SortConfig({ data, onChange }: { data: SortNodeData; onChange: (patch: Partial<SortNodeData>) => void }) {
  const setField = (i: number, patch: Partial<SortNodeData["fields"][number]>) =>
    onChange({ fields: data.fields.map((f, at) => (at === i ? { ...f, ...patch } : f)) });
  return (
    <div className="grid gap-6">
      <Section title="Sort">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        <SimpleSelect
          label="Type"
          value={data.mode}
          options={[
            { value: "simple", label: "Simple" },
            { value: "random", label: "Random" },
            { value: "code", label: "Code" },
          ]}
          onChange={(mode) => onChange({ mode })}
        />
        {data.mode === "simple" && (
          <>
            {data.fields.map((f, i) => (
              <RowShell key={i} onRemove={() => onChange({ fields: data.fields.filter((_, at) => at !== i) })}>
                <Input placeholder="Field name, e.g. cost" value={f.field} maxLength={120} onChange={(e) => setField(i, { field: e.target.value })} />
                <Select value={f.order} onValueChange={(v) => setField(i, { order: v as "asc" | "desc" })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="asc">Ascending</SelectItem>
                    <SelectItem value="desc">Descending</SelectItem>
                  </SelectContent>
                </Select>
              </RowShell>
            ))}
            <AddRow label="Add sort field" onClick={() => onChange({ fields: [...data.fields, { field: "", order: "asc" }] })} />
            <ToggleRow label="Disable dot notation" checked={data.disableDotNotation} onChange={(disableDotNotation) => onChange({ disableDotNotation })} />
          </>
        )}
        {data.mode === "code" && (
          <Field label="Comparator code" hint="Runs for each pair with items a and b; return a negative number when a comes first, positive when b does. Example: return a.cost - b.cost">
            {(id) => (
              <Textarea id={id} value={data.code} maxLength={8000} rows={5} className="font-mono text-xs" placeholder="return a.cost - b.cost" onChange={(e) => onChange({ code: e.target.value })} />
            )}
          </Field>
        )}
        {data.mode === "random" && <p className="text-xs text-muted-foreground">Items come out in a random order.</p>}
      </Section>
    </div>
  );
}

/* — Rename Keys — */

export function RenamekeysConfig({ data, onChange }: { data: RenamekeysNodeData; onChange: (patch: Partial<RenamekeysNodeData>) => void }) {
  const setKey = (i: number, patch: Partial<RenamekeysNodeData["keys"][number]>) =>
    onChange({ keys: data.keys.map((k, at) => (at === i ? { ...k, ...patch } : k)) });
  const setRegex = (i: number, patch: Partial<RenamekeysNodeData["regexes"][number]>) =>
    onChange({ regexes: data.regexes.map((r, at) => (at === i ? { ...r, ...patch } : r)) });
  return (
    <div className="grid gap-6">
      <Section title="Rename keys">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        {data.keys.map((k, i) => (
          <RowShell key={i} onRemove={() => onChange({ keys: data.keys.filter((_, at) => at !== i) })}>
            <Input placeholder="Current key name" value={k.current} maxLength={120} onChange={(e) => setKey(i, { current: e.target.value })} />
            <Input placeholder="New key name" value={k.new} maxLength={120} onChange={(e) => setKey(i, { new: e.target.value })} />
          </RowShell>
        ))}
        <AddRow label="Add key rename" onClick={() => onChange({ keys: [...data.keys, { current: "", new: "" }] })} />
      </Section>
      <Section title="Regex replacements">
        {data.regexes.map((r, i) => (
          <RowShell key={i} onRemove={() => onChange({ regexes: data.regexes.filter((_, at) => at !== i) })}>
            <Input placeholder="Pattern, e.g. ^user_" value={r.pattern} maxLength={500} className="font-mono text-xs" onChange={(e) => setRegex(i, { pattern: e.target.value })} />
            <Input placeholder="Replace with" value={r.replace} maxLength={200} onChange={(e) => setRegex(i, { replace: e.target.value })} />
            <div className="flex items-center gap-4">
              <ToggleRow label="Case insensitive" checked={r.caseInsensitive} onChange={(caseInsensitive) => setRegex(i, { caseInsensitive })} />
              <Field label="Max depth (-1 = all)">
                {(id) => (
                  <Input id={id} type="number" min={-1} max={20} value={r.maxDepth} onChange={(e) => setRegex(i, { maxDepth: Number(e.target.value) || -1 })} />
                )}
              </Field>
            </div>
          </RowShell>
        ))}
        <AddRow label="Add regex replacement" onClick={() => onChange({ regexes: [...data.regexes, { pattern: "", replace: "", caseInsensitive: false, maxDepth: -1 }] })} />
        <p className="text-xs text-muted-foreground">Regex replacements rename keys at every level of each item (up to the max depth).</p>
      </Section>
    </div>
  );
}

/* — HTML — */

export function HtmlConfig({ data, onChange }: { data: HtmlNodeData; onChange: (patch: Partial<HtmlNodeData>) => void }) {
  const setValue = (i: number, patch: Partial<HtmlNodeData["values"][number]>) =>
    onChange({ values: data.values.map((v, at) => (at === i ? { ...v, ...patch } : v)) });
  return (
    <div className="grid gap-6">
      <Section title="HTML">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        <SimpleSelect
          label="Operation"
          value={data.operation}
          options={[
            { value: "template", label: "Generate HTML template" },
            { value: "extract", label: "Extract HTML content" },
            { value: "table", label: "Convert to HTML table" },
          ]}
          onChange={(operation) => onChange({ operation })}
        />
        {data.operation === "template" && (
          <Field label="HTML template" hint="Placeholders like {{input}} and {{text}} are filled from the run.">
            {(id) => <Textarea id={id} value={data.html} maxLength={20000} rows={8} className="font-mono text-xs" onChange={(e) => onChange({ html: e.target.value })} />}
          </Field>
        )}
        {data.operation === "extract" && (
          <>
            <Field label="Source field" hint="The item field holding the HTML, e.g. data">
              {(id) => <Input id={id} value={data.sourceField} maxLength={120} onChange={(e) => onChange({ sourceField: e.target.value })} />}
            </Field>
            {data.values.map((v, i) => (
              <RowShell key={i} onRemove={() => onChange({ values: data.values.filter((_, at) => at !== i) })}>
                <Input placeholder="Key name for the result" value={v.key} maxLength={120} onChange={(e) => setValue(i, { key: e.target.value })} />
                <Input placeholder="CSS selector, e.g. .price or h1" value={v.selector} maxLength={300} onChange={(e) => setValue(i, { selector: e.target.value })} />
                <Select value={v.returnValue} onValueChange={(val) => setValue(i, { returnValue: val as HtmlNodeData["values"][number]["returnValue"] })}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="text">Text</SelectItem>
                    <SelectItem value="attribute">Attribute</SelectItem>
                    <SelectItem value="html">HTML</SelectItem>
                    <SelectItem value="value">Value</SelectItem>
                  </SelectContent>
                </Select>
                {v.returnValue === "attribute" && (
                  <Input placeholder="Attribute, e.g. href" value={v.attribute} maxLength={120} onChange={(e) => setValue(i, { attribute: e.target.value })} />
                )}
                <ToggleRow label="Return array (all matches)" checked={v.returnArray} onChange={(returnArray) => setValue(i, { returnArray })} />
              </RowShell>
            ))}
            <AddRow label="Add extraction value" onClick={() => onChange({ values: [...data.values, { key: "", selector: "", returnValue: "text", attribute: "", returnArray: false }] })} />
            <ToggleRow label="Trim values" checked={data.trimValues} onChange={(trimValues) => onChange({ trimValues })} />
            <p className="text-xs text-muted-foreground">Selectors support tag, .class, #id and descendant combinations (e.g. &quot;div .price&quot;).</p>
          </>
        )}
        {data.operation === "table" && (
          <>
            <ToggleRow label="Capitalize headers" checked={data.capitalizeHeaders} onChange={(capitalizeHeaders) => onChange({ capitalizeHeaders })} />
            <Field label="Caption">
              {(id) => <Input id={id} value={data.caption} maxLength={300} onChange={(e) => onChange({ caption: e.target.value })} />}
            </Field>
          </>
        )}
      </Section>
    </div>
  );
}

/* — Markdown — */

export function MarkdownConfig({ data, onChange }: { data: MarkdownNodeData; onChange: (patch: Partial<MarkdownNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="Markdown">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        <SimpleSelect
          label="Mode"
          value={data.mode}
          options={[
            { value: "markdownToHtml", label: "Markdown to HTML" },
            { value: "htmlToMarkdown", label: "HTML to Markdown" },
          ]}
          onChange={(mode) => onChange({ mode })}
        />
      </Section>
    </div>
  );
}

/* — XML — */

export function XmlConfig({ data, onChange }: { data: XmlNodeData; onChange: (patch: Partial<XmlNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="XML">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        <SimpleSelect
          label="Mode"
          value={data.mode}
          options={[
            { value: "xmlToJson", label: "XML to JSON" },
            { value: "jsonToXml", label: "JSON to XML" },
          ]}
          onChange={(mode) => onChange({ mode })}
        />
        {data.mode === "xmlToJson" && (
          <>
            <Field label="Attribute key" hint="Attributes are grouped under this key.">
              {(id) => <Input id={id} value={data.attributeKey} maxLength={10} onChange={(e) => onChange({ attributeKey: e.target.value })} />}
            </Field>
            <Field label="Character key" hint="Text mixed with child elements goes under this key.">
              {(id) => <Input id={id} value={data.charKey} maxLength={10} onChange={(e) => onChange({ charKey: e.target.value })} />}
            </Field>
          </>
        )}
        {data.mode === "jsonToXml" && (
          <Field label="Root name" hint="Used when the JSON is not a single-key object.">
            {(id) => <Input id={id} value={data.rootName} maxLength={120} onChange={(e) => onChange({ rootName: e.target.value })} />}
          </Field>
        )}
      </Section>
    </div>
  );
}

/* — Crypto — */

export function CryptoConfig({ data, onChange }: { data: CryptoNodeData; onChange: (patch: Partial<CryptoNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="Crypto">
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <SourceFields source={data.source} varName={data.varName} onChange={onChange} />
        <SimpleSelect
          label="Action"
          value={data.action}
          options={[
            { value: "hash", label: "Hash" },
            { value: "hmac", label: "Hmac" },
            { value: "generate", label: "Generate" },
            { value: "encrypt", label: "Encrypt" },
            { value: "decrypt", label: "Decrypt" },
          ]}
          onChange={(action) => onChange({ action })}
        />
        {(data.action === "hash" || data.action === "hmac") && (
          <>
            <SimpleSelect
              label="Hash type"
              value={data.hashType}
              options={[
                { value: "md5", label: "MD5" },
                { value: "sha1", label: "SHA1" },
                { value: "sha256", label: "SHA256" },
                { value: "sha384", label: "SHA384" },
                { value: "sha512", label: "SHA512" },
                { value: "sha3-256", label: "SHA3-256" },
                { value: "sha3-384", label: "SHA3-384" },
                { value: "sha3-512", label: "SHA3-512" },
              ]}
              onChange={(hashType) => onChange({ hashType })}
            />
            <SimpleSelect
              label="Encoding"
              value={data.encoding}
              options={[
                { value: "hex", label: "HEX" },
                { value: "base64", label: "BASE64" },
              ]}
              onChange={(encoding) => onChange({ encoding })}
            />
          </>
        )}
        {data.action === "hmac" && (
          <Field label="Secret key">
            {(id) => <Input id={id} type="password" value={data.secret} maxLength={2000} onChange={(e) => onChange({ secret: e.target.value })} />}
          </Field>
        )}
        {data.action === "generate" && (
          <>
            <SimpleSelect
              label="Type"
              value={data.generateType}
              options={[
                { value: "uuid", label: "UUID" },
                { value: "ascii", label: "ASCII" },
                { value: "base64", label: "BASE64" },
                { value: "hex", label: "HEX" },
              ]}
              onChange={(generateType) => onChange({ generateType })}
            />
            {data.generateType !== "uuid" && (
              <Field label="Length">
                {(id) => <Input id={id} type="number" min={8} max={512} value={data.length} onChange={(e) => onChange({ length: Math.max(8, Number(e.target.value) || 32) })} />}
              </Field>
            )}
          </>
        )}
        {(data.action === "encrypt" || data.action === "decrypt") && (
          <>
            <Field label="Passphrase" hint="Encrypt and Decrypt must use the same passphrase (AES-256-GCM).">
              {(id) => <Input id={id} type="password" value={data.secret} maxLength={2000} onChange={(e) => onChange({ secret: e.target.value })} />}
            </Field>
          </>
        )}
      </Section>
    </div>
  );
}

/* — File blocks (clone item 3 Push B). Each panel opens with one plain line
     saying what the block does (Sujon's shohoj-design rule, 2026-11-25). — */

function PlainNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-lg bg-muted/60 px-3 py-2 text-[13px] leading-relaxed text-muted-foreground">{children}</p>;
}

function FileSourceFields({
  source,
  varName,
  onChange,
  hint,
}: {
  source: TextSource;
  varName: string;
  onChange: (patch: { source?: TextSource; varName?: string }) => void;
  hint: string;
}) {
  return (
    <>
      <Field label="Read from" hint={hint}>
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

export function TofileConfig({ data, onChange }: { data: TofileNodeData; onChange: (patch: Partial<TofileNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="Convert to File">
        <PlainNote>This block turns your items or text into a real file — like a CSV sheet or a JSON file — that the next step can use.</PlainNote>
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <FileSourceFields source={data.source} varName={data.varName} onChange={onChange} hint="CSV, JSON and HTML need JSON items as input, like [{...}, {...}]. Text takes the input exactly as it is." />
        <SimpleSelect
          label="Make this file"
          value={data.operation}
          options={[
            { value: "csv", label: "CSV file (spreadsheet)" },
            { value: "json", label: "JSON file" },
            { value: "text", label: "Text file" },
            { value: "html", label: "HTML file (table)" },
            { value: "ics", label: "Calendar file (ICS event)" },
            { value: "base64", label: "File from a base64 text" },
          ]}
          onChange={(operation) => onChange({ operation })}
        />
        <Field label="File name" hint="Leave empty and a simple name is used, like data.csv.">
          {(id) => <Input id={id} value={data.fileName} maxLength={200} placeholder="e.g. report.csv" onChange={(e) => onChange({ fileName: e.target.value })} />}
        </Field>
        {(data.operation === "csv") && (
          <>
            <Field label="Separator between columns">
              {(id) => <Input id={id} value={data.delimiter} maxLength={5} onChange={(e) => onChange({ delimiter: e.target.value })} />}
            </Field>
            <Field label="First row is the column names">
              {() => <Switch checked={data.headerRow} onCheckedChange={(headerRow) => onChange({ headerRow })} />}
            </Field>
          </>
        )}
        {data.operation === "json" && (
          <Field label="Make the JSON easy to read (spaced out)">
            {() => <Switch checked={data.formatJson} onCheckedChange={(formatJson) => onChange({ formatJson })} />}
          </Field>
        )}
        {data.operation === "ics" && (
          <>
            <Field label="Event title">
              {(id) => <Input id={id} value={data.eventTitle} maxLength={300} placeholder="e.g. Team meeting" onChange={(e) => onChange({ eventTitle: e.target.value })} />}
            </Field>
            <Field label="Starts at" hint="Write it like 2026-03-19T07:00 (date, then time).">
              {(id) => <Input id={id} value={data.eventStart} maxLength={60} placeholder="2026-03-19T07:00" onChange={(e) => onChange({ eventStart: e.target.value })} />}
            </Field>
            <Field label="Ends at" hint="Leave empty and it ends when it starts.">
              {(id) => <Input id={id} value={data.eventEnd} maxLength={60} placeholder="2026-03-19T08:00" onChange={(e) => onChange({ eventEnd: e.target.value })} />}
            </Field>
            <Field label="Place (optional)">
              {(id) => <Input id={id} value={data.eventLocation} maxLength={300} onChange={(e) => onChange({ eventLocation: e.target.value })} />}
            </Field>
            <Field label="Details (optional)">
              {(id) => <Textarea id={id} value={data.eventDescription} maxLength={2000} rows={2} onChange={(e) => onChange({ eventDescription: e.target.value })} />}
            </Field>
          </>
        )}
      </Section>
    </div>
  );
}

export function FromfileConfig({ data, onChange }: { data: FromfileNodeData; onChange: (patch: Partial<FromfileNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="Extract from File">
        <PlainNote>This block reads a file and gives you back the things inside it — for example, the rows of a CSV sheet as items you can filter or sort.</PlainNote>
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <FileSourceFields source={data.source} varName={data.varName} onChange={onChange} hint="The input should be a file from a Convert to File, Compression or Edit Image step. CSV, JSON, XML and Text also accept plain text directly." />
        <SimpleSelect
          label="Read the file as"
          value={data.operation}
          options={[
            { value: "csv", label: "CSV sheet → items" },
            { value: "json", label: "JSON file → items" },
            { value: "text", label: "Text file → text" },
            { value: "xml", label: "XML file → JSON" },
            { value: "html", label: "HTML table → items" },
            { value: "base64", label: "File → base64 text" },
          ]}
          onChange={(operation) => onChange({ operation })}
        />
        {data.operation === "csv" && (
          <>
            <Field label="Separator between columns">
              {(id) => <Input id={id} value={data.delimiter} maxLength={5} onChange={(e) => onChange({ delimiter: e.target.value })} />}
            </Field>
            <Field label="First row is the column names">
              {() => <Switch checked={data.headerRow} onCheckedChange={(headerRow) => onChange({ headerRow })} />}
            </Field>
          </>
        )}
        {data.operation === "html" && (
          <Field label="First row is the column names">
            {() => <Switch checked={data.headerRow} onCheckedChange={(headerRow) => onChange({ headerRow })} />}
          </Field>
        )}
      </Section>
    </div>
  );
}

export function CompressionConfig({ data, onChange }: { data: CompressionNodeData; onChange: (patch: Partial<CompressionNodeData>) => void }) {
  return (
    <div className="grid gap-6">
      <Section title="Compression">
        <PlainNote>This block packs a file into a smaller ZIP or GZIP file — or opens one back up. Like putting clothes into a vacuum bag, and taking them out again.</PlainNote>
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        <FileSourceFields source={data.source} varName={data.varName} onChange={onChange} hint="The input must be a file from a Convert to File or Edit Image step (for opening, a ZIP or GZIP file)." />
        <SimpleSelect
          label="What to do"
          value={data.operation}
          options={[
            { value: "compress", label: "Compress — pack the file smaller" },
            { value: "decompress", label: "Decompress — open the packed file" },
          ]}
          onChange={(operation) => onChange({ operation })}
        />
        {data.operation === "compress" && (
          <>
            <SimpleSelect
              label="Pack as"
              value={data.format}
              options={[
                { value: "zip", label: "ZIP (works everywhere)" },
                { value: "gzip", label: "GZIP" },
              ]}
              onChange={(format) => onChange({ format })}
            />
            <Field label="Packed file name" hint="Leave empty and a simple name is used, like data.zip.">
              {(id) => <Input id={id} value={data.fileName} maxLength={200} placeholder="e.g. backup.zip" onChange={(e) => onChange({ fileName: e.target.value })} />}
            </Field>
          </>
        )}
        {data.operation === "decompress" && (
          <PlainNote>Opening a ZIP gives back the first file inside it. Opening a GZIP gives back the original file.</PlainNote>
        )}
      </Section>
    </div>
  );
}

export function EditimageConfig({ data, onChange }: { data: EditimageNodeData; onChange: (patch: Partial<EditimageNodeData>) => void }) {
  const num = (v: string, fallback: number) => {
    const n = parseInt(v, 10);
    return Number.isNaN(n) ? fallback : n;
  };
  return (
    <div className="grid gap-6">
      <Section title="Edit Image">
        <PlainNote>This block changes a picture — makes it smaller, cuts a part out, turns it, or blurs it. It can also make a brand-new plain picture, or just tell you a picture's size.</PlainNote>
        <NameField value={data.label} onChange={(label) => onChange({ label })} />
        {data.operation !== "create" && (
          <FileSourceFields source={data.source} varName={data.varName} onChange={onChange} hint="The input must be an image file — from a Convert to File step (base64) or another Edit Image step." />
        )}
        <SimpleSelect
          label="What to do"
          value={data.operation}
          options={[
            { value: "resize", label: "Resize — change the size" },
            { value: "crop", label: "Crop — cut out one part" },
            { value: "rotate", label: "Rotate — turn the picture" },
            { value: "blur", label: "Blur — make it less sharp" },
            { value: "create", label: "Create — a new plain picture" },
            { value: "getinfo", label: "Get information — size and format" },
          ]}
          onChange={(operation) => onChange({ operation })}
        />
        {(data.operation === "resize" || data.operation === "crop" || data.operation === "create") && (
          <>
            <Field label="Width (pixels)">
              {(id) => <Input id={id} type="number" value={data.width} min={1} max={8000} onChange={(e) => onChange({ width: num(e.target.value, 500) })} />}
            </Field>
            <Field label="Height (pixels)">
              {(id) => <Input id={id} type="number" value={data.height} min={1} max={8000} onChange={(e) => onChange({ height: num(e.target.value, 500) })} />}
            </Field>
          </>
        )}
        {data.operation === "crop" && (
          <>
            <Field label="Start from left (pixels)">
              {(id) => <Input id={id} type="number" value={data.posX} min={0} max={8000} onChange={(e) => onChange({ posX: num(e.target.value, 0) })} />}
            </Field>
            <Field label="Start from top (pixels)">
              {(id) => <Input id={id} type="number" value={data.posY} min={0} max={8000} onChange={(e) => onChange({ posY: num(e.target.value, 0) })} />}
            </Field>
          </>
        )}
        {data.operation === "rotate" && (
          <Field label="Turn by (degrees)" hint="90 turns it sideways, 180 turns it upside down.">
            {(id) => <Input id={id} type="number" value={data.degrees} min={-360} max={360} onChange={(e) => onChange({ degrees: num(e.target.value, 90) })} />}
          </Field>
        )}
        {data.operation === "blur" && (
          <Field label="How much blur (1–100)">
            {(id) => <Input id={id} type="number" value={data.blurRadius} min={1} max={100} onChange={(e) => onChange({ blurRadius: num(e.target.value, 5) })} />}
          </Field>
        )}
        {data.operation === "create" && (
          <Field label="Background colour">
            {(id) => <Input id={id} value={data.bgColor} maxLength={20} placeholder="#ffffff" onChange={(e) => onChange({ bgColor: e.target.value })} />}
          </Field>
        )}
        {data.operation !== "getinfo" && (
          <SimpleSelect
            label="Save the picture as"
            value={data.outputFormat}
            options={[
              { value: "png", label: "PNG" },
              { value: "jpeg", label: "JPEG (smaller file)" },
            ]}
            onChange={(outputFormat) => onChange({ outputFormat })}
          />
        )}
      </Section>
    </div>
  );
}
