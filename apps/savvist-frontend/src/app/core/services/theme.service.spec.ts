import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    service = TestBed.inject(ThemeService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should default to light theme when no saved preference exists', () => {
    expect(service.activeTheme()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('should switch theme and persist to localStorage', () => {
    service.setTheme('dark');
    expect(service.activeTheme()).toBe('dark');
    expect(localStorage.getItem('savvist_theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('should toggle theme correctly', () => {
    expect(service.activeTheme()).toBe('light');
    service.toggleTheme();
    expect(service.activeTheme()).toBe('dark');
    service.toggleTheme();
    expect(service.activeTheme()).toBe('light');
  });

  it('should fall back to default light theme on invalid/corrupted theme key', () => {
    service.setTheme('invalid-theme-key');
    expect(service.activeTheme()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('should support registering custom theme templates', () => {
    service.registerTheme({ key: 'neon', name: 'Neon' });
    service.setTheme('neon');
    expect(service.activeTheme()).toBe('neon');
    expect(document.documentElement.getAttribute('data-theme')).toBe('neon');
  });
});
