import { Component, computed, input } from '@angular/core';
import { LandingProduct, LandingSection } from '../brand-sections';
import { formatBs } from '../money';
import { youtubeVideo } from '../youtube';
import { Picture } from './picture';
import { YoutubePlayer } from './youtube-player';

/** El mismo bloque se adapta al ancho de la tienda o del visor del panel. */
@Component({
  selector: 'sps-landing-block',
  imports: [Picture, YoutubePlayer],
  templateUrl: './landing-block.html',
  styleUrl: './landing-block.css',
})
export class LandingBlock {
  readonly block = input.required<LandingSection>();
  readonly name = input.required<string>();
  readonly slug = input.required<string>();
  readonly first = input(false);
  readonly preview = input(false);
  readonly mobile = input(false);
  readonly contact = input<string | null>(null);
  readonly product = input<LandingProduct | null>(null);
  protected readonly bs = formatBs;
  protected readonly catalog = computed(() =>
    this.preview()
      ? null
      : this.slug()
        ? '/productos?marca=' + encodeURIComponent(this.slug())
        : '/productos',
  );
  protected readonly photo = computed(() => {
    const { desktopImage, mobileImage } = this.block();
    return this.mobile() ? (mobileImage ?? desktopImage) : (desktopImage ?? mobileImage);
  });
  protected readonly video = computed(() => youtubeVideo(this.block().videoUrl));
  protected readonly heading = computed(() => {
    const s = this.block();
    if (s.title?.trim()) return s.title;
    switch (s.type) {
      case 'HERO':
        return this.name();
      case 'FEATURED':
        return 'Productos de ' + this.name();
      case 'NEWEST':
        return 'Novedades';
      case 'SPOTLIGHT':
        return this.product()?.name;
      case 'BUNDLES':
        return 'Combos de ' + this.name();
      case 'FAQ':
        return 'Preguntas frecuentes';
      default:
        return 'Título de la sección';
    }
  });
}
