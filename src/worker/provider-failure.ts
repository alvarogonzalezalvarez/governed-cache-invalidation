/** Why a provider gave no answer of the model. The log of the proxy never says more than this. */
export type FailureCategory =
  | "authentication"
  | "billing"
  | "rate limit"
  | "overload"
  | "rejected request"
  | "server error"
  | "network"
  | "unreadable answer"
  /** A failure of the proxy itself. */
  | "proxy";

/** It carries no message of the provider, which could repeat what was sent. */
export class ProviderFailure extends Error {
  readonly category: FailureCategory;

  constructor(category: FailureCategory) {
    super(category);
    this.category = category;
  }
}

/** Writes the category of an error, and nothing else of it. */
export function logFailure(error: unknown): void {
  const category = error instanceof ProviderFailure ? error.category : "proxy";
  console.error(`The live model could not be reached: ${category}`);
}
