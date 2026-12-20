import { Component, viewChild } from '@angular/core';
import { EditsData } from '../../core/pending-changes';
import { ProductForm } from './product-form';
import { ProductPrice } from './product-price';

@Component({
  selector: 'spa-product-data-tab',
  imports: [ProductForm, ProductPrice],
  host: { class: 'block max-w-3xl space-y-6' },
  template: `
    <spa-product-price />
    <spa-product-form />
  `,
})
export class ProductDataTab implements EditsData {
  private readonly form = viewChild.required(ProductForm);

  hasChanges(): boolean {
    return this.form().hasChanges();
  }
}
