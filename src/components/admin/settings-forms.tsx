"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  addBlockedDomain,
  inviteAdmin,
  removeAdmin,
  removeApiKey,
  removeBlockedDomain,
  saveSettings,
  setApiKey,
  type ActionResult,
} from "@/lib/actions/admin";
import type { AdminSettings } from "@/lib/admin/settings";
import { Card, Label, fieldCls, outlineBtn, primaryBtn } from "@/components/admin/ui";
import { Switch } from "@/components/ui/switch";

function useSave() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function save(patch: Partial<AdminSettings>, label: string) {
    start(async () => {
      const res: ActionResult = await saveSettings(patch, label);
      if (res.ok) {
        toast.success("Changes saved.");
        router.refresh();
      } else toast.error(res.message);
    });
  }
  return { pending, save };
}

export function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-[13px] text-muted-foreground">{hint}</p>}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </div>
  );
}

/* ─── Settings page ─── */

/** Masked per-provider key state for the Settings page (values stay server-side). */
export interface ApiKeyInfo {
  panelHint: string | null;
  envSet: boolean;
}

export function SettingsForm({
  initial,
  keyInfo,
}: {
  initial: Omit<AdminSettings, "apiKeys">;
  keyInfo: Record<string, ApiKeyInfo>;
}) {
  const { pending, save } = useSave();
  const router = useRouter();
  const [s, setS] = useState(initial);
  const [keyInput, setKeyInput] = useState("");
  const [keyPending, startKey] = useTransition();
  const info = keyInfo[s.provider] ?? { panelHint: null, envSet: false };

  function saveKey() {
    startKey(async () => {
      const res = await setApiKey(s.provider, keyInput);
      if (res.ok) {
        toast.success("API key saved.");
        setKeyInput("");
        router.refresh();
      } else toast.error(res.message);
    });
  }

  function removeKey() {
    startKey(async () => {
      const res = await removeApiKey(s.provider);
      if (res.ok) {
        toast.success("API key removed.");
        router.refresh();
      } else toast.error(res.message);
    });
  }
  const providers: { id: AdminSettings["provider"]; label: string; envKey: string }[] = [
    { id: "gemini", label: "Gemini", envKey: "GEMINI_API_KEY" },
    { id: "claude", label: "Claude", envKey: "ANTHROPIC_API_KEY" },
    { id: "openai", label: "OpenAI", envKey: "OPENAI_API_KEY" },
  ];
  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-lg font-semibold">AI provider</h2>
        <p className="mt-1 text-sm text-muted-foreground">Which model runs the agents.</p>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {providers.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setS({ ...s, provider: p.id })}
              className={
                s.provider === p.id
                  ? "rounded-full bg-brand px-4 py-2 text-sm font-medium text-brand-foreground"
                  : "rounded-full border px-4 py-2 text-sm font-medium hover:bg-muted"
              }
            >
              {p.label}
            </button>
          ))}
        </div>
        <label className="mt-4 block max-w-md">
          <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Model</span>
          <input
            value={s.model}
            onChange={(e) => setS({ ...s, model: e.target.value })}
            className={fieldCls + " mt-1"}
          />
        </label>
        <div className="mt-4 max-w-md">
          <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">
            API key — {providers.find((p) => p.id === s.provider)?.label}
          </span>
          {info.panelHint && (
            <p className="mt-1.5 flex items-center gap-2 text-[13px]">
              <span>
                Saved in this panel: <span className="font-medium">{info.panelHint}</span>
              </span>
              <button
                type="button"
                onClick={removeKey}
                disabled={keyPending}
                className="font-medium text-destructive hover:underline disabled:opacity-50"
              >
                Remove
              </button>
            </p>
          )}
          <div className="mt-1.5 flex flex-wrap gap-2">
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder={info.panelHint ? "Paste a new key to replace it" : "Paste the API key"}
              autoComplete="off"
              className={fieldCls + " min-w-52 flex-1"}
            />
            <button type="button" onClick={saveKey} disabled={keyPending || !keyInput.trim()} className={primaryBtn}>
              Save key
            </button>
          </div>
          <p className="mt-1.5 text-[13px] text-muted-foreground">
            {info.panelHint
              ? "Agent runs use this key."
              : info.envSet
                ? "No panel key yet — runs use the server environment key. Paste a key to override it."
                : "No key yet — paste one here so the agents can run."}
          </p>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Site</h2>
        <label className="mt-3 block max-w-md">
          <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Site name</span>
          <input
            value={s.siteName}
            onChange={(e) => setS({ ...s, siteName: e.target.value })}
            className={fieldCls + " mt-1"}
          />
        </label>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Maintenance mode</h2>
        <p className="mt-1 text-sm text-muted-foreground">Pause the app for users.</p>
        <ToggleRow
          label={s.maintenanceMode ? "On. Users are paused." : "Off. Users can sign in and run agents."}
          checked={s.maintenanceMode}
          onChange={(v) => setS({ ...s, maintenanceMode: v })}
        />
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Access</h2>
        <p className="mt-1 text-sm text-muted-foreground">Sign-in & signups.</p>
        <div className="mt-2 divide-y">
          <ToggleRow label="Email sign-in" checked={s.emailSignIn} onChange={(v) => setS({ ...s, emailSignIn: v })} />
          <ToggleRow label="Google sign-in" checked={s.googleSignIn} onChange={(v) => setS({ ...s, googleSignIn: v })} />
          <ToggleRow label="Open signups" checked={s.openSignups} onChange={(v) => setS({ ...s, openSignups: v })} />
        </div>
        <label className="mt-4 block">
          <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Announcement banner</span>
          <input
            value={s.announcement}
            onChange={(e) => setS({ ...s, announcement: e.target.value })}
            placeholder="Shown at the top of the app. Leave empty to hide."
            className={fieldCls + " mt-1"}
          />
        </label>
      </Card>

      <button
        type="button"
        disabled={pending}
        onClick={() =>
          save(
            {
              provider: s.provider,
              model: s.model,
              siteName: s.siteName,
              maintenanceMode: s.maintenanceMode,
              emailSignIn: s.emailSignIn,
              googleSignIn: s.googleSignIn,
              openSignups: s.openSignups,
              announcement: s.announcement,
            },
            "settings",
          )
        }
        className={primaryBtn}
      >
        Save changes
      </button>
    </div>
  );
}

/* ─── Tools & limits page ─── */

const TOOL_ROWS: { id: string; name: string }[] = [
  { id: "calculator", name: "Calculator" },
  { id: "web_search", name: "Web search" },
  { id: "http_request", name: "HTTP request" },
  { id: "weather", name: "Weather" },
  { id: "current_time", name: "Date & time" },
];

export function ToolsForm({ initial }: { initial: AdminSettings }) {
  const { pending, save } = useSave();
  const [tools, setTools] = useState(initial.tools);
  const [limits, setLimits] = useState(initial.limits);

  function setGate(id: string, key: "enabled" | "free" | "pro", v: boolean) {
    setTools((prev) => ({ ...prev, [id]: { ...prev[id], [key]: v } }));
  }
  function setLimit(key: keyof AdminSettings["limits"], v: string) {
    setLimits((prev) => ({ ...prev, [key]: Number(v) || 0 }));
  }

  return (
    <div className="space-y-4">
      <Card className="p-0">
        <h2 className="px-6 pt-6 text-lg font-semibold">Built-in tools</h2>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-y">
                <th className="px-4 py-3 text-left text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Tool</th>
                <th className="px-4 py-3 text-left text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Enabled</th>
                <th className="px-4 py-3 text-left text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Free plan</th>
                <th className="px-4 py-3 text-left text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Pro plan</th>
                <th className="px-4 py-3 text-left text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Credits</th>
              </tr>
            </thead>
            <tbody>
              {TOOL_ROWS.map((row) => {
                const gate = tools[row.id] ?? { enabled: true, free: true, pro: true };
                return (
                  <tr key={row.id} className="border-b last:border-0">
                    <td className="px-4 py-3 text-sm font-medium">{row.name}</td>
                    <td className="px-4 py-3"><Switch checked={gate.enabled} onCheckedChange={(v) => setGate(row.id, "enabled", v)} aria-label={`${row.name} enabled`} /></td>
                    <td className="px-4 py-3"><Switch checked={gate.free} onCheckedChange={(v) => setGate(row.id, "free", v)} aria-label={`${row.name} on Free`} /></td>
                    <td className="px-4 py-3"><Switch checked={gate.pro} onCheckedChange={(v) => setGate(row.id, "pro", v)} aria-label={`${row.name} on Pro`} /></td>
                    <td className="px-4 py-3 text-sm text-muted-foreground">Included</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <h2 className="text-lg font-semibold">Plan limits</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {(
            [
              ["maxAgentsFree", "Max agents · Free"],
              ["maxAgentsPro", "Max agents · Pro (0 = no cap)"],
              ["maxNodesPerAgent", "Max nodes per agent"],
              ["runsPerMinute", "Runs per minute"],
              ["httpTimeoutS", "HTTP timeout (s)"],
              ["maxToolCallsPerRun", "Max tool calls per run"],
            ] as [keyof AdminSettings["limits"], string][]
          ).map(([key, label]) => (
            <label key={key} className="block">
              <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">{label}</span>
              <input
                value={String(limits[key])}
                onChange={(e) => setLimit(key, e.target.value)}
                inputMode="numeric"
                className={fieldCls + " mt-1"}
              />
            </label>
          ))}
        </div>
      </Card>

      <button type="button" disabled={pending} onClick={() => save({ tools, limits }, "tools & limits")} className={primaryBtn}>
        Save changes
      </button>
    </div>
  );
}

/* ─── Moderation page ─── */

export function BlockedDomains({ initial }: { initial: string[] }) {
  const router = useRouter();
  const [domain, setDomain] = useState("");
  const [pending, start] = useTransition();
  function run(fn: () => Promise<ActionResult>) {
    start(async () => {
      const res = await fn();
      if (res.ok) {
        toast.success(res.message);
        setDomain("");
        router.refresh();
      } else toast.error(res.message);
    });
  }
  return (
    <div>
      <div className="flex max-w-md flex-wrap gap-2">
        <input
          value={domain}
          onChange={(e) => setDomain(e.target.value)}
          placeholder="example.com"
          className={fieldCls}
        />
        <button type="button" disabled={pending} onClick={() => run(() => addBlockedDomain(domain))} className={primaryBtn}>
          Add
        </button>
      </div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {initial.map((d) => (
          <button
            key={d}
            type="button"
            disabled={pending}
            onClick={() => run(() => removeBlockedDomain(d))}
            className="rounded-full border px-3 py-1 text-[13px] hover:bg-muted"
            title="Remove"
          >
            {d} ✕
          </button>
        ))}
      </div>
    </div>
  );
}

export function AbuseToggles({ initial }: { initial: AdminSettings["abuse"] }) {
  const { pending, save } = useSave();
  const [abuse, setAbuse] = useState(initial);
  return (
    <div>
      <div className="divide-y">
        <ToggleRow label="Block disposable emails" checked={abuse.blockDisposableEmails} onChange={(v) => setAbuse({ ...abuse, blockDisposableEmails: v })} />
        <ToggleRow label="Auto-suspend on abuse" checked={abuse.autoSuspendOnAbuse} onChange={(v) => setAbuse({ ...abuse, autoSuspendOnAbuse: v })} />
        <ToggleRow label="Require email verification" checked={abuse.requireEmailVerification} onChange={(v) => setAbuse({ ...abuse, requireEmailVerification: v })} />
      </div>
      <button type="button" disabled={pending} onClick={() => save({ abuse }, "moderation")} className={outlineBtn + " mt-3"}>
        Save protection settings
      </button>
    </div>
  );
}

/* ─── Team page ─── */

export function InviteAdminForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [pending, start] = useTransition();
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const res = await inviteAdmin(email);
          if (res.ok) {
            toast.success(res.message);
            setEmail("");
            router.refresh();
          } else toast.error(res.message);
        });
      }}
      className="flex max-w-md flex-wrap gap-2"
    >
      <input value={email} onChange={(e) => setEmail(e.target.value)} placeholder="teammate@email.com" className={fieldCls + " min-w-52 flex-1"} />
      <button type="submit" disabled={pending} className={primaryBtn}>
        Invite admin
      </button>
    </form>
  );
}

export function RemoveAdminButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const res = await removeAdmin(userId);
          if (res.ok) {
            toast.success(res.message);
            router.refresh();
          } else toast.error(res.message);
        })
      }
      className="text-[13px] font-medium text-[#d03b3b] hover:underline"
    >
      Remove {name.split(" ")[0]}
    </button>
  );
}

export function DismissFlagButton({ flagId }: { flagId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const { dismissFlag } = await import("@/lib/actions/admin");
          const res = await dismissFlag(flagId);
          if (res.ok) {
            toast.success(res.message);
            router.refresh();
          } else toast.error(res.message);
        })
      }
      className={outlineBtn + " px-4 py-1.5 text-[13px]"}
    >
      Dismiss
    </button>
  );
}

export { Label };
