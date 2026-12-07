/**
 * Replaces `{key}` placeholders in copy templates (evolvesprouts pattern).
 */
/** The singular sentence when there is one, otherwise the counted sentence. */
export function templateForCount(count: number, plural: string, singular: string): string {
  return count === 1 ? singular : plural;
}

export function formatContentTemplate(
  template: string,
  values: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const value = values[key];
    if (value === undefined) {
      return match;
    }
    return String(value);
  });
}
