import type { ListyWork } from './ListyWork.js';

export interface ListyBook extends ListyWork {
  author: string | null;
}
