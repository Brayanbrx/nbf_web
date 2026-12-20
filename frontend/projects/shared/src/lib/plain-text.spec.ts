import { parsePlainText } from './plain-text';

describe('parsePlainText', () => {
  it('separa apartados, párrafos y listas', () => {
    expect(parsePlainText('Uno\ndos\n\n## Título\r\n- a\n• b\n\n- c\nfin')).toEqual([
      { type: 'paragraph', text: 'Uno\ndos' },
      { type: 'heading', text: 'Título' },
      { type: 'list', items: ['a', 'b'] },
      { type: 'list', items: ['c'] },
      { type: 'paragraph', text: 'fin' },
    ]);
  });

  it('no interpreta HTML', () => {
    expect(parsePlainText('<b>hola</b>')).toEqual([{ type: 'paragraph', text: '<b>hola</b>' }]);
  });
});
