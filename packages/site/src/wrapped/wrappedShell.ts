import { escapeHtml } from '@metrack/export';

export interface WrappedShellOptions {
  kind: string;
  kicker: string;
  /** `crown` and `gold` tint the kicker. */
  tone?: 'crown' | 'gold';
  /** The picture behind the card, already drawn. */
  art?: string;
  body: string;
}

/** One card of the page: its kicker, an optional picture behind it and its content. */
export function wrappedShell(options: WrappedShellOptions): string {
  const tone =
    options.tone === undefined
      ? ''
      : options.tone === 'crown'
        ? ' crown rating-7'
        : ` ${options.tone}`;
  return `<section class="wc wc-${options.kind}${options.art === undefined || options.art === '' ? '' : ' wc-has-art'}">${options.art ?? ''}<p class="wc-kicker${tone}">${escapeHtml(options.kicker)}</p><div class="wc-content">${options.body}</div></section>`;
}
