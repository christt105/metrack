/** What a push service said: it took the message, the subscription no longer exists, or it refused or failed. */
export type PushOutcome = 'accepted' | 'gone' | 'failed';
