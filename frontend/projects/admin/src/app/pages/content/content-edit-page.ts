import { httpResource } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { PlainText, Submission, TextArea, TextField, requiredText } from 'shared';
import { ADMIN } from '../../core/api';
import { ContentApi, ContentPage } from '../../core/content-api';
import { EditsData } from '../../core/pending-changes';
import { Session } from '../../core/session';
import { LoadState } from '../../layout/load-state';
import { ProblemAlert } from '../../layout/problem-alert';

@Component({
  selector: 'spa-content-edit-page',
  imports: [
    LoadState,
    PlainText,
    ProblemAlert,
    ReactiveFormsModule,
    RouterLink,
    TextArea,
    TextField,
  ],
  template: `
    <a routerLink="/paginas" class="btn-link">Páginas legales</a>
    <h1 class="text-2xl font-semibold">{{ page()?.title ?? 'Página legal' }}</h1>
    <p role="status" [class]="notice() ? 'alert alert-success mt-4 max-w-6xl' : ''">
      {{ notice() }}
    </p>
    <div class="mt-6"><spa-load-state [resource]="pages" /></div>
    @if (page(); as page) {
      <div class="grid max-w-6xl items-start gap-6 xl:grid-cols-2">
        <form [formGroup]="form" (ngSubmit)="save($event, page)" novalidate class="card">
          <fieldset class="min-w-0 space-y-4" [disabled]="!canEdit">
            <legend class="sr-only">Contenido de la página</legend>
            <sps-text-field label="Título" [control]="form.controls.title" />
            <sps-text-area
              label="Texto"
              hint="Empieza una línea con «## » para un subtítulo o con «- » para un punto de lista."
              [rows]="22"
              [control]="form.controls.body"
            />
            <label class="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                class="size-5 shrink-0 accent-primary"
                formControlName="published"
              />
              Publicada: se ve en la tienda
            </label>
          </fieldset>
          <spa-problem-alert
            class="mt-4 block empty:hidden"
            [problem]="saving.problem()"
            (reload)="reload()"
          />
          @if (canEdit) {
            <button class="btn btn-primary mt-6" [disabled]="saving.pending()">
              Guardar página
            </button>
          }
        </form>
        <section class="card xl:sticky xl:top-6" aria-labelledby="vista-previa">
          <h2 id="vista-previa" class="mb-4 text-sm text-ink-muted">Así se verá el texto</h2>
          <sps-plain-text [text]="preview()" />
        </section>
      </div>
    } @else if (pages.hasValue()) {
      <p class="card max-w-2xl">Esta página no existe.</p>
    }
  `,
})
export class ContentEditPage implements EditsData {
  protected readonly canEdit = inject(Session).has('content.update');
  protected readonly pages = httpResource<ContentPage[]>(() => `${ADMIN}/pages`);
  private readonly slug = toSignal(
    inject(ActivatedRoute).paramMap.pipe(map((params) => params.get('slug'))),
  );
  protected readonly page = computed(() =>
    this.pages.hasValue()
      ? this.pages.value()?.find((page) => page.slug === this.slug())
      : undefined,
  );
  protected readonly notice = signal('');
  protected readonly saving = new Submission();
  protected readonly form = inject(NonNullableFormBuilder).group({
    title: ['', [requiredText, Validators.maxLength(120)]],
    body: ['', [requiredText, Validators.maxLength(20_000)]],
    published: [false],
  });
  protected readonly preview = toSignal(this.form.controls.body.valueChanges, { initialValue: '' });
  private readonly api = inject(ContentApi);

  constructor() {
    effect(() => {
      const page = this.page();
      if (page && !this.form.dirty) {
        this.form.reset({ title: page.title, body: page.body, published: page.published });
      }
    });
  }

  hasChanges(): boolean {
    return this.form.dirty;
  }

  protected async save(event: Event, page: ContentPage): Promise<void> {
    this.notice.set('');
    await this.saving.submit(event, this.form, async () => {
      const saved = await this.api.updatePage(page, this.form.getRawValue());
      this.form.markAsPristine();
      this.pages.update((pages) =>
        pages?.map((other) => (other.slug === saved.slug ? saved : other)),
      );
      this.notice.set(
        saved.published ? 'Página guardada. Ya se ve en la tienda.' : 'Borrador guardado.',
      );
    });
  }

  protected reload(): void {
    this.saving.clear();
    this.form.markAsPristine();
    this.pages.reload();
  }
}
