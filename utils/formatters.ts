import { format, startOfMonth, endOfMonth, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';

// ── Moneda ──────────────────────────────────────────────────────────────────
export function formatCurrency(amount: number, currency = 'EUR'): string {
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(amount);
}

export function formatCurrencyCompact(amount: number): string {
  if (Math.abs(amount) >= 1000) {
    return new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency: 'EUR',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(amount);
  }
  return formatCurrency(amount);
}

// ── Fechas ──────────────────────────────────────────────────────────────────
export function formatDate(date: string | Date): string {
  return format(new Date(date), 'd MMM yyyy', { locale: es });
}

export function formatDateShort(date: string | Date): string {
  return format(new Date(date), 'd MMM', { locale: es });
}

export function formatMonth(month: number, year: number): string {
  return format(new Date(year, month - 1, 1), 'MMMM yyyy', { locale: es });
}

export function getCurrentMonthRange() {
  const now = new Date();
  return {
    from: startOfMonth(now).toISOString(),
    to: endOfMonth(now).toISOString(),
    month: now.getMonth() + 1,
    year: now.getFullYear(),
  };
}

export function getLastMonths(count: number) {
  const now = new Date();
  return Array.from({ length: count }, (_, i) => {
    const d = subMonths(now, count - 1 - i);
    return {
      month: d.getMonth() + 1,
      year: d.getFullYear(),
      label: format(d, 'MMM', { locale: es }),
    };
  });
}

// ── CSV ─────────────────────────────────────────────────────────────────────
export function transactionsToCSV(transactions: any[]): string {
  const headers = ['Fecha', 'Descripción', 'Categoría', 'Tipo', 'Importe', 'Cuenta', 'Notas', 'Etiquetas'];
  const rows = transactions.map((t) => [
    format(new Date(t.date), 'dd/MM/yyyy'),
    t.description ?? '',
    t.category?.name ?? '',
    t.type === 'expense' ? 'Gasto' : t.type === 'income' ? 'Ingreso' : 'Transferencia',
    t.amount.toFixed(2).replace('.', ','),
    t.account?.name ?? '',
    t.notes ?? '',
    (t.tags ?? []).join('; '),
  ]);

  return [headers, ...rows]
    .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';'))
    .join('\n');
}
