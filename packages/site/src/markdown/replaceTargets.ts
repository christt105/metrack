const TARGET_END = /[)\s]/g;

/**
 * Replaces every `[label](target)`, or `![label](target)` when that is the opening, in one pass over the text, however
 * many openings are never closed. A label ends at the first `]` and a target has no spaces nor `)`.
 */
export function replaceTargets(
  text: string,
  opening: '[' | '![',
  render: (label: string, target: string) => string,
): string {
  let html = '';
  let copied = 0;
  let from = 0;
  let end = -1;
  for (;;) {
    const start = text.indexOf(opening, from);
    const close = start < 0 ? -1 : text.indexOf(']', start + opening.length);
    if (close < 0) return html + text.slice(copied);
    from = close + 1;
    const label = text.slice(start + opening.length, close);
    if (text[from] !== '(' || (label === '' && opening === '[')) continue;
    const target = from + 1;
    if (end < target) {
      TARGET_END.lastIndex = target;
      end = TARGET_END.exec(text)?.index ?? text.length;
    }
    if (end === target || text[end] !== ')') continue;
    html += text.slice(copied, start) + render(label, text.slice(target, end));
    from = copied = end + 1;
  }
}
