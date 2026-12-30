import type { Client } from "@modelcontextprotocol/client";
import {
  MAX_CALLS,
  NO_USAGE,
  reply,
  withUnknownCall,
  type Reply,
  type ToolCall,
  type ToolResult,
  type Usage,
} from "../protocol/live.ts";
import { parsePlan, PlanningFailure, type Planner, type PlannerAnswer } from "./planner.ts";

/** Who has the conversation with the model. In the page, the proxy over HTTP. */
export interface Conversation {
  start(text: string, signal: AbortSignal): Promise<Reply>;
  results(run: string, results: readonly ToolResult[], signal: AbortSignal): Promise<Reply>;
}

export function createProxyConversation(
  send: typeof fetch = (input, init) => fetch(input, init),
): Conversation {
  async function post(path: string, body: object, signal: AbortSignal): Promise<Reply> {
    try {
      const response = await send(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal,
      });
      if (response.ok) return reply.parse(await response.json());
      if (response.status === 413) throw new PlanningFailure("input-too-large");
    } catch (error) {
      if (error instanceof PlanningFailure) throw error;
    }
    // No connection, a status of error, or something that is not the protocol of the proxy.
    throw new PlanningFailure("unreachable");
  }
  return {
    start: (text, signal) => post("/api/runs", { text }, signal),
    results: (run, results, signal) => post(`/api/runs/${run}/results`, { results }, signal),
  };
}

interface Called {
  readonly result: ToolResult;
  readonly plan?: PlannerAnswer;
}

/** Runs one call. A failure is a result too: the model reads it and can go on. */
async function callTool(client: Client, call: ToolCall): Promise<Called> {
  const { id, name } = call;
  try {
    const { content, isError, structuredContent } = await client.callTool({
      name,
      arguments: call.arguments,
    });
    const result: ToolResult = {
      id,
      content: content.map((part) => (part.type === "text" ? part.text : "")).join("\n"),
      isError: isError === true,
    };
    return name === "plan_invalidation" && !result.isError
      ? { result, plan: { kind: "plan", plan: parsePlan(structuredContent) } }
      : { result };
  } catch (error) {
    return { result: { id, content: String(error), isError: true } };
  }
}

/** A real model as the planner. Its tools run here, through the MCP client. */
export function createLivePlanner(conversation: Conversation): Planner {
  return {
    async plan({ text }, client, context) {
      const signal = context?.signal ?? new AbortController().signal;
      let usage: Usage = NO_USAGE;
      /** Until it answers, a request may have cost as much as a whole call. */
      const ask = async (request: () => Promise<Reply>): Promise<Reply> => {
        const canCall = usage.calls < MAX_CALLS;
        if (canCall) context?.report(withUnknownCall(usage));
        try {
          const answer = await request();
          // Turned off, the proxy does not look at the run: it made no call, and the earlier ones count.
          const isOff = answer.step.kind === "failed" && answer.step.reason === "off";
          if (!isOff) usage = answer.usage;
          context?.report(usage);
          return answer;
        } catch (error) {
          // Without an answer of the proxy, nobody knows whether it called the model.
          if (canCall) context?.report(withUnknownCall(usage), true);
          throw error;
        }
      };

      let { run, step } = await ask(() => conversation.start(text, signal));
      while (step.kind === "tools") {
        const results: ToolResult[] = [];
        for (const call of step.calls) {
          const { result, plan } = await callTool(client, call);
          if (plan) return plan;
          results.push(result);
        }
        signal.throwIfAborted();
        ({ run, step } = await ask(() => conversation.results(run, results, signal)));
      }
      if (step.kind === "failed") throw new PlanningFailure(step.reason);
      return step;
    },
  };
}
