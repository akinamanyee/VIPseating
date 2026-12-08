import type { ProjectDetail, ProjectError, ProjectSummary } from "./projectTypes";

export interface ProjectCall<T> {
  ok: boolean;
  status: number;
  error: ProjectError | "";
  holder: string;
  data: T | null;
}

async function call<T>(path: string, init?: RequestInit, token = ""): Promise<ProjectCall<T>> {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set("content-type", "application/json");
  if (token) headers.set("x-lock-token", token);
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers, cache: "no-store" });
  } catch {
    return { ok: false, status: 0, error: "unavailable", holder: "", data: null };
  }
  const payload = (await response.json().catch(() => null)) as { error?: string; holder?: string } | null;
  if (!response.ok) {
    const error = payload?.error;
    return {
      ok: false,
      status: response.status,
      error: error === "locked" || error === "bad_code" || error === "name_required" || error === "too_large" || error === "not_found" || error === "unavailable" ? error : "unavailable",
      holder: payload?.holder ?? "",
      data: null,
    };
  }
  return { ok: true, status: response.status, error: "", holder: "", data: payload as T };
}

export function createProject(name: string, plan?: unknown) {
  return call<{ code: string; ownerCode: string; project: ProjectDetail }>("/api/projects", {
    method: "POST",
    body: JSON.stringify({ name, plan }),
  });
}

export function listProjects(codes: string[]) {
  const query = new URLSearchParams({ codes: codes.join(",") });
  return call<{ projects: ProjectSummary[] }>(`/api/projects?${query.toString()}`);
}

export function getProject(code: string, token = "") {
  return call<ProjectDetail>(`/api/projects/${encodeURIComponent(code)}`, undefined, token);
}

export function postProject<T>(code: string, token: string, body: Record<string, unknown>) {
  return call<T>(`/api/projects/${encodeURIComponent(code)}`, { method: "POST", body: JSON.stringify(body) }, token);
}
