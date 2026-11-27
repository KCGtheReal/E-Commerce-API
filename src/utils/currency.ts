import {
  DEFAULT_EXCHANGE_RATE_KHR,
  type Currency,
} from '../../contracts/firebase-api.js';

const KHR_NUMBER_FORMATTER = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const USD_NUMBER_FORMATTER = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats base KHR integer amount into active currency display string,
 * matching `Website Project/app/Services/CurrencyService.php::formatCents`.
 */
export function formatCents(
  amountKhr: number,
  currency: Currency,
  exchangeRate: number = DEFAULT_EXCHANGE_RATE_KHR,
): string {
  const safeAmount = Number.isFinite(amountKhr) ? Math.trunc(amountKhr) : 0;

  if (currency === 'USD') {
    const safeRate = exchangeRate > 0 ? exchangeRate : DEFAULT_EXCHANGE_RATE_KHR;
    const usd = safeAmount / safeRate;
    return `$${USD_NUMBER_FORMATTER.format(usd)}`;
  }

  return `${KHR_NUMBER_FORMATTER.format(safeAmount)} ៛`;
}

/**
 * Formats an already-converted currency amount (`USD` float or `KHR` integer),
 * matching `CurrencyService::formatAmount`.
 */
export function formatAmount(amount: number, currency: Currency): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;

  if (currency === 'USD') {
    return `$${USD_NUMBER_FORMATTER.format(safeAmount)}`;
  }

  return `${KHR_NUMBER_FORMATTER.format(Math.round(safeAmount))} ៛`;
}

/**
 * Converts base KHR integer into target currency numeric amount (rounded to 2 decimals for USD),
 * matching `CurrencyService::convertCents`.
 */
export function convertCents(
  amountKhr: number,
  currency: Currency,
  exchangeRate: number = DEFAULT_EXCHANGE_RATE_KHR,
): number {
  const safeAmount = Number.isFinite(amountKhr) ? Math.trunc(amountKhr) : 0;

  if (currency === 'USD') {
    const safeRate = exchangeRate > 0 ? exchangeRate : DEFAULT_EXCHANGE_RATE_KHR;
    return Math.round((safeAmount / safeRate) * 100) / 100;
  }

  return safeAmount;
}

export function roundToTwoDecimals(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.round(value * 100) / 100;
}
