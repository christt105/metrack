/** What one request may still spend of the subrequests the Workers free plan allows an invocation. */
export class SubrequestBudget {
  private spent = 0;

  constructor(private readonly limit: number) {}

  /** Whether a step that costs this much still fits. */
  fits(cost: number): boolean {
    return this.spent + cost <= this.limit;
  }

  spend(cost: number): void {
    this.spent += cost;
  }
}
