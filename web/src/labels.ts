import type { Condition, Format } from '@kinora/shared';

export const FORMAT_LABELS: Record<Format, string> = { bluray: 'Blu-ray', uhd4k: '4K UHD', dvd: 'DVD' };
export const FORMAT_SHORT: Record<Format, string> = { bluray: 'BD', uhd4k: '4K', dvd: 'DVD' };

export const CONDITION_LABELS: Record<Condition, string> = {
  new: 'Neuf, scellé',
  very_good: 'Très bon',
  good: 'Bon',
  fair: 'Correct',
  poor: 'Abîmé',
};

const ALL_REGIONS: [string, string] = ['Toutes', 'Toutes zones'];
/** Les disques 4K UHD n'ont pas de zone ; ceux du DVD diffèrent de ceux du Blu-ray. */
export const REGIONS: Record<Format, [value: string, label: string][]> = {
  bluray: [['B', 'B (Europe)'], ['A', 'A (Amériques, Asie de l’Est)'], ['C', 'C (Asie centrale)'], ALL_REGIONS],
  uhd4k: [ALL_REGIONS],
  dvd: [
    ['2', '2 (Europe, Japon)'], ['1', '1 (États-Unis, Canada)'], ['3', '3'], ['4', '4'], ['5', '5'], ['6', '6'],
    ALL_REGIONS,
  ],
};

export const COMMON_LANGUAGES = ['fr', 'en'];
export const OTHER_LANGUAGES = [
  'ar', 'cs', 'da', 'de', 'el', 'es', 'fi', 'he', 'hi', 'hu', 'is', 'it', 'ja', 'ko', 'nl', 'no', 'pl', 'pt', 'ro',
  'ru', 'sv', 'th', 'tr', 'uk', 'zh', 'fr-CA',
];
const names = new Intl.DisplayNames('fr', { type: 'language' });
export function languageName(code: string): string {
  const name = names.of(code) ?? code;
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function duration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, '0')}`;
}

/** Classification française : « 12 » → « -12 », « U » ou « TP » → « Tous publics ». */
export const ageLabel = (certification: string) =>
  /^\d+$/.test(certification) ? `-${certification}` : ['U', 'TP'].includes(certification) ? 'Tous publics' : certification;

export const PRIORITY_LABELS: Record<number, string> = { 1: 'Très envie', 2: 'Envie', 3: 'Un jour, peut-être' };

/** Date locale au format AAAA-MM-JJ. */
export const today = () => new Date().toLocaleDateString('sv');
const localDay = (day: string) => new Date(`${day}T00:00`);
export const longDate = (day: string) => localDay(day).toLocaleDateString('fr-FR', { dateStyle: 'long' });
export const shortDate = (day: string) => localDay(day).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
export function daysSince(day: string, now = today()): string {
  const days = Math.round((localDay(now).getTime() - localDay(day).getTime()) / 86_400_000);
  return days <= 0 ? "aujourd'hui" : plural(days, 'jour');
}

export const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('fr-FR')} ${n > 1 ? many : one}`;

export const addedNotice = (copy: { displayTitle: string }) => `« ${copy.displayTitle} » est dans ta collection.`;
