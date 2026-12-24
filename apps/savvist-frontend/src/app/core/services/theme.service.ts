import { Injectable, signal, computed } from '@angular/core';

export type ThemeKey = 'light' | 'dark' | string;

export interface ThemeTemplate {
  key: ThemeKey;
  name: string;
}

@Injectable({
  providedIn: 'root',
})
export class ThemeService {
  private readonly STORAGE_KEY = 'savvist_theme';
  private readonly defaultTheme: ThemeKey = 'light';

  private readonly themesMap = new Map<ThemeKey, ThemeTemplate>([
    ['light', { key: 'light', name: 'Light' }],
    ['dark', { key: 'dark', name: 'Dark' }],
  ]);

  private readonly activeThemeSignal = signal<ThemeKey>(this.getInitialTheme());

  public readonly activeTheme = this.activeThemeSignal.asReadonly();
  public readonly availableThemes = computed(() => Array.from(this.themesMap.values()));

  constructor() {
    this.applyTheme(this.activeThemeSignal(), false);
  }

  private getInitialTheme(): ThemeKey {
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      if (stored && this.themesMap.has(stored)) {
        return stored;
      }
    } catch {
      // Storage unavailable or disabled
    }
    return this.defaultTheme;
  }

  public setTheme(themeKey: ThemeKey): void {
    if (!this.themesMap.has(themeKey)) {
      themeKey = this.defaultTheme;
    }
    this.activeThemeSignal.set(themeKey);
    this.applyTheme(themeKey, true);
  }

  public toggleTheme(): void {
    const current = this.activeThemeSignal();
    const next = current === 'dark' ? 'light' : 'dark';
    this.setTheme(next);
  }

  public registerTheme(template: ThemeTemplate): void {
    this.themesMap.set(template.key, template);
  }

  private applyTheme(themeKey: ThemeKey, persist: boolean): void {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-theme', themeKey);
    root.style.colorScheme = themeKey === 'dark' ? 'dark' : 'light';

    if (persist) {
      try {
        localStorage.setItem(this.STORAGE_KEY, themeKey);
      } catch {
        // Storage unavailable or disabled
      }
    }
  }
}
