import { TestBed } from '@angular/core/testing';
import { EdgeToEdgeService } from './edge-to-edge.service';
import { AppStorageService } from './storage/app-storage.service';
import { STORAGE_KEYS } from './storage/storage-keys';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  let service: ThemeService;
  let storage: jasmine.SpyObj<AppStorageService>;
  let edgeToEdge: jasmine.SpyObj<EdgeToEdgeService>;
  let systemDark: boolean;
  let listeners: Array<() => void>;

  const DARK_CLASS = 'ion-palette-dark';

  const setSystemDark = (value: boolean): void => {
    systemDark = value;
    listeners.forEach((listener) => listener());
  };

  const flush = (): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve));

  beforeEach(() => {
    systemDark = false;
    listeners = [];
    document.documentElement.classList.remove(DARK_CLASS);

    const mediaQuery = {
      get matches(): boolean {
        return systemDark;
      },
      addEventListener: (_type: string, listener: () => void): void => {
        listeners.push(listener);
      },
      removeEventListener: (_type: string, listener: () => void): void => {
        listeners = listeners.filter((candidate) => candidate !== listener);
      },
    } as unknown as MediaQueryList;

    spyOn(window, 'matchMedia').and.returnValue(mediaQuery);

    storage = jasmine.createSpyObj<AppStorageService>('AppStorageService', [
      'getString',
      'setString',
    ]);
    storage.getString.and.resolveTo(null);
    storage.setString.and.resolveTo();

    edgeToEdge = jasmine.createSpyObj<EdgeToEdgeService>('EdgeToEdgeService', [
      'updateStyleFromTheme',
    ]);
    edgeToEdge.updateStyleFromTheme.and.resolveTo();

    TestBed.configureTestingModule({
      providers: [
        ThemeService,
        { provide: AppStorageService, useValue: storage },
        { provide: EdgeToEdgeService, useValue: edgeToEdge },
      ],
    });

    service = TestBed.inject(ThemeService);
  });

  afterEach(() => {
    document.documentElement.classList.remove(DARK_CLASS);
  });

  it('defaults to system when nothing is stored', async () => {
    systemDark = true;

    await service.initialize();

    expect(service.preference()).toBe('system');
    expect(service.resolvedTheme()).toBe('dark');
    expect(document.documentElement.classList.contains(DARK_CLASS)).toBeTrue();
    expect(edgeToEdge.updateStyleFromTheme).toHaveBeenCalled();
  });

  it('restores a stored light preference even when the system is dark', async () => {
    storage.getString.and.resolveTo('light');
    systemDark = true;

    await service.initialize();

    expect(storage.getString).toHaveBeenCalledWith(
      STORAGE_KEYS.themePreference
    );
    expect(service.preference()).toBe('light');
    expect(service.resolvedTheme()).toBe('light');
    expect(document.documentElement.classList.contains(DARK_CLASS)).toBeFalse();
    expect(listeners.length).toBe(0);
  });

  it('restores a stored dark preference even when the system is light', async () => {
    storage.getString.and.resolveTo('dark');
    systemDark = false;

    await service.initialize();

    expect(service.preference()).toBe('dark');
    expect(service.resolvedTheme()).toBe('dark');
    expect(document.documentElement.classList.contains(DARK_CLASS)).toBeTrue();
  });

  it('falls back to system for an unexpected stored value', async () => {
    storage.getString.and.resolveTo('sepia');
    systemDark = true;

    await service.initialize();

    expect(service.preference()).toBe('system');
    expect(service.resolvedTheme()).toBe('dark');
  });

  it('initializes only once', async () => {
    await service.initialize();
    await service.initialize();

    expect(storage.getString).toHaveBeenCalledTimes(1);
  });

  it('applies a manual preference immediately and persists it', async () => {
    systemDark = false;
    await service.initialize();

    await service.setPreference('dark');

    expect(service.resolvedTheme()).toBe('dark');
    expect(document.documentElement.classList.contains(DARK_CLASS)).toBeTrue();
    expect(storage.setString).toHaveBeenCalledWith(
      STORAGE_KEYS.themePreference,
      'dark'
    );
    expect(listeners.length).toBe(0);
  });

  it('follows system changes only while the preference is system', async () => {
    await service.initialize();
    expect(listeners.length).toBe(1);

    setSystemDark(true);
    await flush();
    expect(service.resolvedTheme()).toBe('dark');

    await service.setPreference('light');
    expect(listeners.length).toBe(0);

    setSystemDark(true);
    expect(service.resolvedTheme()).toBe('light');
  });

  it('rolls back the preference and applied theme when persisting fails', async () => {
    await service.initialize();
    storage.setString.and.rejectWith(new Error('storage unavailable'));

    await expectAsync(service.setPreference('dark')).toBeRejected();

    expect(service.preference()).toBe('system');
    expect(service.resolvedTheme()).toBe('light');
    expect(document.documentElement.classList.contains(DARK_CLASS)).toBeFalse();
  });

  it('ignores an invalid preference', async () => {
    await service.initialize();

    await service.setPreference('sepia' as never);

    expect(service.preference()).toBe('system');
    expect(storage.setString).not.toHaveBeenCalled();
  });
});
