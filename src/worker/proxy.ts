import {
  NO_USAGE,
  resultsRequest,
  startRequest,
  type Reply,
  type ToolResult,
} from "../protocol/live.ts";
import { MAX_BODY_BYTES } from "./limits.ts";
import type { Progress } from "./live-run.ts";
import { logFailure } from "./provider-failure.ts";

/** What the proxy needs of the object that holds a run. */
export interface RunHandle {
  start(text: string): Promise<Progress>;
  results(results: readonly ToolResult[]): Promise<Progress | undefined>;
}

export interface ProxyOptions {
  /** The kill switch. */
  readonly isOn: () => Promise<boolean>;
  readonly create: () => { readonly id: string; readonly run: RunHandle };
  /** Nothing when the id cannot be one of a run. */
  readonly find: (id: string) => RunHandle | undefined;
}

// `_headers` does not apply to the answers of a Worker.
const HEADERS = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
  "X-Content-Type-Options": "nosniff",
};

const answer = (status: number, body: Reply | { readonly error: string }): Response =>
  new Response(JSON.stringify(body), { status, headers: HEADERS });

const INVALID = "invalid-request";

/** The body as text, or nothing as soon as it passes the limit: the rest is not read. */
async function readUpTo(limit: number, { body }: Request): Promise<string | undefined> {
  if (!body) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/** The body as JSON, or a refusal. The type of the content keeps the forms of other sites out. */
async function read(request: Request): Promise<{ body: unknown } | Response> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return answer(400, { error: INVALID });
  }
  const text = await readUpTo(MAX_BODY_BYTES, request);
  if (text === undefined) return answer(413, { error: "too-large" });
  try {
    const body: unknown = JSON.parse(text);
    return { body };
  } catch {
    return answer(400, { error: INVALID });
  }
}

async function route(request: Request, { isOn, create, find }: ProxyOptions): Promise<Response> {
  const { pathname } = new URL(request.url);
  const results = /^\/api\/runs\/([^/]+)\/results$/.exec(pathname);
  if (pathname !== "/api/runs" && !results) return answer(404, { error: "not-found" });
  if (request.method !== "POST") return answer(405, { error: "method-not-allowed" });

  const id = results?.[1] ?? "";
  if (!(await isOn())) {
    return answer(200, { run: id, step: { kind: "failed", reason: "off" }, usage: NO_USAGE });
  }
  const sent = await read(request);
  if (sent instanceof Response) return sent;

  if (!results) {
    const { data } = startRequest.safeParse(sent.body);
    if (!data) return answer(400, { error: INVALID });
    const created = create();
    const progress = await created.run.start(data.text.trim());
    return answer(200, { run: created.id, ...progress });
  }
  const { data } = resultsRequest.safeParse(sent.body);
  if (!data) return answer(400, { error: INVALID });
  const progress = await find(id)?.results(data.results);
  // The run is over or forgotten, or these results are not the ones that it asked for.
  return progress ? answer(200, { run: id, ...progress }) : answer(409, { error: "rejected" });
}

/** Answers a request under `/api/`. An error is never described: it could hold what was sent. */
export async function handle(request: Request, options: ProxyOptions): Promise<Response> {
  try {
    return await route(request, options);
  } catch (error) {
    logFailure(error);
    return answer(500, { error: "failed" });
  }
}

/** Anything but this value means off, also when it cannot be read. */
export async function isSwitchedOn(
  settings: { get(key: string): Promise<string | null> } | undefined,
): Promise<boolean> {
  try {
    return (await settings?.get("live")) === "on";
  } catch {
    return false;
  }
}
