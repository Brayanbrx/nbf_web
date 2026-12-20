/**
 * «1234.50» → «Bs 1.234,50». Los importes llegan de la API como texto decimal y se muestran sin pasar
 * por coma flotante.
 */
export function formatBs(amount: string): string {
  return `Bs ${formatAmount(amount)}`;
}

export function formatAmount(amount: string): string {
  const [whole, decimals = ''] = amount.split('.');
  return `${whole.replace(/\B(?=(\d{3})+$)/g, '.')},${decimals.padEnd(2, '0')}`;
}
