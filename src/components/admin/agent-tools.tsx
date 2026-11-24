"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  createCustomTemplate,
  deleteCustomTemplate,
  setAgentDisabled,
  setTemplatePublished,
  type ActionResult,
} from "@/lib/actions/admin";
import { fieldCls, outlineBtn, primaryBtn } from "@/components/admin/ui";
import { Switch } from "@/components/ui/switch";

function useRun() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function run(fn: () => Promise<ActionResult>) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message);
        router.refresh();
      } else toast.error(res.message);
    });
  }
  return { pending, run };
}

export function AgentDisableButton({ agentId, disabled }: { agentId: string; disabled: boolean }) {
  const { pending, run } = useRun();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => setAgentDisabled(agentId, !disabled))}
      className={outlineBtn + " px-4 py-1.5 text-[13px]"}
    >
      {disabled ? "Enable" : "Disable"}
    </button>
  );
}

export function TemplatePublishToggle({
  templateId,
  name,
  published,
}: {
  templateId: string;
  name: string;
  published: boolean;
}) {
  const { run } = useRun();
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      Published
      <Switch
        checked={published}
        onCheckedChange={(v) => run(() => setTemplatePublished(templateId, name, v))}
        aria-label={`Publish ${name}`}
      />
    </span>
  );
}

export function TemplateDeleteButton({ templateId, name }: { templateId: string; name: string }) {
  const { pending, run } = useRun();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => deleteCustomTemplate(templateId, name))}
      className="text-[13px] font-medium text-[#d03b3b] hover:underline"
    >
      Delete
    </button>
  );
}

export function NewTemplateForm({ agents }: { agents: { id: string; name: string }[] }) {
  const { pending, run } = useRun();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [source, setSource] = useState(agents[0]?.id ?? "");
  return (
    <div className="max-w-xl space-y-4">
      <p className="text-sm text-muted-foreground">
        Pick one of your agents and save its graph as a template. It appears on the Templates
        page right away, ready for anyone to copy.
      </p>
      <label className="block">
        <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Template name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} className={fieldCls + " mt-1"} placeholder="Support Bot" />
      </label>
      <label className="block">
        <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Description</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} className={fieldCls + " mt-1"} placeholder="What it does, in one line" />
      </label>
      <label className="block">
        <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Copy graph from</span>
        <select value={source} onChange={(e) => setSource(e.target.value)} className={fieldCls + " mt-1"}>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        disabled={pending || !source}
        onClick={() => run(() => createCustomTemplate(name, description, source))}
        className={primaryBtn}
      >
        Create template
      </button>
    </div>
  );
}
