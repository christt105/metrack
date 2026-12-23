import { escapeHtml } from '@metrack/export';
import { imageSrc, ownImageHash } from '../imageSrc.js';
import type { MarkdownContext } from './MarkdownContext.js';
import { wikilinkName } from './wikilinkName.js';

const SAFE_LINK = /^(https?:\/\/|mailto:)/i;
const YOUTUBE = /https?:\/\/(?:www\.)?youtube\.com\/watch\?v=[\w-]+|https?:\/\/youtu\.be\/[\w-]+/g;
const ADDRESS = /https?:\/\/[^\s<>\uE000]+/gi;
const COMMENT_REL = 'nofollow ugc noopener noreferrer';

/** Where a bare address ends: without the punctuation of the sentence around it. */
function addressIn(match: string): string {
  let end = match.length;
  for (;;) {
    const last = match[end - 1] as string;
    const openings = match.slice(0, end).split('(').length;
    const closings = match.slice(0, end).split(')').length;
    if (!/[.,;:!?'"*_~\]]/.test(last) && !(last === ')' && closings > openings)) break;
    end--;
  }
  return match.slice(0, end);
}

/** Renders the inline syntax of a line: code, images, links, wikilinks, bold, italic and strikethrough. Raw HTML is always escaped. */
export function renderInline(source: string, context: MarkdownContext): string {
  const stash: string[] = [];
  const keep = (html: string): string => `\uE000${stash.push(html) - 1}\uE000`;
  let text = source.replaceAll('\uE000', '');

  text = text.replace(/`([^`]+)`/g, (_whole, code: string) =>
    keep(`<code>${escapeHtml(code)}</code>`),
  );
  const rel = context.comment ? COMMENT_REL : 'noopener noreferrer';
  text = text.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_whole, alt: string, target: string) => {
    if (context.comment) return alt;
    const hash = ownImageHash(target);
    const src =
      hash !== null && context.imagePath
        ? context.imagePath(hash)
        : imageSrc(target, context.handle, 'cover', context.origin);
    return src === null
      ? escapeHtml(alt)
      : keep(`<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy">`);
  });
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_whole, label: string, target: string) =>
    SAFE_LINK.test(target)
      ? `${keep(`<a href="${escapeHtml(target)}" rel="${rel}">`)}${
          context.comment ? label.replace(ADDRESS, (url) => keep(escapeHtml(url))) : label
        }${keep('</a>')}`
      : label,
  );
  text = text.replace(/\[\[(.*?)\]\]/g, (_whole, inner: string) => {
    const pipe = inner.indexOf('|');
    const alias = pipe < 0 ? inner : inner.slice(pipe + 1);
    if (context.comment) return alias;
    const href = context.linkFor(wikilinkName(inner));
    return href === null
      ? escapeHtml(alias)
      : keep(`<a href="${escapeHtml(context.origin + href)}">${escapeHtml(alias)}</a>`);
  });
  text = text.replace(context.comment ? ADDRESS : YOUTUBE, (match) => {
    const url = context.comment ? addressIn(match) : match;
    if (url.endsWith('//')) return match;
    const link = keep(`<a href="${escapeHtml(url)}" rel="${rel}">${escapeHtml(url)}</a>`);
    return link + match.slice(url.length);
  });

  let html = escapeHtml(text)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\*)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_([^_\s][^_]*)_(?![_\w])/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');
  html = html.replace(/\uE000(\d+)\uE000/g, (_whole, index: string) => stash[Number(index)] ?? '');
  return html;
}
