"use client";

import { Calendar, ChevronDown, FileText, Folder, KeyRound, LayoutGrid, Mail, MoreHorizontal, Plus, Search, Table } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { deleteCredential, describeCredential, renameCredential, type CredentialSummary } from "@/lib/actions/credentials";
import { cn } from "@/lib/utils";

/**
 * Personal → Credentials (n8n structure): the list of connected accounts,
 * the empty state, and the Create credential flow (type picker → the
 * Gmail account dialog with Connection / Sharing / Details).
 */

const UPCOMING_TYPES = ["Telegram", "Slack", "Notion", "Discord", "WhatsApp"];

/** The Google family apps served by the one connect-service Google connection. */
const GOOGLE_APP_CARDS = [
  { name: "Google Sheets", line: "Read rows from a spreadsheet and add new rows to it.", icon: Table },
  { name: "Google Drive", line: "List, read and upload files in the connected Drive.", icon: Folder },
  { name: "Google Calendar", line: "See calendar events and create new ones.", icon: Calendar },
  { name: "Google Docs", line: "Read and write documents in the connected account.", icon: FileText },
];

export function CredentialsScreen({
  credentials,
  googleReady,
  userName,
  userEmail,
  flag,
  openCreate = false,
  projectId = null,
  embedded = false,
  heading = "Personal",
  createWorkflowHref = "/personal",
  buildHref = "/build",
  connectConfigured = false,
  connectUrl = null,
  googleConnected = false,
}: {
  credentials: CredentialSummary[];
  googleReady: boolean;
  userName: string;
  userEmail: string;
  flag: string | null;
  openCreate?: boolean;
  /** Connect service switched on (CONNECT_SERVICE_URL + key present). */
  connectConfigured?: boolean;
  /** The signed-in user's Google connect link, when configured. */
  connectUrl?: string | null;
  /** A connect:google credential exists for this user. */
  googleConnected?: boolean;
  /** When set, new connections are filed into this project. */
  projectId?: string | null;
  /** Inside a project page: the page provides the heading + tabs. */
  embedded?: boolean;
  heading?: string;
  createWorkflowHref?: string;
  buildHref?: string;
}) {
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(openCreate);

  useEffect(() => {
    if (flag === "connected") toast.success("Gmail connected — you can use it in workflow steps now.");
    if (flag === "gconnected") toast.success("Google account connected — Sheets, Drive, Calendar and Docs can use it now.");
    if (flag === "error") toast.error("The Google connection did not finish. Please try again.");
    if (flag) router.replace(window.location.pathname);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flag]);

  return (
    <div className={embedded ? "w-full" : "mx-auto w-full max-w-[1100px] p-4 sm:p-6"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        {!embedded && (
          <div>
            <h1 className="text-xl font-semibold">{heading}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">Workflows, credentials and data tables owned by you</p>
          </div>
        )}
        <div className="flex">
          <Button className="rounded-r-none bg-brand text-white hover:bg-brand/90" onClick={() => setCreateOpen(true)}>
            Create credential
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="rounded-l-none border-l border-white/25 bg-brand px-2 text-white hover:bg-brand/90" aria-label="More create options">
                <ChevronDown className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href={createWorkflowHref}>Create workflow</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/variables?new=1">Create variable</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/datatables?new=1">Create data table</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href={buildHref}>Create agent</Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {!embedded && (
        <div className="mt-5 flex gap-5 overflow-x-auto border-b text-sm whitespace-nowrap">
          <Link href="/personal" className="pb-2 text-muted-foreground hover:text-foreground">
            Workflows
          </Link>
          <span className="border-b-2 border-foreground pb-2 font-medium">Credentials</span>
          <Link href="/executions" className="pb-2 text-muted-foreground hover:text-foreground">
            Executions
          </Link>
          <Link href="/dashboard/variables" className="pb-2 text-muted-foreground hover:text-foreground">
            Variables
          </Link>
          <Link href="/dashboard/datatables" className="pb-2 text-muted-foreground hover:text-foreground">
            Data tables
          </Link>
        </div>
      )}

      {credentials.length === 0 ? (
        <div className="flex flex-col items-center py-20 text-center">
          <span className="grid size-12 place-items-center rounded-full bg-muted">
            <Plus className="size-6 text-muted-foreground" />
          </span>
          <p className="mt-4 font-medium">Create your first credential</p>
          <p className="mt-1 max-w-sm text-sm text-muted-foreground">Credentials let workflows interact with your apps and services</p>
          <Button className="mt-5 bg-foreground text-background hover:bg-foreground/90" onClick={() => setCreateOpen(true)}>
            Create credential
          </Button>
        </div>
      ) : (
        <ul className="mt-4 divide-y rounded-xl border">
          {credentials.map((c) => (
            <CredentialRow key={c.id} credential={c} />
          ))}
        </ul>
      )}

      <div className="mt-8">
        <h2 className="text-sm font-semibold">Google apps</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">One Google connection covers all four apps — connect once, use it everywhere.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {GOOGLE_APP_CARDS.map((app) => (
            <div key={app.name} className="flex items-center gap-3 rounded-xl border p-3.5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-green-600/10 text-green-700 dark:text-green-400">
                <app.icon className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{app.name}</p>
                <p className="text-xs text-muted-foreground">{app.line}</p>
              </div>
              {googleConnected ? (
                <span className="shrink-0 rounded-full bg-green-600/10 px-2.5 py-1 text-[11px] font-medium text-green-700 dark:text-green-400">
                  Connected
                </span>
              ) : connectConfigured && connectUrl ? (
                <a
                  href={connectUrl}
                  className="shrink-0 rounded-md bg-brand px-3 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-brand/90"
                >
                  Connect
                </a>
              ) : (
                <span className="shrink-0 rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">Not available yet</span>
              )}
            </div>
          ))}
        </div>
        {!googleConnected && !connectConfigured ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Google app connections are not switched on for this workspace yet — the owner first needs to start the connect service.
          </p>
        ) : null}
      </div>

      <CreateCredentialDialog open={createOpen} onOpenChange={setCreateOpen} googleReady={googleReady} userName={userName} userEmail={userEmail} projectId={projectId} />
    </div>
  );
}

function CredentialRow({ credential }: { credential: CredentialSummary }) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [renameOpen, setRenameOpen] = useState(false);
  const [describeOpen, setDescribeOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [name, setName] = useState(credential.name);
  const [description, setDescription] = useState(credential.description ?? "");

  const saveRename = () => {
    startTransition(async () => {
      const res = await renameCredential({ id: credential.id, name });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success("Credential renamed.");
        setRenameOpen(false);
        router.refresh();
      }
    });
  };
  const saveDescription = () => {
    startTransition(async () => {
      const res = await describeCredential({ id: credential.id, description });
      if (!res.ok) toast.error(res.error);
      else {
        toast.success("Description saved.");
        setDescribeOpen(false);
        router.refresh();
      }
    });
  };
  const doDelete = () => {
    startTransition(async () => {
      const res = await deleteCredential(credential.id);
      if (!res.ok) toast.error(res.error);
      else {
        toast.success("Credential deleted. Steps using it will stop working until another account is chosen.");
        setDeleteOpen(false);
        router.refresh();
      }
    });
  };

  const isConnectGoogle = credential.type === "connect:google";
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      {isConnectGoogle ? (
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">
          <LayoutGrid className="size-5" />
        </span>
      ) : (
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-red-500/10 text-red-500">
          <Mail className="size-5" />
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{credential.name}</p>
        <p className="truncate text-xs text-muted-foreground">
          {isConnectGoogle
            ? `Google account · Sheets, Drive, Calendar, Docs · Connected ${new Date(credential.createdAt).toLocaleDateString()}`
            : `Gmail OAuth2 API${credential.email ? ` · ${credential.email}` : ""} · Connected ${new Date(credential.createdAt).toLocaleDateString()}`}
        </p>
        {credential.description ? <p className="mt-0.5 truncate text-xs text-muted-foreground italic">{credential.description}</p> : null}
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Credential actions">
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => setRenameOpen(true)}>Rename</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDescribeOpen(true)}>Edit description</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive" onClick={() => setDeleteOpen(true)}>
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename credential</DialogTitle>
          </DialogHeader>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRenameOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveRename} disabled={!name.trim()}>
              Save
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={describeOpen} onOpenChange={setDescribeOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Description</DialogTitle>
          </DialogHeader>
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={512}
            rows={4}
            placeholder="Tell AI when to use this credential, for example, for production reports"
          />
          <p className="text-right text-xs text-muted-foreground">{description.length}/512</p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDescribeOpen(false)}>
              Cancel
            </Button>
            <Button onClick={saveDescription}>Save</Button>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this credential?</AlertDialogTitle>
            <AlertDialogDescription>
              Workflow steps using “{credential.name}” will stop working until another account is chosen. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

function CreateCredentialDialog({
  open,
  onOpenChange,
  googleReady,
  userName,
  userEmail,
  projectId = null,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  googleReady: boolean;
  userName: string;
  userEmail: string;
  projectId?: string | null;
}) {
  const [step, setStep] = useState<"pick" | "gmail">("pick");
  const [tab, setTab] = useState<"connection" | "sharing" | "details">("connection");
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (open) {
      setStep("pick");
      setTab("connection");
      setSearch("");
    }
  }, [open ]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[640px]">
        {step === "pick" ? (
          <>
            <DialogHeader>
              <DialogTitle>Add new credential</DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">Select a credential to create</p>
            <div className="relative">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search for app" className="pl-9" autoFocus />
            </div>
            <ul className="max-h-[320px] divide-y overflow-y-auto rounded-lg border">
              {"gmail oauth2 api".includes(search.toLowerCase()) || "gmail".includes(search.toLowerCase()) ? (
                <li>
                  <button type="button" className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-muted" onClick={() => setStep("gmail")}>
                    <span className="grid size-8 place-items-center rounded-md bg-red-500/10 text-red-500">
                      <Mail className="size-4" />
                    </span>
                    <span className="font-medium">Gmail OAuth2 API</span>
                  </button>
                </li>
              ) : null}
              {UPCOMING_TYPES.filter((t) => t.toLowerCase().includes(search.toLowerCase())).map((t) => (
                <li key={t} className="flex items-center gap-3 px-3 py-2.5 text-muted-foreground">
                  <span className="grid size-8 place-items-center rounded-md bg-muted">
                    <KeyRound className="size-4" />
                  </span>
                  <span>{t}</span>
                  <span className="ml-auto rounded-full bg-muted px-2 py-0.5 text-[11px]">Soon</span>
                </li>
              ))}
            </ul>
            <div className="flex justify-end">
              <Button onClick={() => setStep("gmail")}>Continue</Button>
            </div>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <span className="grid size-8 place-items-center rounded-md bg-red-500/10 text-red-500">
                  <Mail className="size-4" />
                </span>
                Gmail account
              </DialogTitle>
            </DialogHeader>
            <p className="text-sm text-muted-foreground">
              Gmail OAuth2 API <span className="float-right">Docs</span>
            </p>
            <div className="flex gap-4">
              <div className="flex w-32 shrink-0 flex-col gap-1 text-sm">
                {(["connection", "sharing", "details"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={cn("rounded-md px-2 py-1.5 text-left capitalize", tab === t ? "bg-muted font-medium" : "text-muted-foreground hover:bg-muted/60")}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="min-w-0 flex-1">
                {tab === "connection" ? (
                  <div>
                    <p className="font-medium">Setup credential</p>
                    {googleReady ? (
                      <>
                        <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200">
                          ⚠ Connect your account to use this credential
                          <a href={projectId ? `/api/credentials/google/connect?project=${projectId}` : "/api/credentials/google/connect"} className="mt-2 flex w-fit items-center gap-2 rounded-md border bg-white px-3 py-1.5 font-medium text-foreground shadow-sm dark:bg-background">
                            <span className="font-bold text-blue-600">G</span> Sign in with Google
                          </a>
                        </div>
                        <p className="mt-3 text-xs text-muted-foreground">
                          You will be sent to Google to approve access, then brought back here. The credential is saved only after Google confirms.
                        </p>
                      </>
                    ) : (
                      <div className="mt-3 rounded-lg border p-3 text-sm text-muted-foreground">
                        Google sign-in is not switched on for this workspace yet — the owner first needs to add the Google app keys (Client ID and
                        Secret). Once that is done, this button will connect your Gmail.
                        <span className="mt-2 flex w-fit cursor-not-allowed items-center gap-2 rounded-md border px-3 py-1.5 font-medium opacity-50">
                          <span className="font-bold">G</span> Sign in with Google
                        </span>
                      </div>
                    )}
                  </div>
                ) : tab === "sharing" ? (
                  <div className="text-sm">
                    <p className="text-muted-foreground">Sharing a credential allows people to use it in their workflows. They cannot access credential details.</p>
                    <div className="mt-3 flex items-center gap-2 rounded-lg border p-2.5">
                      <span className="grid size-8 place-items-center rounded-full bg-brand/15 font-semibold text-brand">
                        {userName.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="min-w-0 flex-1 truncate">
                        {userName} <span className="block truncate text-xs text-muted-foreground">{userEmail}</span>
                      </span>
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[11px]">Owner</span>
                    </div>
                    <p className="mt-3 text-xs text-muted-foreground">Sharing with other people arrives with Projects.</p>
                  </div>
                ) : (
                  <div>
                    <Textarea rows={4} maxLength={512} disabled placeholder="Tell AI when to use this credential, for example, for production reports" />
                    <p className="mt-1 text-right text-xs text-muted-foreground">0/512</p>
                    <p className="text-xs text-muted-foreground">You can add a description after connecting, from the credential's ⋯ menu.</p>
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
