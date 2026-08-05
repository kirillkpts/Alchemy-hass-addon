import { Injectable, signal, effect, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

@Injectable({
  providedIn: 'root'
})
export class ThemeService {
  private platformId = inject(PLATFORM_ID);
  private readonly STORAGE_KEY = 'spirit-shelf-theme';

  // Signal to track dark mode state
  isDarkMode = signal<boolean>(false);
  private systemThemeQuery?: MediaQueryList;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      // Load theme preference from localStorage or system preference
      this.initializeTheme();

      // Effect to apply theme changes
      effect(() => {
        const darkMode = this.isDarkMode();
        this.applyTheme(darkMode);
      });
    }
  }

  private initializeTheme(): void {
    const savedTheme = localStorage.getItem(this.STORAGE_KEY);
    this.systemThemeQuery = window.matchMedia('(prefers-color-scheme: dark)');

    if (savedTheme !== null) {
      // Use saved preference
      this.isDarkMode.set(savedTheme === 'dark');
    } else {
      // Check system preference
      this.isDarkMode.set(this.systemThemeQuery.matches);
      const onSystemThemeChange = (event: MediaQueryListEvent) => {
        if (localStorage.getItem(this.STORAGE_KEY) === null) {
          this.isDarkMode.set(event.matches);
        }
      };
      this.systemThemeQuery.addEventListener('change', onSystemThemeChange);
    }
  }

  private applyTheme(darkMode: boolean): void {
    if (isPlatformBrowser(this.platformId)) {
      const htmlElement = document.documentElement;

      if (darkMode) {
        htmlElement.classList.add('dark');
      } else {
        htmlElement.classList.remove('dark');
      }

    }
  }

  toggleTheme(): void {
    const next = !this.isDarkMode();
    localStorage.setItem(this.STORAGE_KEY, next ? 'dark' : 'light');
    this.isDarkMode.set(next);
  }
}
