import { whatsappUrl } from '../core/site';
import { ORDER, orderItem } from '../testing';
import { formatDate, inquiryMessage, orderMessage } from './order-messages';

describe('Mensajes de WhatsApp', () => {
  it('el pedido lleva referencia, líneas, subtotal y ciudad', () => {
    expect(orderMessage('Salud Plena', ORDER)).toBe(
      [
        'Hola, quiero hacer este pedido en Salud Plena:',
        'Ref: SP-7K2Q8',
        '• 2 × Producto A (Marca 1): Bs 150,00 c/u = Bs 300,00',
        '• 1 × Niño & Cía #1 (Marca 1): Bs 90,00',
        'Subtotal estimado: Bs 390,00',
        'Ciudad: La Paz',
        '¿Me confirman disponibilidad y costo de envío?',
      ].join('\n'),
    );
  });

  it('el texto llega entero a WhatsApp: tildes, saltos, & y #', () => {
    const text = orderMessage('Salud Plena', { ...ORDER, contactName: 'Ana' });
    const url = new URL(whatsappUrl('59170000000', text));
    expect(url.origin + url.pathname).toBe('https://wa.me/59170000000');
    expect(url.hash).toBe('');
    expect([...url.searchParams]).toEqual([['text', text]]);
    expect(whatsappUrl('59170000000')).toBe('https://wa.me/59170000000');
  });

  const combo = (parts: number, name = 'Magnesio') => ({
    ...orderItem('Combo energía', 2, '220.00', '440.00'),
    brandName: null,
    components: Array.from({ length: parts }, (_, i) => ({
      name: `${name} ${i + 1}`,
      brandName: 'Marca 1',
      quantity: i + 1,
    })),
  });

  it('un combo dice lo que lleva, sin marca', () => {
    expect(orderMessage('Salud Plena', { ...ORDER, items: [combo(2)] })).toContain(
      '• 2 × Combo energía: Bs 220,00 c/u = Bs 440,00\n   Cada uno lleva 1 × Magnesio 1, 2 × Magnesio 2\n',
    );
  });

  it('si el detalle de los combos hace muy largo el mensaje, se omite', () => {
    const items = [combo(20, 'Un nombre de producto muy largo'), combo(20, 'Otro nombre largo')];
    const text = orderMessage('Salud Plena', { ...ORDER, items });
    expect(text).toContain('• 2 × Combo energía: ');
    expect(text).not.toContain('lleva');
  });

  it('un pedido largo se resume para que el enlace abra', () => {
    const items = Array.from({ length: 30 }, (_, i) => orderItem(`P${i}`, 1, '1.00', '1.00'));
    const text = orderMessage('Salud Plena', { ...ORDER, items });
    expect(text).toContain('• 1 × P14 ');
    expect(text).not.toContain('• 1 × P15 ');
    expect(text).toContain('• y 15 productos más');
  });

  it('la consulta sin pedido no lleva ninguna referencia', () => {
    const text = inquiryMessage('Salud Plena', [{ quantity: 2, label: 'Producto A (Marca 1)' }]);
    expect(text).toContain('• 2 × Producto A (Marca 1)');
    expect(text).not.toMatch(/Ref|SP-/);
  });

  it('las fechas se muestran en hora de Bolivia', () => {
    expect(formatDate('2026-12-20T02:30:00Z')).toMatch(/^19 de diciembre de 2026.*22:30$/);
  });
});
