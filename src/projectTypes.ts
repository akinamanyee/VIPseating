export const EVENT_KINDS = ["started", "finished", "abandoned", "takeover", "completed", "undo"] as const;

export type EventKind = (typeof EVENT_KINDS)[number];

export interface ProjectEvent {
  kind: EventKind;
  name: string;
  at: string;
}

export interface ProjectLock {
  name: string;
  mine: boolean;
}

export interface ProjectDetail {
  code: string;
  name: string;
  plan: unknown;
  updatedAt: string;
  lock: ProjectLock | null;
  events: ProjectEvent[];
  completedAt: string | null;
  completedBy: string | null;
  purgeAt: string | null;
}

export interface ProjectSummary {
  code: string;
  name: string;
  updatedAt: string;
  lockName: string | null;
  finished: { name: string; at: string } | null;
  completedAt: string | null;
  purgeAt: string | null;
}

export type ProjectError = "not_found" | "locked" | "bad_code" | "name_required" | "too_large" | "unavailable";
