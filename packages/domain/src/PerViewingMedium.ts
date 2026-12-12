import type { ViewingMedium } from './ViewingMedium.js';

/** One value for each way of going through a title: watching, playing and reading. */
export type PerViewingMedium<T> = Record<ViewingMedium, T>;
