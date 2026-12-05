import type { PricingTier } from '../types';

interface TierDefinition {
  key: keyof PricingTier;
  days: number;
  label: string;
  optional?: boolean;
}

const TIER_DEFINITIONS: TierDefinition[] = [
  { key: 'day1_10to20', days: 1, label: '1 день (10:00-20:00)', optional: true },
  { key: 'day1', days: 1, label: '1 сутки' },
  { key: 'days2', days: 2, label: '2 суток' },
  { key: 'days3', days: 3, label: '3 суток' },
  { key: 'days4', days: 4, label: '4+ суток', optional: true },
  { key: 'days7', days: 7, label: '7 суток' },
  { key: 'days14', days: 14, label: '14 суток' },
  { key: 'days30', days: 30, label: '30 суток' },
];

const DURATION_TIER_DEFINITIONS = TIER_DEFINITIONS.filter(
  (tier) => tier.key !== 'day1_10to20',
);

const isPackagePrice = (pricing: PricingTier, value: number, periodDays: number) =>
  periodDays > 1 && pricing.day1 > 0 && value > pricing.day1;

const getEffectivePricingTier = (pricing: PricingTier | undefined, rentalDays: number, fallback: number) => {
  if (!pricing) return { value: fallback, days: 1, effectiveDailyPrice: fallback };

  const tier = DURATION_TIER_DEFINITIONS
    .filter((candidate) => candidate.days <= rentalDays)
    .map((candidate) => ({ ...candidate, value: Number(pricing[candidate.key]) || 0 }))
    .filter((candidate) => candidate.value > 0)
    .at(-1);

  if (!tier) return { value: fallback, days: 1, effectiveDailyPrice: fallback };

  return {
    value: tier.value,
    days: tier.days,
    effectiveDailyPrice: isPackagePrice(pricing, tier.value, tier.days)
      ? tier.value / tier.days
      : tier.value,
  };
};

export const getPricingRows = (pricing?: PricingTier) => {
  if (!pricing) return [];

  const rows = TIER_DEFINITIONS
    .map((tier) => {
      const value = Number(pricing[tier.key]) || 0;
      const isPackage = isPackagePrice(pricing, value, tier.days);
      const effectiveDailyPrice = isPackage ? value / tier.days : value;
      return {
        ...tier,
        value,
        isPackage,
        effectiveDailyPrice,
        suffix: isPackage ? ' за весь срок' : tier.days > 1 ? '/сут' : '',
      };
    })
    .filter((tier) => tier.value > 0)
    .filter((tier, index, tiers) => {
      if (tier.key === 'day1_10to20') return true;
      const previousComparableItems = tiers
        .slice(0, index)
        .filter((item) => item.key !== 'day1_10to20');
      const previousComparable = previousComparableItems[previousComparableItems.length - 1];
      return !previousComparable || previousComparable.effectiveDailyPrice !== tier.effectiveDailyPrice;
    });

  const weekendDay10to20 = Number(pricing.weekendDay10to20) || 0;
  if (weekendDay10to20 > 0) {
    rows.unshift({
      key: 'weekendDay10to20',
      days: 1,
      label: '1 день (пт–вс, 10:00–20:00)',
      optional: true,
      value: weekendDay10to20,
      isPackage: false,
      effectiveDailyPrice: weekendDay10to20,
      suffix: '',
    });
  }

  const weekendDay = Number(pricing.weekendDay) || 0;
  if (weekendDay > 0) {
    rows.splice(weekendDay10to20 > 0 ? 1 : 0, 0, {
      key: 'weekendDay',
      days: 1,
      label: '1 сутки (пт–вс)',
      optional: true,
      value: weekendDay,
      isPackage: false,
      effectiveDailyPrice: weekendDay,
      suffix: '/сут',
    });
  }

  return rows;
};

export const getEffectiveDailyPrice = (pricing: PricingTier | undefined, rentalDays: number, fallback: number) => {
  return getEffectivePricingTier(pricing, rentalDays, fallback).effectiveDailyPrice;
};

const isWeekendRentalDay = (date: Date) => [0, 5, 6].includes(date.getDay());

const getRentalPeriodStart = (startDate: string, startTime = '10:00', offsetDays: number) => {
  const [year, month, day] = startDate.split('-').map(Number);
  const [hours, minutes] = startTime.split(':').map(Number);
  return new Date(year, month - 1, day + offsetDays, hours || 0, minutes || 0);
};

const parseTimeInMinutes = (time = '10:00') => {
  const [hours, minutes] = time.split(':').map(Number);
  return (hours || 0) * 60 + (minutes || 0);
};

const isSameDayTenToTwentyRental = (options?: {
  startDate?: string;
  endDate?: string;
  startTime?: string;
  endTime?: string;
}) => {
  if (!options?.startDate || !options.endDate || options.startDate !== options.endDate) return false;

  const startMinutes = parseTimeInMinutes(options.startTime);
  const endMinutes = parseTimeInMinutes(options.endTime);
  const dayStart = parseTimeInMinutes('10:00');
  const dayEnd = parseTimeInMinutes('20:00');

  return startMinutes >= dayStart && endMinutes <= dayEnd && endMinutes > startMinutes;
};

export const calculateRentalTotal = (
  pricing: PricingTier | undefined,
  rentalDays: number,
  fallback: number,
  options?: { startDate?: string; endDate?: string; startTime?: string; endTime?: string },
) => {
  const weekendDay10to20 = Number(pricing?.weekendDay10to20) || 0;
  if (
    rentalDays === 1 &&
    weekendDay10to20 > 0 &&
    options?.startDate &&
    isSameDayTenToTwentyRental(options) &&
    isWeekendRentalDay(getRentalPeriodStart(options.startDate, options.startTime, 0))
  ) {
    return Math.round(weekendDay10to20);
  }

  const dayRentalPrice = Number(pricing?.day1_10to20) || 0;
  if (rentalDays === 1 && dayRentalPrice > 0 && isSameDayTenToTwentyRental(options)) {
    return Math.round(dayRentalPrice);
  }

  const effectiveDailyPrice = getEffectiveDailyPrice(pricing, rentalDays, fallback);
  const weekendDay = Number(pricing?.weekendDay) || 0;

  if (!weekendDay || !options?.startDate) {
    return Math.round(effectiveDailyPrice * rentalDays);
  }

  return Math.round(Array.from({ length: rentalDays }).reduce<number>((sum, _, index) => {
    const periodStart = getRentalPeriodStart(options.startDate || '', options.startTime, index);
    return sum + (isWeekendRentalDay(periodStart) ? weekendDay : effectiveDailyPrice);
  }, 0));
};

export const getRentalPriceSummary = (
  pricing: PricingTier | undefined,
  rentalDays: number,
  fallback: number,
  options?: { startDate?: string; endDate?: string; startTime?: string; endTime?: string },
) => {
  const totalPrice = calculateRentalTotal(pricing, rentalDays, fallback, options);
  return {
    totalPrice,
    displayedDailyPrice: rentalDays > 0 ? Math.round(totalPrice / rentalDays) : 0,
    dailyPriceLabel: rentalDays > 1 ? 'Средняя цена за сутки' : 'Цена за сутки',
  };
};

export const getMinimumDailyPrice = (pricing: PricingTier | undefined, fallback: number) => {
  if (!pricing) return fallback;
  const prices = getPricingRows(pricing).map((tier) =>
    tier.isPackage ? tier.value / tier.days : tier.value
  );
  return prices.length > 0 ? Math.round(Math.min(...prices)) : fallback;
};

// Цена за 1 сутки — основная публичная цена: её показывают title, сниппет, разметка и карточки.
// Минимальный тариф длинной аренды нельзя выдавать за цену суток.
export const getOneDayPrice = (pricing: PricingTier | undefined, fallback: number) =>
  Number(pricing?.day1) || fallback;

// Цена за сутки для длинной аренды. Пустой длинный тариф наследует ближайший
// предыдущий заполненный: например, days7 действует и на 14/30 суток, пока не задан новый.
export const getLongTermDailyPrice = (pricing: PricingTier | undefined, fallback: number) => {
  const oneDay = getOneDayPrice(pricing, fallback);
  const longTerm = getEffectivePricingTier(pricing, 30, fallback);
  const dailyPrice = Math.round(longTerm.effectiveDailyPrice);
  return dailyPrice > 0 && dailyPrice < oneDay ? { dailyPrice, days: longTerm.days } : null;
};

export const getPeriodPrice = (pricing: PricingTier | undefined, periodDays: number, fallback: number) =>
  calculateRentalTotal(pricing, periodDays, fallback);

const parseDateTimeInput = (date: string, time = '10:00') => {
  const [year, month, day] = date.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  return new Date(year, month - 1, day, hours || 0, minutes || 0);
};

export const calculateBillableRentalDays = (
  startDate: string,
  endDate: string,
  startTime = '10:00',
  endTime = '10:00',
) => {
  if (!startDate || !endDate) return 0;

  const start = parseDateTimeInput(startDate, startTime);
  const end = parseDateTimeInput(endDate, endTime);
  if (end <= start) return 0;

  const diffHours = (end.getTime() - start.getTime()) / (1000 * 60 * 60);
  return Math.max(1, Math.ceil(diffHours / 24));
};
