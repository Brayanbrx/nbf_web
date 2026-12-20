import { landingSections, LandingSection } from './brand-sections';
const base = { name: 'Nova', tagline: 'Conoce la marca', description: 'Texto', sections: [] };
describe('Secciones de marca', () => {
  it('completa la página sin modificar las secciones configuradas', () => {
    const automatic = landingSections(base);
    expect(automatic.map((s) => s.type)).toEqual(['HERO', 'STORY', 'FEATURED', 'BUNDLES']);
    expect(automatic[0].body).toBe(base.tagline);
    expect(base.sections).toHaveLength(0);
  });
  it('conserva el orden de los combos y no repone secciones ocultas', () => {
    const [hero, story, featured, bundles] = landingSections(base);
    expect(
      landingSections({ ...base, sections: [bundles, featured], hiddenTypes: ['HERO', 'STORY'] }),
    ).toEqual([bundles, featured]);
    expect(
      landingSections({ ...base, sections: [hero, story], hiddenTypes: ['FEATURED', 'BUNDLES'] }),
    ).toEqual([hero, story]);
    const steps: LandingSection = { ...story, type: 'STEPS' };
    expect(landingSections({ ...base, sections: [steps, story], hiddenTypes: ['STORY'] })).toEqual([
      hero,
      steps,
      story,
      featured,
      bundles,
    ]);
  });
});
