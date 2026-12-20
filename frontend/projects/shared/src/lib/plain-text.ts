import { Component, computed, input } from '@angular/core';

export type TextBlock =
  { type: 'heading' | 'paragraph'; text: string } | { type: 'list'; items: string[] };

/**
 * Texto que escribe el personal: «## » abre un apartado, «- » o «• » un punto de lista y una línea en blanco separa
 * párrafos. No admite HTML: lo que se escriba se muestra tal cual.
 */
export function parsePlainText(source: string): TextBlock[] {
  const blocks: TextBlock[] = [];
  let open = false;
  for (const line of source.split(/\r?\n/).map((raw) => raw.trim())) {
    const last = blocks.at(-1);
    if (line.startsWith('## ')) {
      blocks.push({ type: 'heading', text: line.slice(3).trim() });
      open = false;
    } else if (/^[-•] /.test(line)) {
      const item = line.slice(2).trim();
      if (open && last?.type === 'list') {
        last.items.push(item);
      } else {
        blocks.push({ type: 'list', items: [item] });
      }
      open = true;
    } else if (!line) {
      open = false;
    } else if (open && last?.type === 'paragraph') {
      last.text += `\n${line}`;
    } else {
      blocks.push({ type: 'paragraph', text: line });
      open = true;
    }
  }
  return blocks;
}

@Component({
  selector: 'sps-plain-text',
  host: { class: 'block max-w-[68ch] leading-relaxed' },
  template: `
    @for (block of blocks(); track $index) {
      @switch (block.type) {
        @case ('heading') {
          <h2 class="mt-9 text-xl font-semibold first:mt-0">{{ block.text }}</h2>
        }
        @case ('list') {
          <ul class="mt-3 list-disc space-y-2 pl-5 first:mt-0 marker:text-accent">
            @for (item of block.items; track $index) {
              <li>{{ item }}</li>
            }
          </ul>
        }
        @case ('paragraph') {
          <p class="mt-3 whitespace-pre-line first:mt-0">{{ block.text }}</p>
        }
      }
    }
  `,
})
export class PlainText {
  readonly text = input.required<string>();
  protected readonly blocks = computed(() => parsePlainText(this.text()));
}
