import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Submission } from 'shared';
import { Account } from '../account';
import { AccountLayout } from '../account-layout';
import { AddressesSection } from '../sections/addresses-section';
import { PasswordSection } from '../sections/password-section';
import { ProfileSection } from '../sections/profile-section';

@Component({
  selector: 'sp-account-page',
  imports: [AccountLayout, RouterLink, ProfileSection, AddressesSection, PasswordSection],
  template: `
    <sp-account-layout heading="Mi cuenta" [wide]="true">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-ink-muted">
          Entraste como
          <strong class="font-medium break-all text-ink">{{ account.profile()?.email }}</strong>
        </p>
        <button
          type="button"
          class="btn btn-secondary"
          [disabled]="leaving.pending()"
          (click)="logout()"
        >
          Cerrar sesión
        </button>
      </div>
      @if (leaving.problem(); as problem) {
        <p class="alert alert-error mt-3" role="alert">{{ problem.detail }}</p>
      }
      <p class="mt-6">
        <a routerLink="/mi-cuenta/pedidos" class="btn btn-primary">Ver mis pedidos</a>
      </p>
      <div class="mt-8 space-y-10">
        <sp-profile-section />
        <sp-addresses-section />
        <sp-password-section />
      </div>
    </sp-account-layout>
  `,
})
export class AccountPage {
  protected readonly account = inject(Account);
  protected readonly leaving = new Submission();
  private readonly router = inject(Router);

  protected async logout(): Promise<void> {
    if (await this.leaving.run(() => this.account.logout())) {
      await this.router.navigateByUrl('/');
    }
  }
}
