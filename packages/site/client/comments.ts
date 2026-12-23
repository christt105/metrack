import type { PublicComment, PublicComments } from '@metrack/domain';

export async function comments(): Promise<void> {
  const section = document.querySelector<HTMLElement>('.comments[data-src]');
  if (!section) return;
  let data: PublicComments;
  try {
    const response = await fetch(section.dataset.src!, { credentials: 'omit' });
    if (response.status === 404) section.hidden = true;
    if (!response.ok) return;
    data = await response.json();
  } catch {
    return;
  }

  const reactions = section.querySelector<HTMLElement>('.reactions')!;
  reactions.querySelectorAll<HTMLElement>('[data-reaction]').forEach((item) => {
    const count = data.reactions[item.dataset.reaction as keyof PublicComments['reactions']] || 0;
    item.querySelector('.reaction-count')!.textContent = String(count);
    item.hidden = count === 0;
    if (count > 0) reactions.hidden = false;
  });

  const list = section.querySelector<HTMLElement>('.comment-list')!;
  list.replaceChildren(...data.comments.map((comment) => commentItem(comment, section.dataset)));
  list.hidden = data.comments.length === 0;
}

function element(tag: string, className: string, text = ''): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

function commentItem(comment: PublicComment, labels: DOMStringMap): HTMLElement {
  const avatar = document.createElement('img');
  avatar.className = 'comment-avatar';
  avatar.alt = '';
  avatar.width = 40;
  avatar.height = 40;
  avatar.loading = 'lazy';
  avatar.src = comment.author.avatar || labels.avatar!;

  const day = document.createElement('time');
  day.dateTime = comment.day;
  day.textContent = new Date(comment.day + 'T00:00:00Z').toLocaleDateString(
    document.documentElement.lang,
    { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' },
  );
  const meta = element('p', 'comment-meta');
  meta.append(element('strong', 'comment-author', comment.author.name), day);
  if (comment.edited) meta.append(element('span', 'comment-edited', labels.edited));

  const body = element('div', 'comment-body');
  body.innerHTML = comment.html;
  body.dir = 'auto';
  const text = element('div', 'comment-text');
  text.append(meta, body);
  const item = element('li', 'comment');
  item.append(avatar, text);
  return item;
}
