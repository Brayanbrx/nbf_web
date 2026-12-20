import { formatBs } from 'shared';
import { OrderDetail, OrderStatus } from './order-api';

/** Los enlaces muy largos fallan en algunos teléfonos. El vendedor ve el resto con la referencia. */
const MAX_MESSAGE_LINES = 15;
const MAX_MESSAGE_LENGTH = 1500;

/** Texto del pedido ya registrado. Nunca lleva el enlace privado. */
export function orderMessage(siteName: string, order: OrderDetail): string {
  const complete = orderText(siteName, order, true);
  return complete.length <= MAX_MESSAGE_LENGTH ? complete : orderText(siteName, order, false);
}

/** @param withParts detalla lo que lleva cada combo */
function orderText(siteName: string, order: OrderDetail, withParts: boolean): string {
  const lines = order.items.map((item) => {
    const { quantity, name, brandName, unitPrice, lineTotal, components } = item;
    const total = formatBs(lineTotal);
    const amount = quantity > 1 ? `${formatBs(unitPrice)} c/u = ${total}` : total;
    const brand = brandName ? ` (${brandName})` : '';
    const parts = components.map((part) => `${part.quantity} × ${part.name}`).join(', ');
    const detail =
      withParts && parts ? `\n   ${quantity > 1 ? 'Cada uno lleva' : 'Lleva'} ${parts}` : '';
    return `• ${quantity} × ${name}${brand}: ${amount}${detail}`;
  });
  return [
    `Hola, quiero hacer este pedido en ${siteName}:`,
    `Ref: ${order.reference}`,
    ...shorten(lines),
    `Subtotal estimado: ${formatBs(order.subtotal)}`,
    `Ciudad: ${order.city}`,
    ...(order.contactName ? [`Nombre: ${order.contactName}`] : []),
    '¿Me confirman disponibilidad y costo de envío?',
  ].join('\n');
}

/** Va con la imagen del comprobante, que la persona adjunta en el chat. */
export const receiptMessage = (reference: string, total: string) =>
  `Hola, pagué el pedido ${reference} por ${formatBs(total)}. Les envío el comprobante.`;

/** El vendedor responde dónde y cuándo recibe el dinero. */
export const cashMessage = (reference: string, total: string) =>
  `Hola, quiero pagar en efectivo el pedido ${reference}: ${formatBs(total)}. ¿Dónde y cuándo puedo hacerlo?`;

export const questionMessage = (reference: string) =>
  `Hola, tengo una consulta sobre mi pedido ${reference}.`;

/** Sin pedido registrado: es una consulta, y por eso no lleva ninguna referencia. */
export function inquiryMessage(
  siteName: string,
  items: { quantity: number; label: string }[],
): string {
  return [
    `Hola, quiero consultar por estos productos de ${siteName}:`,
    ...shorten(items.map(({ quantity, label }) => `• ${quantity} × ${label}`)),
    'No pude enviar el pedido desde la página. ¿Me ayudan?',
  ].join('\n');
}

function shorten(lines: string[]): string[] {
  const hidden = lines.length - MAX_MESSAGE_LINES;
  return hidden > 1 ? [...lines.slice(0, MAX_MESSAGE_LINES), `• y ${hidden} productos más`] : lines;
}

export const ORDER_STATUS: Record<OrderStatus, { label: string; text: string }> = {
  PENDING_CONFIRMATION: {
    label: 'Por confirmar',
    text: 'Todavía falta que confirmemos existencias, envío y total.',
  },
  PENDING_ACCEPTANCE: {
    label: 'Espera tu respuesta',
    text: 'Ya tenemos el total con el envío. Falta que lo aceptes.',
  },
  CONFIRMED: { label: 'Confirmado', text: 'Aceptaste el total. Falta el pago.' },
  PAID: { label: 'Pagado', text: 'Recibimos tu pago. Estamos preparando la entrega.' },
  SHIPPED: { label: 'Enviado', text: 'Tu pedido está en camino.' },
  DELIVERED: { label: 'Entregado', text: 'Tu pedido ya fue entregado.' },
  CANCELLED: { label: 'Cancelado', text: 'Este pedido se canceló.' },
  EXPIRED: {
    label: 'Vencido',
    text: 'Pasó el plazo de este pedido. Si todavía lo quieres, haz uno nuevo.',
  },
  REFUNDED: { label: 'Devuelto', text: 'Devolvimos el pago de este pedido.' },
};

/** Lo que ocurrió en cada paso, para el historial. */
export const ORDER_EVENT: Record<OrderStatus, string> = {
  PENDING_CONFIRMATION: 'Enviaste el pedido',
  PENDING_ACCEPTANCE: 'Te respondimos con el total',
  CONFIRMED: 'Aceptaste el total',
  PAID: 'Confirmamos tu pago',
  SHIPPED: 'Lo enviamos',
  DELIVERED: 'Se entregó',
  CANCELLED: 'Se canceló',
  EXPIRED: 'Venció',
  REFUNDED: 'Devolvimos el pago',
};

const DATE = new Intl.DateTimeFormat('es-BO', {
  dateStyle: 'long',
  timeStyle: 'short',
  hourCycle: 'h23',
  timeZone: 'America/La_Paz',
});
export const formatDate = (iso: string) => DATE.format(new Date(iso));

export const countOf = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;
