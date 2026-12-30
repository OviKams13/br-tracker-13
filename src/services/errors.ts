/** A rule of the app refuses the request. The message is shown to the user. */
export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuleError";
  }
}
