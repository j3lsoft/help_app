import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  computed,
  inject,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { AuthService } from '@features/auth/services/auth.service';
import { SocialUserAvatarComponent } from '@shared/components/social-user-avatar/social-user-avatar.component';
import {
  IonContent,
  IonHeader,
  IonIcon,
  IonMenu,
  IonPopover,
  IonRouterOutlet,
  IonTabBar,
  IonTabButton,
  IonTabs,
  IonText,
  IonToolbar,
  MenuController,
  Platform,
  PopoverController,
  ViewWillEnter,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  add,
  chatbubbleEllipsesOutline,
  chevronForwardOutline,
  closeOutline,
  helpCircleOutline,
  homeOutline,
  informationCircleOutline,
  logOutOutline,
  notificationsOutline,
  personOutline,
  settingsOutline,
  statsChartOutline,
} from 'ionicons/icons';
import { filter } from 'rxjs';

@Component({
  selector: 'app-tabs',
  templateUrl: './tabs.page.html',
  styleUrls: ['./tabs.page.scss'],
  standalone: true,
  imports: [
    IonContent,
    IonHeader,
    IonIcon,
    IonMenu,
    IonPopover,
    IonTabBar,
    IonTabButton,
    IonTabs,
    IonText,
    IonToolbar,
    SocialUserAvatarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsPage implements ViewWillEnter {
  @ViewChild(IonTabs) private tabs?: IonTabs;
  @ViewChild(IonMenu, { read: ElementRef })
  private drawer?: ElementRef<HTMLElement>;
  @ViewChild('logoutTrigger') private logoutTrigger?: ElementRef<HTMLButtonElement>;
  @ViewChild(IonPopover, { read: ElementRef })
  private logoutPopover?: ElementRef<HTMLElement>;

  public readonly platform = inject(Platform);
  private readonly router = inject(Router);
  private readonly popOverCtrl = inject(PopoverController);
  private readonly menuCtrl = inject(MenuController);
  private readonly authService = inject(AuthService);

  /**
   * Ionic only re-fires the enter lifecycle on the tabs container when coming
   * back from a root-level route (e.g. `post-detail`); the child page of the
   * active tab never left its own outlet, so it stays stale. On the first
   * entry the child already got its normal event, so only propagate after that.
   */
  private hasEntered = false;

  private readonly navigationEnd = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd)
    )
  );

  private readonly currentUrl = computed(() => {
    const url = this.navigationEnd()?.urlAfterRedirects || this.router.url;
    return url.split(/[?#]/)[0];
  });

  readonly showTabs = computed(
    () => !this.currentUrl().includes('/create-post')
  );

  readonly showDrawer = computed(() => this.currentUrl().includes('/profile'));

  readonly showDialog = signal(false);

  /** Identity shown at the top of the drawer, from the persisted auth user. */
  readonly identityName = computed(() => {
    const user = this.authService.currentUser();
    return user?.displayName || user?.username || 'My account';
  });

  readonly identityHandle = computed(
    () => this.authService.currentUser()?.username ?? null
  );

  readonly identityAvatar = computed(
    () => this.authService.currentUser()?.avatarUrl ?? null
  );

  /** Element that opened the logout dialog, so focus can return to it. */
  private dialogTrigger: HTMLElement | null = null;

  /** Element focused before the drawer opened, so focus can return to it. */
  private drawerTrigger: HTMLElement | null = null;

  /** Last focused control outside the drawer, tracked before Ionic opens it. */
  private lastFocusedOutsideDrawer: HTMLElement | null = null;

  /** URL when the drawer opened: closing to navigate must not steal focus. */
  private drawerUrl: string | null = null;

  /** Elements hidden from assistive tech while the logout dialog is open. */
  private inertedElements: Array<{
    element: HTMLElement;
    ariaHidden: string | null;
  }> = [];

  isCurrent(screen: string): boolean {
    const target = screen.startsWith('/') ? screen : `/${screen}`;
    const current = this.currentUrl();
    return current === target || current.startsWith(`${target}/`);
  }

  constructor() {
    addIcons({
      homeOutline,
      notificationsOutline,
      chatbubbleEllipsesOutline,
      personOutline,
      add,
      closeOutline,
      statsChartOutline,
      settingsOutline,
      informationCircleOutline,
      helpCircleOutline,
      chevronForwardOutline,
      logOutOutline,
    });
  }

  ionViewWillEnter(): void {
    if (this.hasEntered) {
      this.propagateEnterToActiveTab();
    }
    this.hasEntered = true;
  }

  /**
   * Re-dispatches the enter lifecycle on the active tab's last route view.
   * `bindLifecycleEvents` in `@ionic/angular` listens for these DOM events and
   * calls the page's own hook, so no page needs to know about this.
   */
  private propagateEnterToActiveTab(): void {
    const outlet = this.tabs?.outlet as IonRouterOutlet | undefined;
    const stackId = outlet?.getActiveStackId();
    const element = outlet?.getLastRouteView(stackId)?.element;
    if (!element) {
      return;
    }
    element.dispatchEvent(new CustomEvent('ionViewWillEnter'));
    element.dispatchEvent(new CustomEvent('ionViewDidEnter'));
  }

  goTo(screen: string): void {
    this.router.navigateByUrl(screen);
  }

  closeDrawer(): void {
    this.menuCtrl.close();
  }

  /**
   * Ionic moves focus to the page body while the menu opens, before
   * ionWillOpen fires, so the trigger is tracked as it receives focus.
   */
  @HostListener('focusin', ['$event'])
  onFocusIn(event: FocusEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && !target.closest('ion-menu')) {
      this.lastFocusedOutsideDrawer = target;
    }
  }

  onDrawerWillOpen(): void {
    this.markDrawerAsPresentational();
    const active = document.activeElement;
    this.drawerTrigger =
      active instanceof HTMLElement &&
      active !== document.body &&
      !active.closest('ion-menu')
        ? active
        : this.lastFocusedOutsideDrawer;
    this.drawerUrl = this.currentUrl();
  }

  /**
   * Ionic focuses the menu host right after emitting ionDidOpen, so the
   * first control is focused on the next microtask, once that move is done.
   */
  onDrawerDidOpen(): void {
    this.markDrawerAsPresentational();
    queueMicrotask(() => this.drawerFocusables()[0]?.focus());
  }

  /**
   * Ionic hardcodes role="navigation" on the ion-menu host. The <nav> inside
   * the drawer is the single navigation landmark, so the host must not be a
   * second one.
   */
  private markDrawerAsPresentational(): void {
    this.drawer?.nativeElement.setAttribute('role', 'presentation');
  }

  onDrawerDidClose(): void {
    const trigger = this.drawerTrigger;
    const openedAt = this.drawerUrl;
    this.drawerTrigger = null;
    this.drawerUrl = null;

    // Closing to navigate (a menu row, Logout) unmounts or replaces the
    // trigger: only restore focus when the drawer closed in place.
    if (trigger?.isConnected && openedAt === this.currentUrl()) {
      this.focusTrigger(trigger);
    }
  }

  /** ion-menu-button keeps its native button in a shadow root. */
  private focusTrigger(trigger: HTMLElement): void {
    const inner = trigger.shadowRoot?.querySelector<HTMLElement>(
      'button, [href], [tabindex]:not([tabindex="-1"])'
    );
    (inner ?? trigger).focus();
  }

  /**
   * Keeps Tab and Shift+Tab inside the open drawer. While the logout dialog is
   * open its own trap owns the keyboard, so this one steps aside.
   */
  onDrawerKeydown(event: KeyboardEvent): void {
    if (this.showDialog() || event.key !== 'Tab') {
      return;
    }

    const focusables = this.drawerFocusables();
    if (focusables.length === 0) {
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    // The keydown target is the focused element; fall back to activeElement
    // when the event comes from the menu host itself.
    const active =
      event.target instanceof HTMLElement
        ? event.target
        : (document.activeElement as HTMLElement | null);

    if (!active || !focusables.includes(active)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
      return;
    }

    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  /** Focusable controls of the drawer, excluding the logout dialog. */
  private drawerFocusables(): HTMLElement[] {
    const host = this.drawer?.nativeElement;
    if (!host) {
      return [];
    }

    const selector = [
      'button:not([disabled])',
      '[href]',
      'input:not([disabled])',
      'select:not([disabled])',
      'textarea:not([disabled])',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');

    return Array.from(host.querySelectorAll<HTMLElement>(selector)).filter(
      (element) =>
        !element.closest('ion-popover') &&
        !element.closest('[inert]') &&
        element.getAttribute('aria-hidden') !== 'true'
    );
  }

  openLogoutDialog(): void {
    this.dialogTrigger =
      this.logoutTrigger?.nativeElement ??
      (document.activeElement as HTMLElement | null);
    this.showDialog.set(true);
  }

  closeLogoutDialog(): void {
    this.showDialog.set(false);
  }

  /**
   * Ionic renders the popover lazily, so focus moves once it is presented.
   * The dialog is declared inside the drawer, so every drawer region except
   * the popover itself (header and layout) is hidden while it is open.
   */
  onDialogPresented(): void {
    this.applyDialogModality();
    this.queryDialog<HTMLButtonElement>('[data-dialog-action="cancel"]')?.focus();
  }

  onDialogDismissed(): void {
    this.releaseDialogModality();
    this.showDialog.set(false);
    const trigger = this.dialogTrigger;
    this.dialogTrigger = null;
    trigger?.focus();
  }

  private applyDialogModality(): void {
    const menu = this.drawer?.nativeElement;
    const targets = [
      document.getElementById('main-content'),
      menu?.querySelector<HTMLElement>('ion-header') ?? null,
      menu?.querySelector<HTMLElement>('.tabs__menu-layout') ?? null,
    ];

    for (const element of targets) {
      if (!element) {
        continue;
      }
      this.inertedElements.push({
        element,
        ariaHidden: element.getAttribute('aria-hidden'),
      });
      element.setAttribute('inert', '');
      element.setAttribute('aria-hidden', 'true');
    }
  }

  private releaseDialogModality(): void {
    for (const { element, ariaHidden } of this.inertedElements.splice(0).reverse()) {
      element.removeAttribute('inert');
      if (ariaHidden === null) {
        element.removeAttribute('aria-hidden');
      } else {
        element.setAttribute('aria-hidden', ariaHidden);
      }
    }
  }

  onDialogKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closeLogoutDialog();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }

    const cancel = this.queryDialog<HTMLButtonElement>(
      '[data-dialog-action="cancel"]'
    );
    const logout = this.queryDialog<HTMLButtonElement>(
      '[data-dialog-action="logout"]'
    );
    if (!cancel || !logout) {
      return;
    }

    const active = document.activeElement;
    if (event.shiftKey && active === cancel) {
      event.preventDefault();
      logout.focus();
    } else if (!event.shiftKey && active === logout) {
      event.preventDefault();
      cancel.focus();
    }
  }

  private queryDialog<T extends HTMLElement>(selector: string): T | null {
    const host = this.logoutPopover?.nativeElement;
    return host ? host.querySelector<T>(selector) : null;
  }

  async logout(): Promise<void> {
    // Logout leaves the drawer, so returning focus to the trigger is moot.
    this.dialogTrigger = null;
    this.showDialog.set(false);
    await this.popOverCtrl.dismiss();
    await this.menuCtrl.close();
    // Session-scoped stores reset inside AuthService: every logout path
    // crosses it, not just this one.
    await this.authService.logout();
  }
}
