import { TestBed } from '@angular/core/testing';
import { MediaImage, Picture } from './picture';

const source = (type: string, width: number) => ({
  type,
  width,
  height: width,
  url: `/media/x/${width}.${type.split('/')[1]}`,
});

async function render(image: MediaImage): Promise<HTMLElement> {
  const fixture = TestBed.createComponent(Picture);
  fixture.componentRef.setInput('image', image);
  fixture.componentRef.setInput('alt', 'Frasco');
  await fixture.whenStable();
  return fixture.nativeElement;
}

describe('Picture', () => {
  it('ofrece primero AVIF y deja WebP como reserva', async () => {
    const element = await render({
      width: 640,
      height: 640,
      sources: [
        source('image/webp', 320),
        source('image/webp', 640),
        source('image/avif', 320),
        source('image/avif', 640),
      ],
    });
    const types = [...element.querySelectorAll('source')].map((s) => s.type);
    expect(types).toEqual(['image/avif', 'image/webp']);
    expect(element.querySelector('source')?.srcset).toBe(
      '/media/x/320.avif 320w, /media/x/640.avif 640w',
    );
    const img = element.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('/media/x/640.webp');
    expect([img.alt, img.width, img.height]).toEqual(['Frasco', 640, 640]);
  });

  it('en un logo prefiere WebP y usa PNG como reserva', async () => {
    const element = await render({
      width: 320,
      height: 320,
      sources: [source('image/png', 320), source('image/webp', 320)],
    });
    expect(element.querySelector('source')?.type).toBe('image/webp');
    expect(element.querySelector('img')?.getAttribute('src')).toBe('/media/x/320.png');
  });
});
