"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { KeyRoundIcon } from "lucide-react";
import { removeByok, saveByok } from "@/lib/actions/byok";
import { BYOK_PROVIDERS, type ByokProvider } from "@/lib/byok-public";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

export type ByokFormInitial = {
  enabled: boolean;
  provider: ByokProvider;
  model: string;
  keyHint: string | null;
};

export function ByokForm({ initial }: { initial: ByokFormInitial }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [provider, setProvider] = useState<ByokProvider>(initial.provider);
  const [model, setModel] = useState(initial.model);
  const [apiKey, setApiKey] = useState("");
  const [enabled, setEnabled] = useState(initial.enabled);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const providerMeta = BYOK_PROVIDERS.find((p) => p.id === provider) ?? BYOK_PROVIDERS[0];

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await saveByok({ provider, model, apiKey, enabled });
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) {
        setApiKey("");
        router.refresh();
      }
    });
  }

  function remove() {
    setMessage(null);
    startTransition(async () => {
      const result = await removeByok();
      setMessage({ ok: result.ok, text: result.message });
      if (result.ok) {
        setEnabled(false);
        setApiKey("");
        router.refresh();
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRoundIcon className="size-5" /> Your own API key (BYOK)
        </CardTitle>
        <CardDescription>
          Use your own API key instead of credits. While this is on, runs cost <strong>no credits</strong> — your provider
          bills you. Your key stays encrypted and is never shown again.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="byok-provider">Provider</Label>
            <select
              id="byok-provider"
              value={provider}
              onChange={(e) => setProvider(e.target.value as ByokProvider)}
              className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {BYOK_PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="byok-model">Model {provider === "claude" ? "(set by each agent)" : "(optional)"}</Label>
            <Input
              id="byok-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder={providerMeta.defaultModel || "The agent's own model"}
              disabled={provider === "claude"}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="byok-key">API key</Label>
          <Input
            id="byok-key"
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={initial.keyHint ? `${initial.keyHint} saved — paste a new key to replace it` : providerMeta.keyHint}
            autoComplete="off"
          />
          {initial.keyHint && <p className="text-xs text-muted-foreground">A key ending in {initial.keyHint.slice(-4)} is saved.</p>}
        </div>

        <div className="flex items-center justify-between gap-4 rounded-lg border p-3">
          <div>
            <p className="text-sm font-medium">Use my key for runs</p>
            <p className="text-xs text-muted-foreground">On: runs use your key and spend no credits. Off: runs spend credits as usual.</p>
          </div>
          <Switch checked={enabled} onCheckedChange={setEnabled} aria-label="Use my key for runs" />
        </div>

        {message && (
          <p className={`text-sm ${message.ok ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>{message.text}</p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={save} disabled={pending}>
            {pending ? "Saving…" : "Save key settings"}
          </Button>
          {initial.keyHint && (
            <Button variant="ghost" onClick={remove} disabled={pending} className="text-destructive hover:text-destructive">
              Remove saved key
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
