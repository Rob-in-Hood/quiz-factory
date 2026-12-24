/** Текст любого брошенного значения: у ошибки берётся её сообщение, всё остальное приводится к строке. */
export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
