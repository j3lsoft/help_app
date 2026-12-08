import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { Router, provideRouter } from '@angular/router';
import { ThemePreference } from '@core/models/theme.model';
import { NotificationService } from '@core/services/notification.service';
import { ThemeService } from '@core/services/theme.service';
import { SettingsPage } from './settings.page';

describe('SettingsPage', () => {
  let component: SettingsPage;
  let fixture: ComponentFixture<SettingsPage>;
  let preference: ReturnType<typeof signal<ThemePreference>>;
  let notification: jasmine.SpyObj<NotificationService>;

  beforeEach(async () => {
    preference = signal<ThemePreference>('system');
    notification = jasmine.createSpyObj<NotificationService>(
      'NotificationService',
      ['showError']
    );
    notification.showError.and.resolveTo();

    await TestBed.configureTestingModule({
      imports: [SettingsPage],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        { provide: ThemeService, useValue: { preference } },
        { provide: NotificationService, useValue: notification },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(SettingsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('exposes a heading outline for the page and each list', () => {
    const h1 = fixture.nativeElement.querySelector('h1') as HTMLElement;
    const preferencesTitle = fixture.nativeElement.querySelector(
      '#preferences-title'
    ) as HTMLElement;
    const accountTitle = fixture.nativeElement.querySelector(
      '#account-title'
    ) as HTMLElement;
    const navs = Array.from(
      fixture.nativeElement.querySelectorAll('nav')
    ) as HTMLElement[];

    expect(h1.tagName).toBe('H1');
    expect(h1.textContent?.trim()).toBe('Settings');
    expect(preferencesTitle.tagName).toBe('H2');
    expect(preferencesTitle.textContent?.trim()).toBe('Preferences');
    expect(accountTitle.tagName).toBe('H2');
    expect(accountTitle.textContent?.trim()).toBe('Account');
    expect(navs.map((nav) => nav.getAttribute('aria-labelledby'))).toEqual([
      'preferences-title',
      'account-title',
    ]);
    navs.forEach((nav) => expect(nav.hasAttribute('aria-label')).toBeFalse());
  });

  it('moved the theme controls off the hub', () => {
    expect(
      fixture.nativeElement.querySelectorAll('input[type="radio"]').length
    ).toBe(0);
    expect(
      fixture.nativeElement.querySelector('[aria-live]')
    ).toBeNull();
  });

  describe('appearance row', () => {
    function appearanceRow(): HTMLElement {
      return fixture.nativeElement.querySelector(
        'nav[aria-labelledby="preferences-title"] .settings-page__row'
      ) as HTMLElement;
    }

    it('shows the current preference label', () => {
      const sub = (): string | undefined =>
        appearanceRow()
          .querySelector('.settings-page__row-sub')
          ?.textContent?.trim();

      expect(
        appearanceRow().querySelector('.settings-page__row-title')?.textContent?.trim()
      ).toBe('Appearance');
      expect(sub()).toBe('System');

      preference.set('light');
      fixture.detectChanges();
      expect(sub()).toBe('Light');

      preference.set('dark');
      fixture.detectChanges();
      expect(sub()).toBe('Dark');
    });

    it('opens the appearance page', async () => {
      const router = TestBed.inject(Router);
      spyOn(router, 'navigateByUrl').and.resolveTo(true);

      appearanceRow().click();
      await fixture.whenStable();

      expect(router.navigateByUrl).toHaveBeenCalledWith('/settings/appearance');
    });
  });

  it('opens the change-password page from the Change password row', async () => {
    const router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);

    await component.goTo('/settings/change-password');

    expect(router.navigateByUrl).toHaveBeenCalledWith(
      '/settings/change-password'
    );
  });

  it('shows feedback when a destination cannot be opened', async () => {
    const router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.rejectWith(new Error('no route'));

    await expectAsync(component.goTo('/missing')).toBeResolved();

    expect(notification.showError).toHaveBeenCalled();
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

  it('falls back to the parent route when there is no history', async () => {
    const navCtrl = TestBed.inject(NavController);
    const router = TestBed.inject(Router);
    spyOn(navCtrl, 'pop').and.resolveTo(false);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);

    await component.goBack();

    expect(router.navigateByUrl).toHaveBeenCalledWith('/tabs/profile');
  });

  describe('account rows', () => {
    function rows(): HTMLElement[] {
      return Array.from(
        fixture.nativeElement.querySelectorAll(
          'nav[aria-labelledby="account-title"] .settings-page__row'
        )
      ) as HTMLElement[];
    }

    it('lists the account destinations next to Security', () => {
      const titles = rows().map((row) =>
        row.querySelector('.settings-page__row-title')?.textContent?.trim()
      );

      expect(titles).toEqual([
        'Change password',
        'Account privacy',
        'Blocked accounts',
        'Linked accounts',
      ]);
    });

    it('opens each destination from its row', () => {
      const router = TestBed.inject(Router);
      spyOn(router, 'navigateByUrl').and.resolveTo(true);

      const destinations = [
        '/settings/change-password',
        '/account-privacy',
        '/block-accounts',
        '/link-accounts',
      ];

      rows().forEach((row) => row.click());

      destinations.forEach((url) =>
        expect(router.navigateByUrl).toHaveBeenCalledWith(url)
      );
    });

    it('hides the decorative row icons from assistive tech', () => {
      const icons = Array.from(
        fixture.nativeElement.querySelectorAll('.settings-page__row ion-icon')
      ) as Element[];

      expect(icons.length).toBe(10);
      icons.forEach((icon) =>
        expect(icon.getAttribute('aria-hidden')).toBe('true')
      );
    });

    it('lets the row text grow so the chevron sits at the trailing edge', () => {
      const rowText = fixture.nativeElement.querySelector(
        '.settings-page__row-text'
      ) as HTMLElement;

      expect(getComputedStyle(rowText).flexGrow).toBe('1');
    });
  });
});
