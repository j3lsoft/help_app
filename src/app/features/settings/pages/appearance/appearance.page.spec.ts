import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { Router, provideRouter } from '@angular/router';
import { ResolvedTheme, ThemePreference } from '@core/models/theme.model';
import { NotificationService } from '@core/services/notification.service';
import { ThemeService } from '@core/services/theme.service';
import { AppearancePage } from './appearance.page';

describe('AppearancePage', () => {
  let component: AppearancePage;
  let fixture: ComponentFixture<AppearancePage>;
  let preference: ReturnType<typeof signal<ThemePreference>>;
  let resolvedTheme: ReturnType<typeof signal<ResolvedTheme>>;
  let setPreference: jasmine.Spy;
  let notification: jasmine.SpyObj<NotificationService>;

  beforeEach(async () => {
    preference = signal<ThemePreference>('system');
    resolvedTheme = signal<ResolvedTheme>('light');
    setPreference = jasmine.createSpy('setPreference').and.resolveTo();
    notification = jasmine.createSpyObj<NotificationService>(
      'NotificationService',
      ['showError']
    );
    notification.showError.and.resolveTo();

    await TestBed.configureTestingModule({
      imports: [AppearancePage],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        {
          provide: ThemeService,
          useValue: { preference, resolvedTheme, setPreference },
        },
        { provide: NotificationService, useValue: notification },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppearancePage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  function radios(): HTMLInputElement[] {
    return Array.from(
      fixture.nativeElement.querySelectorAll('input[type="radio"]')
    ) as HTMLInputElement[];
  }

  function screens(): HTMLElement[] {
    return Array.from(
      fixture.nativeElement.querySelectorAll('.appearance-page__screen')
    ) as HTMLElement[];
  }

  function systemChip(): HTMLElement | null {
    return fixture.nativeElement.querySelector(
      '.appearance-page__system-chip'
    ) as HTMLElement | null;
  }

  function liveRegion(): HTMLElement {
    return fixture.nativeElement.querySelector(
      '[aria-live="polite"]'
    ) as HTMLElement;
  }

  it('renders the three theme options as one named radio group', () => {
    const group = fixture.nativeElement.querySelector(
      '.appearance-page__segment'
    ) as HTMLElement;
    const inputs = radios();

    expect(group.getAttribute('role')).toBe('radiogroup');
    const groupLabel = document.getElementById(
      group.getAttribute('aria-labelledby') ?? ''
    );
    expect(groupLabel?.textContent?.trim()).toBe('Appearance');
    expect(inputs.length).toBe(3);
    expect(inputs.map((radio) => radio.name)).toEqual([
      'theme-preference',
      'theme-preference',
      'theme-preference',
    ]);
    expect(inputs.map((radio) => radio.value)).toEqual([
      'system',
      'light',
      'dark',
    ]);
    expect(
      inputs.map((radio) => radio.closest('label')?.textContent?.trim())
    ).toEqual(['System', 'Light', 'Dark']);
  });

  it('checks the radio that matches the stored preference', () => {
    preference.set('dark');
    fixture.detectChanges();

    expect(
      radios()
        .filter((radio) => radio.checked)
        .map((radio) => radio.value)
    ).toEqual(['dark']);
  });

  it('persists the preference emitted by a radio', async () => {
    const light = radios().find((radio) => radio.value === 'light');
    expect(light).toBeDefined();

    light!.checked = true;
    light!.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(setPreference).toHaveBeenCalledWith('light');
  });

  it('labels both preview tiles', () => {
    const labels = Array.from(
      fixture.nativeElement.querySelectorAll(
        '.appearance-page__screen-wrap .appearance-page__screen-label'
      )
    ) as HTMLElement[];

    expect(labels.map((label) => label.textContent?.trim())).toEqual([
      'Light',
      'Dark',
    ]);
  });

  it('highlights the tile that matches the resolved theme', () => {
    const [light, dark] = screens();

    resolvedTheme.set('light');
    fixture.detectChanges();
    expect(light.classList).toContain('appearance-page__screen--active');
    expect(dark.classList).not.toContain('appearance-page__screen--active');

    resolvedTheme.set('dark');
    fixture.detectChanges();
    expect(light.classList).not.toContain('appearance-page__screen--active');
    expect(dark.classList).toContain('appearance-page__screen--active');
  });

  it('keeps the preview decorative and non-interactive', () => {
    const preview = fixture.nativeElement.querySelector(
      '.appearance-page__preview'
    ) as HTMLElement;

    expect(preview.getAttribute('aria-hidden')).toBe('true');
    expect(
      preview.querySelectorAll('button, a, input, [role], [tabindex]').length
    ).toBe(0);
  });

  it('shows the system hint only while the preference is system', () => {
    expect(systemChip()).not.toBeNull();

    preference.set('dark');
    fixture.detectChanges();
    expect(systemChip()).toBeNull();

    preference.set('system');
    fixture.detectChanges();
    expect(systemChip()?.textContent?.trim()).toBe('Following device');
  });

  it('persists the chosen preference and announces it', async () => {
    await component.onPreferenceChange('dark');

    expect(setPreference).toHaveBeenCalledWith('dark');
    expect(notification.showError).not.toHaveBeenCalled();
    fixture.detectChanges();
    expect(liveRegion().textContent?.trim()).toBe('Theme set to Dark');
  });

  it('shows feedback and does not announce when the preference cannot be saved', async () => {
    setPreference.and.rejectWith(new Error('storage unavailable'));

    await expectAsync(
      component.onPreferenceChange('dark')
    ).toBeResolved();

    expect(notification.showError).toHaveBeenCalled();
    fixture.detectChanges();
    expect(liveRegion().textContent?.trim()).toBe('');
  });

  it('goes back when the header back button is pressed', async () => {
    const navCtrl = TestBed.inject(NavController);
    spyOn(navCtrl, 'pop').and.resolveTo(true);

    const button = fixture.nativeElement.querySelector(
      'app-back-header button[aria-label="Go back"]'
    ) as HTMLButtonElement | null;

    expect(button).not.toBeNull();
    button?.click();
    await fixture.whenStable();

    expect(navCtrl.pop).toHaveBeenCalledTimes(1);
  });

  it('falls back to the settings hub when there is no history', async () => {
    const navCtrl = TestBed.inject(NavController);
    const router = TestBed.inject(Router);
    spyOn(navCtrl, 'pop').and.resolveTo(false);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);

    await component.goBack();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/settings');
  });
});
