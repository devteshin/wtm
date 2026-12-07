// src/utils/dateFormat.ts
// Разбор iso-даты без сдвига таймзоны: new Date('2026-12-12') даёт UTC-полночь
export const parseIsoDate = (iso: string): Date => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
};

// «через N дн.» / «N дн. назад» — подпись под плановой датой
export const relDateLabel = (iso: string | null): string => {
  if (!iso) return '';
  const now = startOfToday();
  const diff = Math.round((parseIsoDate(iso).getTime() - now.getTime()) / 86400000);
  return diff >= 0 ? `через ${diff} дн.` : `${-diff} дн. назад`;
};

// DD.MM.YYYY для read-only значений
export const formatDateShort = (iso: string | null): string =>
  iso ? iso.split('-').reverse().join('.') : '—';

export const startOfToday = (): Date => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return now;
};