const DESTRUCTIVE: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: 'DROP', pattern: /\bdrop\s+(table|column|index|view|trigger)\b/ },
  { label: 'ALTER TABLE ... RENAME', pattern: /\balter\s+table\b[^;]*?\brename\b/ },
  { label: 'DELETE FROM', pattern: /\bdelete\s+from\b/ },
  { label: 'TRUNCATE', pattern: /\btruncate\b/ },
];

/** Lower-cases and flattens whitespace after removing block comments, line comments and SQL `--` comments. */
export function normalizeStatements(source: string): string {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|\s)(--|\/\/)[^\n]*/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/** The labels of the destructive statements found in a migration's source. */
export function destructiveStatements(source: string): string[] {
  const text = normalizeStatements(source);
  return DESTRUCTIVE.filter(({ pattern }) => pattern.test(text)).map(({ label }) => label);
}
