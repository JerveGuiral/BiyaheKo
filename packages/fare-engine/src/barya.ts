import type { BaryaItem, Centavos } from './types';

/**
 * Philippine denominations a commuter would realistically hand over, largest first.
 * ₱20 exists as both coin and bill; we suggest the bill. 25-centavo coins cover
 * fares that end in .25/.50/.75. Smaller centavo coins are not used for fares.
 */
export const PH_DENOMINATIONS: ReadonlyArray<{ value: Centavos; kind: 'coin' | 'bill' }> = [
  { value: 100000, kind: 'bill' },
  { value: 50000, kind: 'bill' },
  { value: 20000, kind: 'bill' },
  { value: 10000, kind: 'bill' },
  { value: 5000, kind: 'bill' },
  { value: 2000, kind: 'bill' },
  { value: 1000, kind: 'coin' },
  { value: 500, kind: 'coin' },
  { value: 100, kind: 'coin' },
  { value: 25, kind: 'coin' },
];

/**
 * "Barya prep": the exact change to prepare for a fare, fewest pieces first.
 * The PH set is canonical, so greedy is optimal. Amounts that are not a multiple
 * of ₱0.25 are rounded up (you can't hand over 10 centavos).
 */
export function baryaPrep(
  amount: Centavos,
  denominations: ReadonlyArray<{ value: Centavos; kind: 'coin' | 'bill' }> = PH_DENOMINATIONS,
): BaryaItem[] {
  if (!Number.isFinite(amount) || amount < 0) throw new RangeError(`Invalid amount: ${amount}`);
  let rest = Math.ceil(amount / 25 - 1e-9) * 25;
  const out: BaryaItem[] = [];
  for (const d of denominations) {
    if (rest <= 0) break;
    const count = Math.floor(rest / d.value);
    if (count > 0) {
      out.push({ denomination: d.value, count, kind: d.kind });
      rest -= count * d.value;
    }
  }
  return out;
}

/** "₱13", "₱14.50" */
export function formatPeso(amount: Centavos): string {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(Math.round(amount));
  const whole = Math.floor(abs / 100);
  const cents = abs % 100;
  const wholeStr = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}₱${wholeStr}${cents ? `.${String(cents).padStart(2, '0')}` : ''}`;
}

/** "1×₱10 + 3×₱1" */
export function formatBarya(items: BaryaItem[]): string {
  return items.map((i) => `${i.count}×${formatPeso(i.denomination)}`).join(' + ');
}

export function pesosToCentavos(pesos: number): Centavos {
  return Math.round(pesos * 100);
}
