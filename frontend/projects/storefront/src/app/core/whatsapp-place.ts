/** Parte de la tienda desde la que se abre WhatsApp. Nunca la dirección: puede ser privada. */
export type WhatsappPlace = 'ORDER' | 'CART' | 'CONTACT' | 'HELP' | 'OTHER';

const PLACES: Record<string, WhatsappPlace> = {
  '/carrito': 'CART',
  '/contacto': 'CONTACT',
  '/como-comprar': 'HELP',
};

export function whatsappPlace(url: string): WhatsappPlace {
  const path = url.split(/[?#]/)[0];
  return /^\/(pedido|checkout|mi-cuenta\/pedidos)(\/|$)/.test(path)
    ? 'ORDER'
    : (PLACES[path] ?? 'OTHER');
}
