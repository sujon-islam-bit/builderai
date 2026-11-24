"use client";

import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { EndNodeData, StartNodeData } from "@/lib/agents/schema";
import { Field, Section } from "./fields";

export function StartConfig({ data, onChange }: { data: StartNodeData; onChange: (patch: Partial<StartNodeData>) => void }) {
  return (
    <Section title="Start">
      <Field label="Name">
        {(id) => <Input id={id} value={data.label} maxLength={80} onChange={(e) => onChange({ label: e.target.value })} />}
      </Field>
      <Field label="Welcome message" hint="Shown at the top of the test chat before the first message.">
        {(id) => (
          <Textarea
            id={id}
            rows={3}
            maxLength={500}
            value={data.welcomeMessage}
            onChange={(e) => onChange({ welcomeMessage: e.target.value })}
            placeholder="Hi! Ask me anything."
          />
        )}
      </Field>
      <p className="text-[11px] text-muted-foreground">
        Every run begins here with the user&apos;s message. Connect it to the first Agent or Router.
      </p>
    </Section>
  );
}

export function EndConfig({ data, onChange }: { data: EndNodeData; onChange: (patch: Partial<EndNodeData>) => void }) {
  return (
    <Section title="End">
      <Field label="Name">
        {(id) => <Input id={id} value={data.label} maxLength={80} onChange={(e) => onChange({ label: e.target.value })} />}
      </Field>
      <p className="text-[11px] text-muted-foreground">
        The run finishes here, and the last agent&apos;s answer is returned to the user. A step with no outgoing connection also ends the run.
      </p>
    </Section>
  );
}
