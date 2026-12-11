import type { Collection, MediaDetail, SeriesDetail, VideogameDetail } from '@metrack/domain';
import type { EntityOf } from './EntityOf';

export type Detail<C extends Collection> = C extends 'series'
  ? SeriesDetail
  : C extends 'games'
    ? VideogameDetail
    : MediaDetail<EntityOf[C]>;
