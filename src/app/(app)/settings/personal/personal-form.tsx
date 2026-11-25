"use client";

import { useTheme } from "next-themes";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { updateProfileName } from "@/lib/actions/preferences";

export function PersonalForm({ name, email, role }: { name: string; email: string; role: string }) {
  const [value, setValue] = useState(name);
  const [pending, startTransition] = useTransition();
  const { theme, setTheme } = useTheme();
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Label htmlFor="profile-name">Name</Label>
        <div className="flex gap-2">
          <Input
            id="profile-name"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Your name"
            className="max-w-sm"
          />
          <Button
            disabled={pending || value.trim() === name}
            onClick={() =>
              startTransition(async () => {
                const res = await updateProfileName(value);
                if (res.ok) toast.success("Name saved.");
                else toast.error(res.error ?? "Could not save.");
              })
            }
          >
            Save
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">This is the name shown on your account and your agents.</p>
      </div>
      <div className="space-y-2">
        <Label>Email</Label>
        <p className="text-sm">{email}</p>
        <p className="text-xs text-muted-foreground">
          You sign in with a code sent to this email — there is no password to change.
        </p>
      </div>
      <div className="space-y-2">
        <Label>Role</Label>
        <p className="text-sm capitalize">{role}</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="theme-select">Theme</Label>
        <Select value={theme ?? "system"} onValueChange={setTheme}>
          <SelectTrigger id="theme-select" className="max-w-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="system">System default</SelectItem>
            <SelectItem value="light">Light</SelectItem>
            <SelectItem value="dark">Dark</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">Changes the whole app right away.</p>
      </div>
    </div>
  );
}
