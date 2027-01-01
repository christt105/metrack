import type { ImportReport } from './ImportReport';
import type { ImportWorkClaim } from './ImportWorkClaim';

/** Lower goes first: a sure match, then one with something to write. */
const rank = ({ doubtful, row }: ImportWorkClaim): number =>
  Number(doubtful) * 2 + Number(row === null);

/**
 * Puts every claim in the report. Of the titles matched to one game or book only one keeps it: a sure one over a
 * doubtful one, then one with something to write over one without, then the first. The others are listed as left out.
 */
export function settleImportWorks(report: ImportReport, claims: readonly ImportWorkClaim[]): void {
  const holders = new Map<string, ImportWorkClaim>();
  for (const claim of claims) {
    const holder = holders.get(claim.key);
    if (!holder || rank(claim) < rank(holder)) holders.set(claim.key, claim);
  }
  for (const claim of claims) {
    const { title, doubtful, row } = claim;
    if (holders.get(claim.key) !== claim) report.unmatched.push({ title, reason: 'same_entry' });
    else if (row) report.rows.push(row);
    else if (doubtful) report.unmatched.push({ title, reason: 'unsure_tracked' });
    else report.upToDate += 1;
  }
}
