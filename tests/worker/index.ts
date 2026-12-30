import { answerApi, BudgetObject, RunObject, type Env } from "../../src/worker/objects.ts";
import { MAX_CALL_COST } from "../../src/protocol/live.ts";
import type { Budget as BudgetStub, Progress, State } from "../../src/worker/live-run.ts";
import type { Provider } from "../../src/worker/provider.ts";
import { scripted } from "./scripted.ts";

/** A budget named by a text such as `[budget one-7]`, so that a test can use up its own. */
export class Budget extends BudgetObject {
  protected override get cap(): number {
    const name = this.ctx.id.name ?? "";
    if (name.startsWith("empty")) return 0;
    return name.startsWith("one") ? MAX_CALL_COST : super.cap;
  }
}

export class Run extends RunObject<{ run: State; budget: string }> {
  protected override provider(): Provider {
    return scripted;
  }

  protected override budget(): BudgetStub {
    const name = this.ctx.storage.kv.get("budget");
    return name ? this.env.BUDGET.getByName(name) : super.budget();
  }

  override start(text: string): Promise<Progress> {
    const name = /\[budget ([\w-]+)\]/.exec(text)?.[1];
    if (name) this.ctx.storage.kv.put("budget", name);
    return super.start(text);
  }
}

export default {
  /** The switch is on, unless the test says otherwise. */
  fetch: (request: Request, env: Env): Promise<Response> =>
    answerApi(request, env, () => Promise.resolve(request.headers.get("x-test-switch") !== "off")),
};
