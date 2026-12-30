import { answerApi, BudgetObject, RunObject, type Env } from "./objects.ts";
import type { Provider } from "./provider.ts";
import { createAnthropic } from "./providers/anthropic.ts";

export { BudgetObject as Budget };

export class Run extends RunObject {
  protected override provider(): Provider {
    return createAnthropic(this.env.ANTHROPIC_API_KEY);
  }
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => answerApi(request, env),
};
