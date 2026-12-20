import {
  Component,
  ElementRef,
  afterRenderEffect,
  computed,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { YoutubeVideo } from '../youtube';
import { MediaImage, Picture } from './picture';

/**
 * Video de YouTube que solo carga el reproductor al pulsarlo: la página sigue siendo ligera y YouTube no
 * guarda cookies de quien no lo reproduce. Sin JavaScript, el enlace abre el video en YouTube.
 */
@Component({
  selector: 'sps-youtube-player',
  imports: [Picture],
  template: `
    <div class="frame" [class.vertical]="video().vertical">
      @if (playing()) {
        <iframe
          #player
          [src]="source()"
          [title]="title()"
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowfullscreen
          referrerpolicy="strict-origin-when-cross-origin"
        ></iframe>
      } @else {
        <a [href]="page()" target="_blank" rel="noopener" (click)="play($event)">
          @if (poster(); as image) {
            <sps-picture
              class="cover"
              imageClass="size-full object-cover"
              sizes="(min-width: 48rem) 50rem, 100vw"
              alt=""
              [image]="image"
            />
          } @else {
            <img
              class="cover"
              alt=""
              loading="lazy"
              decoding="async"
              referrerpolicy="no-referrer"
              [src]="cover()"
              (load)="sharpen()"
            />
          }
          <span class="play" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor">
              <path
                d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8a.8.8 0 0 0-1.2.7Z"
              />
            </svg>
          </span>
          <span class="sr-only">Reproducir el video «{{ title() }}»</span>
        </a>
      }
    </div>
    <p class="note">El video se reproduce desde YouTube.</p>
  `,
  styles: `
    :host {
      display: block;
    }
    .frame {
      position: relative;
      aspect-ratio: 16 / 9;
      overflow: hidden;
      border-radius: var(--sp-radius);
      background: #101010;
    }
    .vertical {
      aspect-ratio: 9 / 16;
      max-width: 21rem;
      margin-inline: auto;
    }
    iframe,
    a,
    .cover {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      border: 0;
    }
    img {
      object-fit: cover;
    }
    a:focus-visible {
      outline: 3px solid #fff;
      outline-offset: -6px;
    }
    .play {
      position: absolute;
      inset: 0;
      margin: auto;
      display: grid;
      place-content: center;
      width: 4.5rem;
      height: 4.5rem;
      border-radius: 50%;
      background: var(--sp-color-primary);
      color: var(--sp-color-on-primary);
      box-shadow: 0 0 0 3px #fff;
      transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
    }
    a:hover .play {
      transform: scale(1.08);
    }
    .note {
      margin-top: 0.5rem;
      font-size: 0.875rem;
      color: var(--sp-color-text-muted);
    }
    .vertical + .note {
      text-align: center;
    }
    @media (prefers-reduced-motion: reduce) {
      .play {
        transition: none;
      }
    }
  `,
})
export class YoutubePlayer {
  readonly video = input.required<YoutubeVideo>();
  readonly title = input.required<string>();
  /** Carátula propia. Sin ella se usa la de YouTube. */
  readonly poster = input<MediaImage | null>(null);

  private readonly sanitizer = inject(DomSanitizer);
  private readonly player = viewChild<ElementRef<HTMLIFrameElement>>('player');
  /** Otro video vuelve a mostrar su carátula. */
  protected readonly playing = linkedSignal({
    source: () => this.video().id,
    computation: () => false,
  });
  /** `hqdefault` existe siempre; la grande, solo si el video se subió en HD. */
  protected readonly cover = linkedSignal(() => this.thumbnail('hqdefault'));
  protected readonly page = computed(
    () =>
      `https://www.youtube.com/${this.video().vertical ? 'shorts/' : 'watch?v='}${this.video().id}`,
  );
  /** Confiable: el identificador ya pasó por `youtubeVideo`, que solo admite letras, números, «-» y «_». */
  protected readonly source = computed(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(
      `https://www.youtube-nocookie.com/embed/${this.video().id}?autoplay=1&rel=0&playsinline=1&hl=es`,
    ),
  );

  constructor() {
    afterRenderEffect(() => this.player()?.nativeElement.focus({ preventScroll: true }));
  }

  /** Sin carátula grande, YouTube responde una gris de 120 px. */
  protected sharpen(): void {
    const large = this.thumbnail('maxresdefault');
    if (this.cover() === large) return;
    const probe = new Image();
    probe.referrerPolicy = 'no-referrer';
    probe.onload = () => {
      if (probe.naturalWidth > 120 && large === this.thumbnail('maxresdefault'))
        this.cover.set(large);
    };
    probe.src = large;
  }

  private thumbnail(size: string): string {
    return `https://i.ytimg.com/vi/${this.video().id}/${size}.jpg`;
  }

  protected play(event: MouseEvent): void {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    this.playing.set(true);
  }
}
