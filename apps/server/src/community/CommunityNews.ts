import type { ActivityNews } from './ActivityNews.js';
import type { FeedbackNews } from './FeedbackNews.js';

/** The data of one community notification, summarized by the server and still to be put into words. */
export type CommunityNews = ActivityNews | FeedbackNews;
