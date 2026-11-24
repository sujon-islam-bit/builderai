"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { saveSettings, type ActionResult } from "@/lib/actions/admin";
import type { AdminSettings } from "@/lib/admin/settings";
import { fieldCls, outlineBtn, primaryBtn } from "@/components/admin/ui";

export function PlanCreditsEditor({ free, pro }: { free: number; pro: number }) {
  const router = useRouter();
  const [freeVal, setFreeVal] = useState(String(free));
  const [proVal, setProVal] = useState(String(pro));
  const [pending, start] = useTransition();

  function save() {
    const f = Number(freeVal);
    const p = Number(proVal);
    if (!Number.isFinite(f) || !Number.isFinite(p) || f < 0 || p < 0) {
      toast.error("Enter valid credit numbers.");
      return;
    }
    start(async () => {
      const res: ActionResult = await saveSettings({ planCredits: { free: f, pro: p } }, "plan credits");
      if (res.ok) {
        toast.success("Plan credits saved — they apply to new checks right away.");
        router.refresh();
      } else toast.error(res.message);
    });
  }

  return (
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <label className="block">
        <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Free credits</span>
        <input value={freeVal} onChange={(e) => setFreeVal(e.target.value)} inputMode="numeric" className={fieldCls + " mt-1 w-32"} />
      </label>
      <label className="block">
        <span className="text-[11px] font-medium tracking-[0.14em] text-muted-foreground uppercase">Pro credits / month</span>
        <input value={proVal} onChange={(e) => setProVal(e.target.value)} inputMode="numeric" className={fieldCls + " mt-1 w-36"} />
      </label>
      <button type="button" disabled={pending} onClick={save} className={outlineBtn}>
        Save credits
      </button>
    </div>
  );
}

export function NewPlanForm({ existing }: { existing: AdminSettings["customPlans"] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [credits, setCredits] = useState("");
  const [pending, start] = useTransition();

  function save() {
    const p = Number(price);
    const c = Number(credits);
    if (name.trim().length < 2 || !Number.isFinite(p) || !Number.isFinite(c)) {
      toast.error("Fill name, price and credits.");
      return;
    }
    start(async () => {
      const res = await saveSettings(
        { customPlans: [...existing, { name: name.trim(), price: p, credits: c }] },
        "plans",
      );
      if (res.ok) {
        toast.success(`Plan "${name.trim()}" added. It can be sold once Paddle is connected.`);
        setOpen(false);
        setName("");
        setPrice("");
        setCredits("");
        router.refresh();
      } else toast.error(res.message);
    });
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={primaryBtn}>
        New plan
      </button>
    );
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Plan name" className={fieldCls + " w-36"} />
      <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="$ / mo" inputMode="numeric" className={fieldCls + " w-24"} />
      <input value={credits} onChange={(e) => setCredits(e.target.value)} placeholder="Credits" inputMode="numeric" className={fieldCls + " w-24"} />
      <button type="button" disabled={pending} onClick={save} className={primaryBtn}>
        Add plan
      </button>
      <button type="button" onClick={() => setOpen(false)} className={outlineBtn}>
        Cancel
      </button>
    </div>
  );
}
