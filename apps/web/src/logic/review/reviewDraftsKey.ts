import type { InjectionKey } from 'vue';
import type { ReviewDrafts } from './ReviewDrafts';

export const reviewDraftsKey: InjectionKey<ReviewDrafts> = Symbol('reviewDrafts');
