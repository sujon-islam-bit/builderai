"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlarmClockIcon, Trash2Icon } from "lucide-react";
import { createTrigger, deleteTrigger, setTriggerEnabled } from "@/lib/actions/triggers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type TriggerRow = {
  id: string;
  agentId: string;
  agentName: string;
  input: string;
  enabled: boolean;
  timeOfDay: string;
  daysOfWeek: number[];
  timezone: string;
  nextRunAt: string;
  lastRunAt: string | null;
  lastStatus: string | null;
  pausedReason: string | null;
};

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function scheduleSummary(trigger: Pick<TriggerRow, "timeOfDay" | "daysOfWeek">): string {
  if (!trigger.daysOfWeek || trigger.daysOfWeek.length === 0) return `Every day at ${trigger.timeOfDay}`;
  const days = [...trigger.daysOfWeek].sort().map((d) => DAY_LABELS[d]).join(", ");
  return `${days} at ${trigger.timeOfDay}`;
}

function formatWhen(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return new Date(iso).toLocaleString();
  }
}

const PAUSED_REASONS: Record<string, string> = {
  credits: "Paused — out of credits. Top up or turn on BYOK, then switch it back on.",
  "agent-disabled": "Paused — this agent was disabled by the workspace owner.",
  "agent-missing": "Paused — the agent no longer exists.",
  "agent-invalid": "Paused — the agent's canvas is invalid. Open it in the builder and save again.",
  "account-suspended": "Paused — the account is suspended.",
};

export function TriggersManager({ agents, triggers }: { agents: { id: string; name: string }[]; triggers: TriggerRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [agentId, setAgentId] = useState(agents[0]?.id ?? "");
  const [input, setInput] = useState("");
  const [timeOfDay, setTimeOfDay] = useState("09:00");
  const [days, setDays] = useState<number[]>([]);
  const timezone = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC", []);

  function toggleDay(day: number) {
    setDays((current) => (current.includes(day) ? current.filter((d) => d !== day) : [...current, day]));
  }

  function create() {
    setMessage(null);
    startTransition(async () => {
      const result = await createTrigger({ agentId, input, timeOfDay, daysOfWeek: days, timezone });
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) {
        setInput("");
        setDays([]);
        router.refresh();
      }
    });
  }

  function toggle(trigger: TriggerRow, enabled: boolean) {
    startTransition(async () => {
      await setTriggerEnabled(trigger.id, enabled);
      router.refresh();
    });
  }

  function remove(trigger: TriggerRow) {
    startTransition(async () => {
      await deleteTrigger(trigger.id);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlarmClockIcon className="size-5" /> Automations
        </CardTitle>
        <CardDescription>
          Pick an agent, a time, and the days — it runs by itself. Each run costs 1 credit (free with your own key on).
          Out of credits? It pauses itself and emails you.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {triggers.length > 0 && (
          <ul className="divide-y rounded-lg border">
            {triggers.map((trigger) => (
              <li key={trigger.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{trigger.agentName}</p>
                  <p className="truncate text-xs text-muted-foreground">“{trigger.input}”</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {scheduleSummary(trigger)} · {trigger.timezone}
                    {trigger.enabled && <> · Next: {formatWhen(trigger.nextRunAt, trigger.timezone)}</>}
                    {trigger.lastRunAt && <> · Last: {formatWhen(trigger.lastRunAt, trigger.timezone)}</>}
                  </p>
                  {!trigger.enabled && trigger.pausedReason && (
                    <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">{PAUSED_REASONS[trigger.pausedReason] ?? "Paused."}</p>
                  )}
                </div>
                {trigger.lastStatus && trigger.lastStatus !== "paused" && (
                  <Badge variant={trigger.lastStatus === "success" ? "secondary" : "destructive"}>{trigger.lastStatus}</Badge>
                )}
                <Switch checked={trigger.enabled} onCheckedChange={(value) => toggle(trigger, value)} disabled={pending} aria-label="Automation on or off" />
                <Button variant="ghost" size="icon" onClick={() => remove(trigger)} disabled={pending} aria-label="Delete automation">
                  <Trash2Icon className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}

        <div className="space-y-4 rounded-lg border p-4">
          <p className="text-sm font-medium">New automation</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="trigger-agent">Agent</Label>
              <select
                id="trigger-agent"
                value={agentId}
                onChange={(e) => setAgentId(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="trigger-time">Time ({timezone})</Label>
              <Input id="trigger-time" type="time" value={timeOfDay} onChange={(e) => setTimeOfDay(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Days</Label>
            <div className="flex flex-wrap gap-2">
              {DAY_LABELS.map((label, day) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium",
                    days.includes(day) ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background",
                  )}
                >
                  {label}
                </button>
              ))}
              <span className="self-center text-xs text-muted-foreground">
                {days.length === 0 ? "No days picked = every day" : ""}
              </span>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="trigger-input">Message the agent runs with</Label>
            <Textarea
              id="trigger-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. Write a short summary of today's top AI news"
              rows={2}
            />
          </div>
          {message && (
            <p className={`text-sm ${message.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>{message.text}</p>
          )}
          <Button onClick={create} disabled={pending || agents.length === 0 || !input.trim()}>
            {pending ? "Saving…" : "Create automation"}
          </Button>
          {agents.length === 0 && <p className="text-xs text-muted-foreground">Create an agent first — automations run one of your agents.</p>}
        </div>
      </CardContent>
    </Card>
  );
}
