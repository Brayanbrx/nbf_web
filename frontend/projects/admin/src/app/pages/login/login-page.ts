import { Component, inject, input } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Submission, TextField, requiredText } from 'shared';
import { Session } from '../../core/session';
import { AccessLayout } from '../../layout/access-layout';

@Component({
  selector: 'spa-login-page',
  imports: [AccessLayout, ReactiveFormsModule, TextField],
  template: `
    <spa-access-layout heading="Panel de administración">
      @if (volver()) {
        <p class="alert alert-info mb-4" role="status">Inicia sesión para continuar.</p>
      }
      <form [formGroup]="form" (ngSubmit)="submit($event)" novalidate class="space-y-4">
        <sps-text-field
          label="Usuario o correo"
          autocomplete="username"
          [control]="form.controls.username"
        />
        <sps-text-field
          label="Contraseña"
          type="password"
          autocomplete="current-password"
          [control]="form.controls.password"
        />
        @if (submission.problem(); as problem) {
          <p class="alert alert-error" role="alert">{{ problem.detail }}</p>
        }
        <button class="btn btn-primary w-full" [disabled]="submission.pending()">
          {{ submission.pending() ? 'Entrando…' : 'Iniciar sesión' }}
        </button>
      </form>
      <p class="mt-6 text-center text-sm text-ink-muted">
        ¿Olvidaste tu contraseña? Pide a un administrador que la restablezca.
      </p>
    </spa-access-layout>
  `,
})
export class LoginPage {
  /** Ruta interna a la que vuelve después de entrar. */
  readonly volver = input<string>();

  protected readonly form = inject(NonNullableFormBuilder).group({
    username: ['', requiredText],
    password: ['', Validators.required],
  });
  protected readonly submission = new Submission();
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  protected async submit(event: Event): Promise<void> {
    const { username, password } = this.form.getRawValue();
    if (
      await this.submission.submit(event, this.form, () => this.session.login(username, password))
    ) {
      // Solo rutas internas. Si la contraseña es temporal, la guarda lleva a cambiarla.
      const target = this.volver();
      await this.router.navigateByUrl(target && /^\/(?![/\\])/.test(target) ? target : '/');
    }
  }
}
