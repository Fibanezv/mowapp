import { computed, effect, Injectable, signal } from '@angular/core';

const KEY = 'mowapp.tema';
type Theme = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly media = matchMedia('(prefers-color-scheme: dark)');
  private readonly system = signal<Theme>(this.media.matches ? 'dark' : 'light');
  private readonly chosen = signal<Theme | null>(localStorage.getItem(KEY) as Theme | null);
  readonly theme = computed(() => this.chosen() ?? this.system());

  constructor() {
    this.media.addEventListener('change', (e) => this.system.set(e.matches ? 'dark' : 'light'));
    effect(() => (document.documentElement.dataset['theme'] = this.theme()));
  }

  toggle() {
    const next = this.theme() === 'dark' ? 'light' : 'dark';
    this.chosen.set(next);
    localStorage.setItem(KEY, next);
  }
}
