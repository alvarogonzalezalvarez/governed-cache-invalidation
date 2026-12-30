import type { ToolCall } from "../../src/protocol/live.ts";
import { ProviderFailure } from "../../src/worker/provider-failure.ts";
import type { Answer, Provider, Turn } from "../../src/worker/provider.ts";

export const TOKENS = { input: 3000, output: 200 };

/** The text of the request that a conversation started with. */
export const textOf = ([first]: readonly Turn[]): string =>
  first?.kind === "request" ? first.text : "";

const tools = (...calls: readonly Omit<ToolCall, "id">[]): Answer => ({
  kind: "tools",
  tokens: TOKENS,
  calls: calls.map((call, i) => ({ id: `${call.name}-${i}`, ...call })),
  raw: calls,
});
const finish = (kind: "no-purge" | "question", text: string) =>
  tools({ name: "finish_without_plan", arguments: { kind, text } });

const inspect = (tag: string) => tools({ name: "inspect_tag", arguments: { tag } });

/** Resolves only when the request is aborted, like a provider that does not answer. */
const never = (signal: AbortSignal) =>
  new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(new Error("aborted")));
  });

/**
 * A model that does what the text says between brackets. Without them, it inspects the tag of the
 * first product that the text names and plans to purge it, or asks which product it is.
 */
export const scripted: Provider = {
  count: (turns) => Promise.resolve(textOf(turns).includes("[large]") ? 7801 : 3000),

  async call(turns, signal) {
    const text = textOf(turns);
    const step = turns.filter(({ kind }) => kind === "answer").length;
    const order = /\[([a-z ]+)(?: ([\w:]+))?\]/.exec(text);
    const planned = /\[plan ([\w:]+)\]/.exec(text)?.[1];
    if (text.includes("[hold]")) return never(signal);
    if (text.includes("[hold after a call]") && step > 0) return never(signal);
    switch (order?.[1] ?? "") {
      case "decline":
        return { kind: "declined", tokens: TOKENS };
      case "text":
        return { kind: "unusable", tokens: TOKENS };
      case "error":
        throw new ProviderFailure("overload");
      case "loop":
        return inspect("product:101");
      case "nothing":
        return finish("no-purge", "All the caches look <b>right</b> to me.");
      case "question":
        return finish("question", "Which product do you mean?");
      case "unknown tool":
        if (step === 0) return tools({ name: "purge_tag", arguments: { tag: "product:101" } });
        break;
      default:
    }
    const product = /\b1[012]\d\b/.exec(text)?.[0];
    const tag = planned ?? (product && `product:${product}`);
    if (!tag) return finish("question", "Which product do you mean?");
    if (step === 0) {
      return tools(
        { name: "read_inspection", arguments: {} },
        { name: "inspect_tag", arguments: { tag } },
      );
    }
    return tools({
      name: "plan_invalidation",
      arguments: { tags: [tag], layerOrder: ["redis", "varnish", "akamai"] },
    });
  },
};
