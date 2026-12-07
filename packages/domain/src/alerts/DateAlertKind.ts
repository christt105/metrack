export const DATE_ALERT_KINDS = ['date_announced', 'date_changed', 'date_es'] as const;

/** What a date alert says: the official date was announced, it moved, or Spain got its own date. */
export type DateAlertKind = (typeof DATE_ALERT_KINDS)[number];
