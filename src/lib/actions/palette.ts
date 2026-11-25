"use server";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/session";

/**
 * Command palette data (item 8): one lean read of everything the palette can
 * jump to — workflows, standalone agents, projects, credentials and data
 * tables. The palette filters locally, like a launcher should.
 */

export interface PaletteItem {
  id: string;
  name: string;
  /** Owning project name, or "Personal". */
  space: string;
  updatedAt: string;
}

export interface PaletteData {
  workflows: PaletteItem[];
  agents: PaletteItem[];
  /** Most recently updated workflows + agents, newest first (max 3). */
  recent: (PaletteItem & { kind: string })[];
  projects: { id: string; name: string }[];
  credentials: PaletteItem[];
  dataTables: PaletteItem[];
}

export async function getPaletteData(): Promise<PaletteData> {
  const user = await requireUser();
  const [agents, projects, credentials, dataTables] = await Promise.all([
    prisma.agent.findMany({
      where: { userId: user.id, archived: false },
      orderBy: { updatedAt: "desc" },
      take: 60,
      select: {
        id: true,
        name: true,
        kind: true,
        updatedAt: true,
        project: { select: { name: true } },
      },
    }),
    prisma.project.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "asc" },
      select: { id: true, name: true },
    }),
    prisma.credential.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 60,
      select: {
        id: true,
        name: true,
        createdAt: true,
        project: { select: { name: true } },
      },
    }),
    prisma.dataTable.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
      take: 60,
      select: {
        id: true,
        name: true,
        updatedAt: true,
        project: { select: { name: true } },
      },
    }),
  ]);

  const item = (row: {
    id: string;
    name: string;
    project: { name: string } | null;
    updatedAt?: Date;
    createdAt?: Date;
  }): PaletteItem => ({
    id: row.id,
    name: row.name,
    space: row.project?.name ?? "Personal",
    updatedAt: (row.updatedAt ?? row.createdAt ?? new Date()).toISOString(),
  });

  return {
    workflows: agents.filter((a) => a.kind !== "agent").map(item),
    agents: agents.filter((a) => a.kind === "agent").map(item),
    recent: agents.slice(0, 3).map((a) => ({ ...item(a), kind: a.kind })),
    projects,
    credentials: credentials.map(item),
    dataTables: dataTables.map(item),
  };
}
