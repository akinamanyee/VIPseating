import {
  deleteProject,
  finishEditing,
  getProject,
  markCompleted,
  rotateCode,
  saveProject,
  startEditing,
  takeOver,
  undoCompleted,
} from "../../../../server/projects";
import { normalizeShareCode } from "../../../../shareCode";
import { fail, fromBody, json, limited, lockToken, unavailable } from "../respond";
import { allowShared, clientKey, MUTATE_CODE_LIMIT, MUTATE_IP_LIMIT, MUTATE_WINDOW_MS } from "../../../../server/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

export async function GET(request: Request, context: Context) {
  const { code } = await context.params;
  try {
    const result = await getProject(code, lockToken(request), clientKey(request));
    if (!result.ok) return fail(result);
    return json(result.data);
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: Request, context: Context) {
  const { code } = await context.params;
  const ip = clientKey(request);
  const projectKey = normalizeShareCode(code).slice(0, 26) || "-";
  try {
    const allowed = await allowShared([
      { key: `mutate:${ip}:${projectKey}`, limit: MUTATE_CODE_LIMIT, windowMs: MUTATE_WINDOW_MS },
      { key: `mutate:${ip}`, limit: MUTATE_IP_LIMIT, windowMs: MUTATE_WINDOW_MS },
    ]);
    if (!allowed) return limited();
  } catch (error) {
    return unavailable(error);
  }
  const body = await fromBody(request);
  if (body instanceof Response) return body;
  const token = lockToken(request);
  const action = typeof body.action === "string" ? body.action : "";
  try {
    if (action === "save") {
      const result = await saveProject(code, token, body.name, body.plan);
      if (!result.ok) return fail(result);
      return json(result.data);
    }
    if (action === "lock") {
      const result = await startEditing(code, body.name, token);
      if (!result.ok) return fail(result);
      return json(result.data);
    }
    if (action === "finish") {
      const result = await finishEditing(code, token);
      if (!result.ok) return fail(result);
      return json(result.data);
    }
    if (action === "takeover") {
      const result = await takeOver(code, body.name, body.owner);
      if (!result.ok) return fail(result);
      return json(result.data);
    }
    if (action === "rotate") {
      const result = await rotateCode(code, body.confirm, token);
      if (!result.ok) return fail(result);
      return json(result.data);
    }
    if (action === "delete") {
      const result = await deleteProject(code, body.confirm);
      if (!result.ok) return fail(result);
      return json(result.data);
    }
    if (action === "complete") {
      const result = await markCompleted(code, body.confirm, body.name);
      if (!result.ok) return fail(result);
      return json(result.data);
    }
    if (action === "undo") {
      const result = await undoCompleted(code, body.confirm, body.name);
      if (!result.ok) return fail(result);
      return json(result.data);
    }
    return json({ error: "bad_code" }, 400);
  } catch (error) {
    return unavailable(error);
  }
}
