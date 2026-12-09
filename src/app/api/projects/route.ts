import { createProject, listProjects } from "../../../server/projects";
import { allow, allowShared, clientKey, CREATE_LIMIT, CREATE_WINDOW_MS } from "../../../server/rateLimit";
import { fail, fromBody, json, limited, unavailable } from "./respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!allow(`list:${clientKey(request)}`, 30, 60_000)) return json({ error: "not_found" }, 429);
  const codes = new URL(request.url).searchParams.get("codes") ?? "";
  try {
    const projects = await listProjects(codes.split(",").map((code) => code.trim()).filter(Boolean));
    return json({ projects });
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: Request) {
  try {
    const allowed = await allowShared([
      { key: `create:${clientKey(request)}`, limit: CREATE_LIMIT, windowMs: CREATE_WINDOW_MS },
    ]);
    if (!allowed) return limited();
    const body = await fromBody(request);
    if (body instanceof Response) return body;
    const result = await createProject(body.name, body.plan);
    if (!result.ok) return fail(result);
    return json(result.data, 201);
  } catch (error) {
    return unavailable(error);
  }
}
