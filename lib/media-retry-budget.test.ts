import { describe, expect, it } from "vitest";
import { createMediaRetryBudget } from "./media-retry-budget.ts";

describe("createMediaRetryBudget", () => {
  it("allows two retries, then gives up", () => {
    const budget = createMediaRetryBudget();
    expect(budget.tryToSpend(0)).toBe(true);
    expect(budget.tryToSpend(1000)).toBe(true);
    expect(budget.tryToSpend(2000)).toBe(false);
  });

  it("allows a retry again once the earlier ones are a minute old", () => {
    const budget = createMediaRetryBudget();
    budget.tryToSpend(0);
    budget.tryToSpend(1000);
    expect(budget.tryToSpend(59_999)).toBe(false);
    expect(budget.tryToSpend(60_000)).toBe(true);
    expect(budget.tryToSpend(60_500)).toBe(false);
  });
});
