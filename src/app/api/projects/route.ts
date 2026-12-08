import { createProject, listProjects } from "../../../server/projects";
import { fail, fromBody, json, unavailable } from "./respond";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const codes = new URL(request.url).searchParams.get("codes") ?? "";
  try {
    const projects = await listProjects(codes.split(",").map((code) => code.trim()).filter(Boolean));
    return json({ projects });
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: Request) {
  const body = await fromBody(request);
  if (body instanceof Response) return body;
  try {
    const result = await createProject(body.name, body.plan);
    if (!result.ok) return fail(result);
    return json(result.data, 201);
  } catch (error) {
    return unavailable(error);
  }
}
