import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { PHONE_PATTERN, Submission, TextField, requiredText } from 'shared';
import { Account } from '../account';

@Component({
  selector: 'sp-profile-section',
  host: { class: 'block' },
  imports: [ReactiveFormsModule, TextField],
  template: `
    <section aria-labelledby="perfil" class="border-t border-ink/10 pt-6">
      <h2 id="perfil" class="text-xl font-semibold">Tus datos</h2>
      <form
        [formGroup]="form"
        (ngSubmit)="submit($event)"
        novalidate
        class="mt-4 max-w-md space-y-4"
      >
        <sps-text-field label="Nombre" autocomplete="name" [control]="form.controls.name" />
        <sps-text-field
          label="Teléfono"
          type="tel"
          autocomplete="tel"
          [optional]="true"
          patternError="Escribe un teléfono válido, solo números."
          [control]="form.controls.phone"
        />
        @if (submission.problem(); as problem) {
          <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
        }
        <button class="btn btn-primary" [disabled]="submission.pending()">Guardar datos</button>
        <p role="status" class="text-sm text-success">
          {{ saved() ? 'Datos guardados.' : '' }}
        </p>
      </form>
    </section>
  `,
})
export class ProfileSection {
  private readonly account = inject(Account);
  protected readonly form = inject(NonNullableFormBuilder).group({
    name: [this.account.profile()?.name ?? '', [requiredText, Validators.maxLength(120)]],
    phone: [this.account.profile()?.phone ?? '', Validators.pattern(PHONE_PATTERN)],
  });
  protected readonly submission = new Submission();
  protected readonly saved = signal(false);

  protected async submit(event: Event): Promise<void> {
    this.saved.set(false);
    const { name, phone } = this.form.getRawValue();
    this.saved.set(
      await this.submission.submit(event, this.form, () =>
        this.account.updateProfile(name, phone.trim()),
      ),
    );
  }
}
