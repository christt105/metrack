import type { ActivityGroup } from '@metrack/domain';
import type { Messages } from '../../i18n/messages/Messages';

export function activityText(
  group: ActivityGroup,
  messages: Messages['community'],
  locale: string,
): string {
  const actions = group.actions.map((action, index) => {
    const title = index === 0 ? group.title : '';
    if (action.kind === 'finished')
      return messages.finished(group.collection, title, action.season);
    if (action.kind === 'reviewed')
      return messages.reviewed(group.collection, title, action.season);
    const season = action.season ?? 0;
    const episode = (number: number) => `${season}x${String(number).padStart(2, '0')}`;
    if (action.range === null)
      return messages.watched(messages.episodes(action.episodeCount, season), title);
    const [first, last] = action.range;
    return messages.watched(
      first === last ? episode(first) : messages.range(episode(first), episode(last)),
      title,
    );
  });
  return `${group.person.name} ${new Intl.ListFormat(locale).format(actions)}`;
}
