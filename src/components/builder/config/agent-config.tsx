"use client";

import { InfoIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CLAUDE_MODELS, EFFORT_DESCRIPTIONS, EFFORT_LEVELS, type EffortLevel } from "@/lib/agents/models";
import type { AgentNodeData, ToolNodeData } from "@/lib/agents/schema";
import { toolIcon } from "../tool-icons";
import { Field, Section } from "./fields";

interface AgentConfigProps {
  data: AgentNodeData;
  attachedTools: { id: string; data: ToolNodeData }[];
  onChange: (patch: Partial<AgentNodeData>) => void;
  onSelectNode: (id: string) => void;
}

export function AgentConfig({ data, attachedTools, onChange, onSelectNode }: AgentConfigProps) {
  return (
    <div className="grid gap-7">
      <Section title="Basics">
        <Field label="Name">
          {(id) => <Input id={id} value={data.label} maxLength={80} onChange={(e) => onChange({ label: e.target.value })} />}
        </Field>
        <Field label="Model">
          {(id) => (
            <Select value={data.model} onValueChange={(model) => onChange({ model })}>
              <SelectTrigger id={id} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CLAUDE_MODELS.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    <span className="flex flex-col">
                      <span>
                        {m.label} <span className="text-muted-foreground">· {m.tier}</span>
                      </span>
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <Field
          label="System prompt"
          hint={`${data.systemPrompt.length.toLocaleString()} / 20,000 characters. Describe the agent's role, tone, and when to use each tool.`}
        >
          {(id) => (
            <Textarea
              id={id}
              value={data.systemPrompt}
              maxLength={20000}
              rows={10}
              onChange={(e) => onChange({ systemPrompt: e.target.value })}
              className="min-h-48 font-mono text-xs leading-relaxed"
              placeholder="You are a helpful assistant that…"
            />
          )}
        </Field>
      </Section>
      <Section title="Generation">
        <Field label="Reasoning effort" hint={EFFORT_DESCRIPTIONS[data.effort]}>
          {(id) => (
            <Select value={data.effort} onValueChange={(effort) => onChange({ effort: effort as EffortLevel })}>
              <SelectTrigger id={id} className="w-full capitalize">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {EFFORT_LEVELS.map((level) => (
                  <SelectItem key={level} value={level} className="capitalize">
                    {level}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
        <div className="flex gap-2 rounded-lg border border-dashed p-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <InfoIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>
            Current Claude models think adaptively and don&apos;t accept a temperature. Effort controls how deeply the model reasons, trading speed and cost for quality.
          </span>
        </div>
        <Field label={`Max tokens: ${data.maxTokens.toLocaleString()}`} hint="Upper limit for each response, including reasoning.">
          {(id) => (
            <Slider
              id={id}
              min={1024}
              max={128000}
              step={1024}
              value={[data.maxTokens]}
              onValueChange={([maxTokens]) => onChange({ maxTokens })}
            />
          )}
        </Field>
        <Field label="Show reasoning in chat" hint="Streams a summary of Claude&apos;s thinking above the answer.">
          {(id) => (
            <Switch id={id} checked={data.showThinking} onCheckedChange={(showThinking) => onChange({ showThinking })} />
          )}
        </Field>
      </Section>
      <Section title="Memory & safety">
        <Field
          label="Conversation memory"
          hint="When on, the agent remembers earlier turns in the same chat. When off, each message stands alone."
        >
          {(id) => <Switch id={id} checked={data.memory} onCheckedChange={(memory) => onChange({ memory })} />}
        </Field>
        <Field
          label={`Max tool calls per run: ${data.maxToolCalls}`}
          hint="Safety limit. When it's reached, the agent must answer with what it already has."
        >
          {(id) => (
            <Slider
              id={id}
              min={0}
              max={50}
              step={1}
              value={[data.maxToolCalls]}
              onValueChange={([maxToolCalls]) => onChange({ maxToolCalls })}
            />
          )}
        </Field>
      </Section>
      <Section title={`Tools (${attachedTools.length})`}>
        {attachedTools.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            No tools attached. Drag a tool from the palette, then connect this agent&apos;s bottom <em>tools</em> handle to it.
          </p>
        ) : (
          <ul className="grid gap-1.5">
            {attachedTools.map((tool) => {
              const Icon = toolIcon(tool.data.toolId);
              return (
                <li key={tool.id}>
                  <button
                    type="button"
                    onClick={() => onSelectNode(tool.id)}
                    className="flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-sm hover:bg-muted/60"
                  >
                    <Icon className="size-4 text-amber-600 dark:text-amber-400" />
                    <span className="flex-1 truncate">{tool.data.label}</span>
                    <span className="font-mono text-xs text-muted-foreground">{tool.data.name}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Section>
    </div>
  );
}
