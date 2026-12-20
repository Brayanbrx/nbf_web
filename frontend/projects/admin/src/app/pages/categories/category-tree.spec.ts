import { Category } from '../../core/catalog-api';
import { parentOptions, toRows } from './category-tree';

const category = (id: string, parentId: string | null, active = true): Category => ({
  id,
  name: id.toUpperCase(),
  slug: id,
  parentId,
  active,
  version: 0,
});

const LIST = [
  category('a', null),
  category('b', null),
  category('a1', 'a'),
  category('a2', 'a', false),
  category('a1x', 'a1'),
];

describe('árbol de categorías', () => {
  it('muestra cada categoría seguida de sus subcategorías', () => {
    expect(toRows(LIST).map((row) => [row.category.id, row.depth, row.index])).toEqual([
      ['a', 0, 0],
      ['a1', 1, 0],
      ['a1x', 2, 0],
      ['a2', 1, 1],
      ['b', 0, 1],
    ]);
  });

  it('solo ofrece como superiores las activas que admiten otro nivel', () => {
    expect(parentOptions(LIST, null).map((option) => option.label)).toEqual(['A', 'A › A1', 'B']);
  });

  it('no ofrece la propia categoría ni lo que lleva dentro', () => {
    expect(parentOptions(LIST, LIST[0]).map((option) => option.value)).toEqual(['b']);
  });
});
