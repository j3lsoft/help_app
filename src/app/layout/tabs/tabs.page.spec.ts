import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { MenuController, provideIonicAngular } from '@ionic/angular/standalone';
import { AuthUserDto } from '@features/auth/models/auth.dto';
import { AuthService } from '@features/auth/services/auth.service';
import { FeedApiService } from '@features/home/services/feed-api.service';
import { LikesApiService } from '@features/posts/services/likes-api.service';
import { SavesApiService } from '@features/posts/services/saves-api.service';
import { TabsPage } from './tabs.page';

@Component({ selector: 'app-route-stub', template: '', standalone: true })
class RouteStubComponent {}

describe('TabsPage', () => {
  let component: TabsPage;
  let fixture: ComponentFixture<TabsPage>;
  let authUser: ReturnType<typeof signal<AuthUserDto | null>>;

  beforeEach(waitForAsync(() => {
    authUser = signal<AuthUserDto | null>(null);

    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'tabs/profile', component: RouteStubComponent },
          { path: 'settings', component: RouteStubComponent },
        ]),
        provideIonicAngular(),
        {
          provide: AuthService,
          useValue: {
            logout: jasmine.createSpy('logout'),
            currentUser: authUser.asReadonly(),
          },
        },
        {
          provide: FeedApiService,
          useValue: jasmine.createSpyObj('FeedApiService', ['getFeed']),
        },
        {
          provide: LikesApiService,
          useValue: jasmine.createSpyObj('LikesApiService', [
            'like',
            'unlike',
            'getLikedPosts',
          ]),
        },
        {
          provide: SavesApiService,
          useValue: jasmine.createSpyObj('SavesApiService', [
            'save',
            'unsave',
            'getSavedPosts',
          ]),
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TabsPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }));

  it('should propagate the enter lifecycle only when re-entering', () => {
    const element = document.createElement('div');
    const willEnter = jasmine.createSpy('ionViewWillEnter');
    const didEnter = jasmine.createSpy('ionViewDidEnter');
    element.addEventListener('ionViewWillEnter', willEnter);
    element.addEventListener('ionViewDidEnter', didEnter);

    (component as unknown as { tabs: unknown }).tabs = {
      outlet: {
        getActiveStackId: () => 'tab-profile',
        getLastRouteView: () => ({ element }),
      },
    };

    component.ionViewWillEnter();
    expect(willEnter).not.toHaveBeenCalled();
    expect(didEnter).not.toHaveBeenCalled();

    component.ionViewWillEnter();
    expect(willEnter).toHaveBeenCalledTimes(1);
    expect(didEnter).toHaveBeenCalledTimes(1);
  });

  it('should not throw when there is no active view', () => {
    (component as unknown as { tabs: unknown }).tabs = {
      outlet: {
        getActiveStackId: () => undefined,
        getLastRouteView: () => undefined,
      },
    };

    component.ionViewWillEnter();
    expect(() => component.ionViewWillEnter()).not.toThrow();
  });

  describe('tab bar and create action', () => {
    function tabButtons(): HTMLElement[] {
      return Array.from(
        fixture.nativeElement.querySelectorAll('ion-tab-button')
      ) as HTMLElement[];
    }

    function createButton(): HTMLButtonElement {
      return fixture.nativeElement.querySelector(
        '.tabs__add-button'
      ) as HTMLButtonElement;
    }

    /**
     * Ionic inherits `aria-label` from the host onto the inner
     * `[role="tab"]` anchor, so the host attribute is gone after hydration.
     */
    function tabName(tab: HTMLElement): string | null {
      const anchor = tab.shadowRoot?.querySelector('[role="tab"]');
      return anchor?.getAttribute('aria-label') ?? tab.getAttribute('aria-label');
    }

    it('names the four destination tabs', () => {
      const byTab = new Map(
        tabButtons()
          .filter((tab) => tab.hasAttribute('tab'))
          .map((tab) => [tab.getAttribute('tab'), tab])
      );

      expect(tabName(byTab.get('home') as HTMLElement)).toBe('Home');
      expect(tabName(byTab.get('notifications') as HTMLElement)).toBe(
        'Notifications'
      );
      expect(tabName(byTab.get('message') as HTMLElement)).toBe('Messages');
      expect(tabName(byTab.get('profile') as HTMLElement)).toBe('Profile');
    });

    it('renders only the four destination tabs, with no empty tab', () => {
      const tabs = tabButtons();
      expect(tabs.length).toBe(4);
      tabs.forEach((tab) => {
        expect(tab.hasAttribute('tab')).withContext('tab destination').toBeTrue();
      });
    });

    it('marks the active tab with aria-selected and the Ionic selected class', async () => {
      await fixture.whenStable();
      await customElements.whenDefined('ion-tab-bar');
      await customElements.whenDefined('ion-tab-button');
      // Stencil hydrates asynchronously; wait for each tab button to be ready
      // before driving the public state instead of guessing with a timeout.
      await Promise.all(
        tabButtons().map((tab) =>
          (tab as HTMLElement & { componentOnReady?: () => Promise<void> })
            .componentOnReady?.()
        )
      );

      const tabBar = fixture.nativeElement.querySelector(
        'ion-tab-bar'
      ) as HTMLElement & { selectedTab?: string };
      // `selectedTab` is the public input IonTabs drives from the active
      // router stack; the tab bar then flags the matching tab button.
      tabBar.selectedTab = 'home';
      fixture.detectChanges();
      await fixture.whenStable();

      const tabs = tabButtons();
      const active = tabs.find((tab) => tab.getAttribute('tab') === 'home');
      expect(active).withContext('home tab').toBeDefined();

      const anchor = (tab: HTMLElement) =>
        tab.shadowRoot?.querySelector('[role="tab"]');

      // Stencil re-renders the tab button asynchronously; poll the observable
      // state with a bound rather than sleeping a fixed amount.
      const deadline = Date.now() + 1000;
      while (
        !active?.classList.contains('tab-selected') ||
        anchor(active)?.getAttribute('aria-selected') !== 'true'
      ) {
        if (Date.now() > deadline) {
          throw new Error('Timed out waiting for the active tab state');
        }
        await new Promise((resolve) => setTimeout(resolve, 16));
      }

      expect(active?.classList.contains('tab-selected')).toBeTrue();
      expect(anchor(active as HTMLElement)?.getAttribute('aria-selected')).toBe(
        'true'
      );
      tabs
        .filter((tab) => tab !== active)
        .forEach((tab) => {
          expect(tab.classList.contains('tab-selected')).toBeFalse();
          expect(anchor(tab)?.getAttribute('aria-selected')).toBeNull();
        });
    });

    it('renders the create action as a labelled native button', () => {
      const button = createButton();
      expect(button).not.toBeNull();
      expect(button.tagName).toBe('BUTTON');
      expect(button.type).toBe('button');
      expect(button.getAttribute('aria-label')).toBe('Create post');
      expect(button.tabIndex).toBe(0);

      // Orphaned Ionic overlays from other specs can hold focus; clear them,
      // then focus the real button from a body-attached position.
      document
        .querySelectorAll('ion-popover, ion-backdrop')
        .forEach((overlay) => overlay.remove());
      document.body.appendChild(button);
      try {
        button.focus();
        expect(document.activeElement).toBe(button);
      } finally {
        button.remove();
      }
    });

    it('navigates to the create post route when clicked', () => {
      const router = TestBed.inject(Router);
      spyOn(router, 'navigateByUrl').and.resolveTo(true);

      createButton().click();

      expect(router.navigateByUrl).toHaveBeenCalledWith('tabs/create-post');
    });
  });

  describe('drawer', () => {
    const extraElements: HTMLElement[] = [];

    async function openDrawer(url = '/tabs/profile'): Promise<void> {
      await TestBed.inject(Router).navigateByUrl(url);
      fixture.detectChanges();
    }

    function drawerNav(): HTMLElement {
      return fixture.nativeElement.querySelector(
        'nav[aria-label="Account menu"]'
      ) as HTMLElement;
    }

    function logoutTrigger(): HTMLButtonElement {
      return fixture.nativeElement.querySelector(
        '[aria-haspopup="dialog"]'
      ) as HTMLButtonElement;
    }

    function appendToBody(element: HTMLElement): HTMLElement {
      document.body.appendChild(element);
      extraElements.push(element);
      return element;
    }

    beforeEach(() => {
      // Ionic presents overlays asynchronously; one from a previous spec can
      // still hold focus and make the focus-return assertions flaky.
      document
        .querySelectorAll('ion-popover, ion-backdrop')
        .forEach((overlay) => overlay.remove());
      (document.activeElement as HTMLElement | null)?.blur();
    });

    afterEach(() => {
      extraElements.splice(0).forEach((element) => element.remove());
    });

    it('shows the signed-in identity in the drawer header', async () => {
      authUser.set({
        id: 'u1',
        email: 'ada@example.com',
        emailVerified: true,
        username: 'ada',
        displayName: 'Ada Lovelace',
        avatarUrl: null,
      });

      await openDrawer();

      const header = fixture.nativeElement.querySelector(
        '.tabs__menu-header-wrapper'
      ) as HTMLElement;
      expect(header).not.toBeNull();
      expect(header.textContent).toContain('Ada Lovelace');
      expect(header.textContent).toContain('@ada');
      expect(header.querySelector('app-social-user-avatar')).not.toBeNull();
      expect(header.textContent).not.toContain('Settings');
    });

    it('falls back to the username, then to a neutral label', async () => {
      authUser.set({
        id: 'u1',
        email: 'ada@example.com',
        emailVerified: true,
        username: 'ada',
        displayName: null,
        avatarUrl: null,
      });

      await openDrawer();

      const header = fixture.nativeElement.querySelector(
        '.tabs__menu-header-wrapper'
      ) as HTMLElement;
      expect(header.textContent).toContain('ada');
      expect(header.textContent).toContain('@ada');

      authUser.set(null);
      fixture.detectChanges();
      expect(header.textContent).toContain('My account');
      expect(header.textContent).not.toContain('@');
    });

    it('exposes only the four navigation entries as native buttons', async () => {
      await openDrawer();

      const nav = drawerNav();
      expect(nav).withContext('navigation landmark').not.toBeNull();
      expect(fixture.nativeElement.querySelector('[role="menu"]')).toBeNull();
      expect(fixture.nativeElement.querySelector('[role="menuitem"]')).toBeNull();

      const items = Array.from(nav.querySelectorAll<HTMLButtonElement>('button'));
      expect(items.length).toBe(4);
      items.forEach((item) => {
        expect(item.type).toBe('button');
      });

      const labels = items.map((item) =>
        item.querySelector('.tabs__menu-item-label')?.textContent?.trim()
      );
      expect(labels).toEqual(['My activity', 'Settings', 'About', 'Help']);
    });

    it('exposes one navigation landmark, named in English', async () => {
      await openDrawer();
      component.onDrawerDidOpen();
      fixture.detectChanges();

      const menu = fixture.nativeElement.querySelector(
        'ion-menu'
      ) as HTMLElement;
      const nav = drawerNav();

      expect(nav).withContext('navigation landmark').not.toBeNull();
      expect(nav.getAttribute('aria-label')).toBe('Account menu');
      // Ionic's default host name ("menu") must not duplicate the <nav> name.
      expect(menu.getAttribute('aria-label')).not.toBe('Account menu');
      expect(menu.getAttribute('role')).toBe('presentation');
    });

    it('caps the drawer width while keeping 70% on phones', async () => {
      await openDrawer();

      const menu = fixture.nativeElement.querySelector(
        'ion-menu'
      ) as HTMLElement;
      const width = getComputedStyle(menu)
        .getPropertyValue('--width')
        .trim();

      expect(width).toBe('min(70%, 360px)');
    });

    it('does not keep the rows that moved to Settings or the tab bar', async () => {
      await openDrawer();

      const text = drawerNav().textContent ?? '';
      expect(text).not.toContain('Notifications');
      expect(text).not.toContain('Account Privacy');
      expect(text).not.toContain('Block Accounts');
      expect(text).not.toContain('Link Accounts');
    });

    it('hides every decorative drawer icon from assistive tech', async () => {
      await openDrawer();

      const icons = Array.from(
        fixture.nativeElement.querySelectorAll(
          '.tabs__menu-item-icon, .tabs__menu-item-icon--danger'
        )
      ) as Element[];
      expect(icons.length).toBe(5);
      icons.forEach((icon) =>
        expect(icon.getAttribute('aria-hidden')).toBe('true')
      );
    });

    it('offers a labelled close button that dismisses the menu', async () => {
      await openDrawer();

      const menuCtrl = TestBed.inject(MenuController);
      spyOn(menuCtrl, 'close').and.returnValue(Promise.resolve(true));

      const close = fixture.nativeElement.querySelector(
        '.tabs__menu-close'
      ) as HTMLButtonElement;
      expect(close).not.toBeNull();
      expect(close.type).toBe('button');
      expect(close.getAttribute('aria-label')).toBe('Close menu');

      const icon = close.querySelector(
        '.tabs__menu-close-icon'
      ) as HTMLElement;
      expect(icon.getAttribute('aria-hidden')).toBe('true');

      close.click();
      expect(menuCtrl.close).toHaveBeenCalled();
    });

    it('marks every navigation row with a decorative chevron', async () => {
      await openDrawer();

      const rows = Array.from(
        drawerNav().querySelectorAll<HTMLButtonElement>('button')
      );
      expect(rows.length).toBe(4);
      rows.forEach((row) => {
        const chevron = row.querySelector('.tabs__menu-item-chevron');
        expect(chevron).withContext('chevron').not.toBeNull();
        expect(chevron?.getAttribute('aria-hidden')).toBe('true');
        expect(chevron?.getAttribute('name')).toBe('chevron-forward-outline');
      });
    });

    it('keeps Logout in the drawer footer, outside the navigation list', async () => {
      await openDrawer();

      const footer = fixture.nativeElement.querySelector(
        '.tabs__menu-footer'
      ) as HTMLElement;
      expect(footer).not.toBeNull();
      expect(footer.contains(logoutTrigger())).toBeTrue();
      expect(drawerNav().contains(logoutTrigger())).toBeFalse();
    });

    it('resolves the current destination for aria-current', async () => {
      await openDrawer();

      expect(component.isCurrent('about')).toBeFalse();

      await TestBed.inject(Router).navigateByUrl('/settings');
      expect(component.isCurrent('/settings')).toBeTrue();
      expect(component.isCurrent('settings')).toBeTrue();
      expect(component.isCurrent('about')).toBeFalse();
    });

    it('opens the logout dialog from its menu item', async () => {
      await openDrawer();

      const trigger = logoutTrigger();
      expect(trigger).not.toBeNull();
      trigger.click();
      fixture.detectChanges();

      expect(component.showDialog()).toBeTrue();
    });

    it('focuses Cancel on open, traps Tab and returns focus on Escape', async () => {
      await openDrawer();

      const trigger = appendToBody(
        document.createElement('button')
      ) as HTMLButtonElement;
      trigger.focus();
      (
        component as unknown as { logoutTrigger: { nativeElement: HTMLElement } }
      ).logoutTrigger = { nativeElement: trigger };

      const host = appendToBody(document.createElement('div'));
      const cancel = host.appendChild(document.createElement('button'));
      cancel.dataset['dialogAction'] = 'cancel';
      const logout = host.appendChild(document.createElement('button'));
      logout.dataset['dialogAction'] = 'logout';
      (
        component as unknown as { logoutPopover: { nativeElement: HTMLElement } }
      ).logoutPopover = { nativeElement: host };

      component.openLogoutDialog();
      component.onDialogPresented();
      fixture.detectChanges();

      expect(component.showDialog()).toBeTrue();
      expect(document.activeElement).toBe(cancel);

      logout.focus();
      component.onDialogKeydown(
        new KeyboardEvent('keydown', { key: 'Tab' })
      );
      expect(document.activeElement).toBe(cancel);

      cancel.focus();
      component.onDialogKeydown(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true })
      );
      expect(document.activeElement).toBe(logout);

      component.onDialogKeydown(
        new KeyboardEvent('keydown', { key: 'Escape' })
      );
      expect(component.showDialog()).toBeFalse();

      component.onDialogDismissed();
      expect(document.activeElement).toBe(trigger);
    });

    function closeButton(): HTMLButtonElement {
      return fixture.nativeElement.querySelector(
        '.tabs__menu-close'
      ) as HTMLButtonElement;
    }

    function pressTab(target: HTMLElement, shiftKey = false): KeyboardEvent {
      const event = new KeyboardEvent('keydown', {
        key: 'Tab',
        shiftKey,
        bubbles: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      return event;
    }

    it('returns focus to the trigger when the drawer closes in place', () => {
      const trigger = appendToBody(document.createElement('button'));
      trigger.focus();

      component.onDrawerWillOpen();
      component.onDrawerDidClose();

      expect(document.activeElement).toBe(trigger);
    });

    it('remembers the trigger when Ionic has already moved focus to the body', () => {
      const trigger = appendToBody(document.createElement('button'));
      const focus = spyOn(trigger, 'focus');

      component.onFocusIn({ target: trigger } as unknown as FocusEvent);
      // Ionic blurs the trigger before ionWillOpen, leaving body focused.
      (document.activeElement as HTMLElement | null)?.blur();
      component.onDrawerWillOpen();
      component.onDrawerDidClose();

      expect(focus).toHaveBeenCalled();
    });

    it('does not restore focus when closing the drawer navigates away', async () => {
      const trigger = appendToBody(document.createElement('button'));
      trigger.focus();
      spyOn(trigger, 'focus');

      component.onDrawerWillOpen();
      await TestBed.inject(Router).navigateByUrl('/settings');
      component.onDrawerDidClose();

      expect(trigger.focus).not.toHaveBeenCalled();
    });

    it('focuses the close button when the drawer finishes opening', async () => {
      await openDrawer();
      const close = closeButton();
      // The fixture markup is not attached to the document in unit tests, so
      // focus is observed through the call rather than document.activeElement.
      const focus = spyOn(close, 'focus');

      component.onDrawerDidOpen();
      await Promise.resolve();

      expect(focus).toHaveBeenCalled();
    });

    it('keeps Tab and Shift+Tab inside the drawer', async () => {
      await openDrawer();
      const close = closeButton();
      const last = logoutTrigger();
      const closeFocus = spyOn(close, 'focus');
      const lastFocus = spyOn(last, 'focus');

      const forward = pressTab(last);
      expect(forward.defaultPrevented).toBeTrue();
      expect(closeFocus).toHaveBeenCalled();

      const backward = pressTab(close, true);
      expect(backward.defaultPrevented).toBeTrue();
      expect(lastFocus).toHaveBeenCalled();
    });

    it('leaves the keyboard to the logout dialog while it is open', async () => {
      await openDrawer();
      const last = logoutTrigger();
      const lastFocus = spyOn(last, 'focus');
      component.showDialog.set(true);

      const event = pressTab(last);

      expect(event.defaultPrevented).toBeFalse();
      expect(lastFocus).not.toHaveBeenCalled();
      component.showDialog.set(false);
    });

    it('makes the logout dialog modal over the drawer', async () => {
      await openDrawer();

      const popover = fixture.nativeElement.querySelector(
        'ion-popover'
      ) as HTMLElement & { backdropDismiss: boolean };
      expect(popover.backdropDismiss).toBeFalse();

      const host = appendToBody(document.createElement('div'));
      const cancel = host.appendChild(document.createElement('button'));
      cancel.dataset['dialogAction'] = 'cancel';
      (
        component as unknown as { logoutPopover: { nativeElement: HTMLElement } }
      ).logoutPopover = { nativeElement: host };

      component.openLogoutDialog();
      component.onDialogPresented();
      fixture.detectChanges();

      const layout = fixture.nativeElement.querySelector(
        '.tabs__menu-layout'
      ) as HTMLElement;
      const header = fixture.nativeElement.querySelector(
        'ion-menu ion-header'
      ) as HTMLElement;
      const main = document.getElementById('main-content') as HTMLElement;

      expect(main).withContext('tabs content').not.toBeNull();
      expect(layout.hasAttribute('inert')).toBeTrue();
      expect(header.hasAttribute('inert')).toBeTrue();
      expect(main.hasAttribute('inert')).toBeTrue();
      expect(popover.hasAttribute('inert')).toBeFalse();
      expect(popover.contains(layout)).toBeFalse();

      component.onDialogDismissed();

      expect(layout.hasAttribute('inert')).toBeFalse();
      expect(header.hasAttribute('inert')).toBeFalse();
      expect(main.hasAttribute('inert')).toBeFalse();
    });
  });
});
