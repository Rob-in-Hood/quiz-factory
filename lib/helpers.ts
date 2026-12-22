/** The text of any thrown value: an error keeps its message, everything else is stringified. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
