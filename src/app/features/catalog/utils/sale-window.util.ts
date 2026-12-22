export type SaleState = 'active' | 'scheduled' | 'ended';

/** A sale price applies from its start to its end, both included; an empty date leaves that side open. Same rule as the server. */
export function saleState(startsOn: string | null | undefined, endsOn: string | null | undefined, now = new Date()): SaleState {
  if (startsOn && new Date(startsOn) > now) {
    return 'scheduled';
  }
  return endsOn && new Date(endsOn) < now ? 'ended' : 'active';
}

/** "2027-01-01 → 2027-01-31" (UTC): whole days as days, anything else with its time. Empty when the sale has no dates. */
export function saleWindowText(startsOn: string | null | undefined, endsOn: string | null | undefined): string {
  if (!startsOn && !endsOn) {
    return '';
  }
  // Isolated left-to-right: inside Arabic text the browser would otherwise swap the parts of each date.
  return `\u2066${moment(startsOn, '00:00:00')} → ${moment(endsOn, '23:59:59')}\u2069`;
}

function moment(value: string | null | undefined, wholeDay: string): string {
  if (!value) {
    return '…';
  }
  const iso = new Date(value).toISOString();
  return iso.slice(11, 19) === wholeDay ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}
