/** Places an ISO `YYYY-MM-DD` date in a year bucket (`YYYY`); null when there is no date. */
export type YearOf = (date: string | null | undefined) => string | null;
