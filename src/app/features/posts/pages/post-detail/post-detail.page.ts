import { DatePipe, NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  rxResource,
  takeUntilDestroyed,
  toSignal,
} from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router, convertToParamMap } from '@angular/router';
import { postMediaIds, toPostView } from '../../adapters/post-view.adapter';
import {
  AlertController,
  IonButton,
  IonContent,
  IonIcon,
  IonImg,
  IonSpinner,
  IonText,
  IonTextarea,
  NavController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import {
  alertCircleOutline,
  arrowBackOutline,
  bookmark,
  bookmarkOutline,
  chatboxEllipsesOutline,
  createOutline,
  ellipsisVertical,
  heart,
  heartOutline,
  imagesOutline,
  refreshOutline,
  shareOutline,
  trashOutline,
} from 'ionicons/icons';
import { Observable, catchError, firstValueFrom, map, of } from 'rxjs';
import { AuthService } from '@features/auth/services/auth.service';
import { LoggerService } from '@core/services/logger.service';
import { NotificationService } from '@core/services/notification.service';
import { sharePostLink } from '../../utils/share-post.util';
import { AppError } from '@core/models/app-error.model';
import { isAppError, toAppError } from '@core/utils/app-error.utils';
import { BackHeaderComponent } from '@shared/components/back-header/back-header.component';
import { toMentionViews } from '@shared/utils/mention.utils';
import { ExpandableTextComponent } from '@shared/components/expandable-text/expandable-text.component';
import { ImageLightboxComponent } from '@shared/components/image-lightbox/image-lightbox.component';
import { PostMediaCarouselComponent } from '@shared/components/post-media-carousel/post-media-carousel.component';
import { ShortNumberPipe } from '@shared/pipes/short-number.pipe';
import { EngagementStore } from '@features/posts/services/engagement.store';
import { CommentsStore } from '../../services/comments.store';
import { FeedService } from '@features/home/services/feed.service';
import { PostCommentsComponent } from '../../components/post-comments/post-comments.component';
import { ErrorFacade } from 'src/app/core/errors/facades/error.facade';
import { POST_ERROR_MAP } from '../../errors/post-error.config';
import { PostsApiService } from '../../services/posts-api.service';
import type { PendingEditHost } from '@core/guards/pending-edit.guard';

@Component({
  selector: 'app-post-detail',
  templateUrl: './post-detail.page.html',
  styleUrls: ['./post-detail.page.scss'],
  imports: [
    DatePipe,
    NgTemplateOutlet,
    ReactiveFormsModule,
    IonButton,
    IonContent,
    IonIcon,
    IonImg,
    IonSpinner,
    IonText,
    IonTextarea,
    BackHeaderComponent,
    ExpandableTextComponent,
    ImageLightboxComponent,
    PostCommentsComponent,
    PostMediaCarouselComponent,
    ShortNumberPipe,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostDetailPage implements PendingEditHost {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly navCtrl = inject(NavController);
  private readonly alertController = inject(AlertController);
  private readonly postsApi = inject(PostsApiService);
  private readonly auth = inject(AuthService);
  private readonly feed = inject(FeedService);
  private readonly engagement = inject(EngagementStore);
  private readonly comments = inject(CommentsStore);
  private readonly notification = inject(NotificationService);
  private readonly errorFacade = inject(ErrorFacade);
  private readonly logger = inject(LoggerService);

  constructor() {
    addIcons({
      alertCircleOutline,
      arrowBackOutline,
      bookmark,
      bookmarkOutline,
      chatboxEllipsesOutline,
      createOutline,
      ellipsisVertical,
      heart,
      heartOutline,
      imagesOutline,
      refreshOutline,
      shareOutline,
      trashOutline,
    });
    this.draft.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((value) => this.draftText.set(value ?? ''));
    // Reset per-post transient UI whenever the route id changes. The stored
    // failure is cleared by the resource stream itself (see below), since it
    // can fail synchronously before this effect gets a chance to run.
    // A same-route id change reuses this component and does not run the
    // CanDeactivate guard, so an in-progress draft is stashed instead of lost.
    effect(() => {
      const postId = this.postId();
      if (this.lastPostId === null) {
        this.lastPostId = postId;
        return;
      }
      if (postId === this.lastPostId) {
        return;
      }
      if (this.editing()) {
        this.savedDrafts.set(this.lastPostId, this.draft.value);
      }
      this.lastPostId = postId;
      this.menuOpen.set(false);
      this.menuAnchor.set(null);
      this.editing.set(false);
      this.viewerOpen.set(false);
    });

    // The menu renders in an @if, so focus it only once the query resolves.
    effect(() => {
      const menu = this.optionsMenu();
      if (!this.menuOpen() || !menu) {
        return;
      }
      this.menuItems(menu.nativeElement)[0]?.focus();
    });

    effect(() => {
      if (!this.commentsTarget() || this.commentsTargetConsumed) {
        return;
      }
      const section = this.commentsSection();
      if (!section || !this.post()) {
        return;
      }
      // The viewChild signal is reactive: the effect re-runs once the
      // comments section has rendered, so the scroll always finds it.
      this.commentsTargetConsumed = true;
      section.reveal();
    });
  }

  private readonly initialPostId =
    this.route.snapshot.paramMap.get('id') ?? '';

  /**
   * Reactive route id. `ActivatedRoute.snapshot` alone goes stale when Angular
   * reuses this component for `/post-detail/A` -> `/post-detail/B` in-app
   * navigation, so we track `paramMap` and fall back to the snapshot for
   * unit tests that stub only `snapshot`.
   */
  private readonly routePostId = toSignal(
    (
      (this.route.paramMap as Observable<ParamMap> | undefined) ??
      of(this.route.snapshot.paramMap as ParamMap)
    ).pipe(map((params: ParamMap) => params.get('id') ?? '')),
    { initialValue: this.initialPostId }
  );

  readonly postId = computed(() => this.routePostId() || this.initialPostId);

  /**
   * Image the detail carousel should start on, from the `?image=N` query the
   * list sets when the user taps a specific image.
   */
  readonly initialImageIndex = toSignal(
    (
      (this.route.queryParamMap as Observable<ParamMap> | undefined) ??
      of(this.route.snapshot.queryParamMap ?? convertToParamMap({}))
    ).pipe(map((params: ParamMap) => parseImageIndex(params.get('image')))),
    { initialValue: 0 }
  );

  /**
   * Whether the list's comment button targeted the comments section
   * (`?comments=1`, the card's deep link for its Comments action).
   */
  private readonly commentsTarget = toSignal(
    (
      (this.route.queryParamMap as Observable<ParamMap> | undefined) ??
      of(this.route.snapshot.queryParamMap ?? convertToParamMap({}))
    ).pipe(map((params: ParamMap) => params.get('comments') === '1')),
    { initialValue: false }
  );

  readonly saved = computed(() =>
    this.engagement.postSaved(
      this.postId(),
      this.postResource.value()?.hasSaved ?? false,
    ),
  );
  /**
   * Like state from the shared engagement store: the seeded server/base
   * values plus whatever this session toggled (optimistic, reconciled by the
   * like response).
   */
  readonly liked = computed(() =>
    this.engagement.hasLiked(this.postId(), this.postResource.value()?.hasLiked ?? false),
  );
  readonly likeCount = computed(() =>
    this.engagement.likeCount(this.postId(), this.postResource.value()?.likeCount),
  );

  readonly viewerOpen = signal(false);
  readonly viewerIndex = signal(0);

  private readonly commentsSection = viewChild(PostCommentsComponent);
  /** The `?comments=1` deep link scrolls here once; re-navigations don't re-scroll. */
  private commentsTargetConsumed = false;
  readonly commentsCount = computed(() => {
    // Server count (embedded in the read) plus this session's drift, so a
    // comment written or removed here is counted immediately. Older reads
    // without the embedded count fall back to the loaded roots.
    const view = this.view();
    if (view?.commentCount !== undefined) {
      return Math.max(
        0,
        view.commentCount + this.comments.visibleDelta(this.postId())
      );
    }
    return this.commentsSection()?.count() ?? 0;
  });

  /**
   * Normalized load failure. The resource stores the raw failure, but this
   * Angular version throws when reading `resource.error()` (or `value()`)
   * while it holds a non-Error value, so the page keeps its own AppError copy
   * and never reads the resource failure directly.
   */
  private readonly loadError = signal<AppError | null>(null);

  private readonly postResource = rxResource({
    // Reactive request: re-runs whenever the routed post id changes.
    params: () => this.postId(),
    stream: ({ params: postId }) => {
      // Clear any previous failure first: the component is reused for
      // /post-detail/A -> /post-detail/B, so a stale error would otherwise
      // hide the newly loaded post.
      this.loadError.set(null);
      return this.postsApi.getPostById(postId).pipe(
        catchError((error: unknown) => {
          const appError = toAppError(error);
          this.loadError.set(appError);
          this.logger.error('Failed to load post detail', {
            context: 'PostDetailPage',
            data: { postId },
          });
          // The page renders the failure inline (see `errorMessage`), so it
          // intentionally does not surface a second toast for this context.
          throw appError;
        })
      );
    },
  });

  readonly isLoading = computed(() => this.postResource.isLoading());
  readonly post = computed(() => {
    if (this.loadError()) {
      return null;
    }
    return this.postResource.value() ?? null;
  });
  readonly postError = computed(() => this.loadError());

  readonly isNotFound = computed(() => {
    const error = this.postError();
    return isAppError(error) && error.status === 404;
  });

  readonly errorMessage = computed(() => {
    const error = this.postError();
    if (!error) {
      return '';
    }
    if (this.isNotFound()) {
      return 'It may have been deleted, or the link is wrong.';
    }
    return isAppError(error)
      ? this.errorFacade.getMessage(error, POST_ERROR_MAP['post-detail'])
      : 'Failed to load post. Please try again.';
  });

  /**
   * The detail renders the Post through the shared view-model adapter: the
   * embedded author block wins for identity, the Viewer's own data backstops
   * an empty block, and a missing profile row renders the honest placeholder.
   */
  readonly view = computed(() => {
    const dto = this.post();
    return dto
      ? toPostView(dto, {
          author: this.isOwner() ? this.auth.currentUser() : null,
          fallbackName: 'Unknown author',
        })
      : null;
  });

  readonly images = computed(() => this.view()?.postImages ?? []);
  readonly authorName = computed(
    () => this.view()?.userName ?? 'Unknown author'
  );
  /** Avoids repeating the name when the handle is the resolved display name. */
  readonly authorUsername = computed(() => {
    const view = this.view();
    const username = view?.username ?? '';
    return username && username !== view?.userName ? `@${username}` : '';
  });

  /** Raw handle for the author's PublicProfile route, with no display prefix. */
  readonly authorHandle = computed(() => this.view()?.username ?? '');

  readonly authorInitial = computed(() => {
    const name = (this.authorName() ?? '').trim();
    return (name.charAt(0) || '•').toUpperCase();
  });

  /** A tapped author avatar or name opens their profile; the Viewer gets theirs. */
  goToAuthor(): void {
    const handle = this.authorHandle();
    if (!handle) {
      return;
    }
    void this.router.navigate(
      this.isOwner() ? ['/tabs/profile'] : ['/user-profile', handle]
    );
  }

  authorProfileLabel(): string {
    return this.isOwner()
      ? 'Your profile'
      : `View profile of ${this.authorName()}`;
  }

  readonly hasContent = computed(() => !!this.post()?.content?.trim());

  readonly isEdited = computed(() => {
    const post = this.post();
    return !!post && post.createdAt !== post.updatedAt;
  });

  goToHashtag(tag: string): void {
    void this.router.navigate(['/hashtag', tag]);
  }

  goToMention(username: string): void {
    if (username) {
      void this.router.navigate(['/user-profile', username]);
    }
  }

  readonly authorAvatar = computed(() => this.view()?.userProfilePic ?? '');

  readonly isOwner = computed(() => {
    const post = this.post();
    const author = this.auth.currentUser();
    return !!post && !!author && post.authorId === author.id;
  });

  readonly menuOpen = signal(false);
  /** Viewport coordinates of the owner menu, measured from its trigger. */
  readonly menuAnchor = signal<{ top: number; right: number } | null>(null);
  private menuTrigger: HTMLElement | null = null;
  private readonly optionsMenu =
    viewChild<ElementRef<HTMLElement>>('optionsMenu');
  readonly editing = signal(false);
  readonly savingEdit = signal(false);
  /** Unsaved drafts kept per post id across same-route component reuse. */
  private readonly savedDrafts = new Map<string, string>();
  private lastPostId: string | null = null;
  readonly deleting = signal(false);
  readonly draft = new FormControl<string>('', { nonNullable: true });
  /** Signal mirror of the draft control: plain control reads do not invalidate computeds. */
  readonly draftText = signal('');

  /** Draft differs from the saved content (whitespace-insensitive). */
  readonly hasUnsavedChanges = computed(() => {
    if (!this.editing()) {
      return false;
    }
    const original = this.post()?.content ?? '';
    return this.draftText().trim() !== original.trim();
  });

  readonly canSaveEdit = computed(() => {
    if (!this.editing() || this.savingEdit()) {
      return false;
    }
    const original = this.post()?.content ?? '';
    const value = this.draftText();
    if (value === original) {
      return false;
    }
    // Text-only Posts cannot be saved with empty Content.
    return value.trim().length > 0 || this.images().length > 0;
  });

  async goBack(): Promise<void> {
    // While editing, Back leaves the editor (like Cancel), not the page.
    if (this.editing()) {
      await this.cancelEdit();
      return;
    }
    // Deep links have no history to pop; fall back to home instead of a dead end.
    if (typeof window !== 'undefined' && window.history.length > 1) {
      this.navCtrl.back();
    } else {
      void this.router.navigateByUrl('/tabs/home');
    }
  }

  /**
   * Route-leaving contract (see `pendingEditGuard`): an edit in progress is
   * only abandoned after an explicit confirmation, matching the delete flow.
   */
  async confirmDiscardEdit(): Promise<boolean> {
    if (!this.editing()) {
      return true;
    }
    // Never leave while the save request is in flight: its result would be lost.
    if (this.savingEdit()) {
      await this.notification.showInfo('Saving…');
      return false;
    }
    if (!this.hasUnsavedChanges()) {
      this.editing.set(false);
      return true;
    }
    const alert = await this.alertController.create({
      header: 'Discard changes?',
      message: 'Your edits to this post will be lost.',
      buttons: [
        { text: 'Keep editing', role: 'cancel' },
        { text: 'Discard', role: 'destructive' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    if (role !== 'destructive') {
      return false;
    }
    this.savedDrafts.delete(this.postId());
    this.editing.set(false);
    return true;
  }

  goHome(): void {
    void this.router.navigateByUrl('/tabs/home');
  }

  retry(): void {
    this.loadError.set(null);
    this.postResource.reload();
  }

  toggleLike(): void {
    const hasLiked = this.liked();
    const likeCount = this.likeCount();
    this.engagement.toggleLike({ id: this.postId(), hasLiked, likeCount });
    if (!hasLiked) {
      void this.haptic();
    }
  }

  openViewer(index: number): void {
    if (this.images().length === 0) {
      return;
    }
    this.viewerIndex.set(index);
    this.viewerOpen.set(true);
  }

  closeViewer(): void {
    this.viewerOpen.set(false);
  }

  goToComments(): void {
    this.commentsSection()?.focusInput();
  }

  toggleSave(): void {
    // Optimistic HTTP save toggle: the engagement store writes through to the
    // save endpoints and reconciles the projected overlay when they answer.
    const postSaved = this.saved();
    this.engagement.toggleSave({ id: this.postId(), postSaved });
    if (!postSaved) {
      void this.haptic();
    }
  }

  /** Best-effort native tap feedback; silently ignored on web. */
  private async haptic(): Promise<void> {
    try {
      if (Capacitor.isNativePlatform()) {
        await Haptics.impact({ style: ImpactStyle.Light });
      }
    } catch {
      // Haptics are best-effort; never block the interaction.
    }
  }

  async sharePost(): Promise<void> {
    const post = this.post();
    if (!post) {
      return;
    }
    await sharePostLink({
      url: typeof window !== 'undefined' ? window.location.href : '',
      title: this.authorName(),
      text: post.content ?? undefined,
      notification: this.notification,
    });
  }

  toggleMenu(event?: Event): void {
    if (this.menuOpen()) {
      this.closeMenu(true);
      return;
    }
    this.openMenu(event);
  }

  openMenu(event?: Event): void {
    const trigger = event?.currentTarget;
    if (trigger instanceof HTMLElement) {
      this.menuTrigger = trigger;
    }
    const rect = this.menuTrigger?.getBoundingClientRect();
    // Anchor the fixed menu to the header trigger; a zero-size rect (unit
    // tests, detached hosts) falls back to the in-flow position in CSS.
    this.menuAnchor.set(
      rect && rect.width > 0 && rect.height > 0
        ? {
            top: rect.bottom + 4,
            right: Math.max(8, window.innerWidth - rect.right),
          }
        : null
    );
    this.menuOpen.set(true);
  }

  /** Closes the menu; restoring focus is for dismissals, not menu actions. */
  closeMenu(restoreFocus = false): void {
    this.menuOpen.set(false);
    this.menuAnchor.set(null);
    if (restoreFocus && this.menuTrigger?.isConnected) {
      this.menuTrigger.focus();
    }
  }

  /** ArrowDown on the trigger opens the menu like a native menu button. */
  onTriggerKeydown(event: KeyboardEvent): void {
    if (event.key !== 'ArrowDown') {
      return;
    }
    event.preventDefault();
    this.openMenu(event);
  }

  /** Roving focus inside the open menu, plus Escape/Tab dismissal. */
  onMenuKeydown(event: KeyboardEvent): void {
    const menu = event.currentTarget as HTMLElement;
    const items = this.menuItems(menu);
    if (items.length === 0) {
      return;
    }
    const current = items.indexOf(
      document.activeElement as HTMLButtonElement
    );

    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.closeMenu(true);
        break;
      case 'ArrowDown':
        event.preventDefault();
        items[
          current < 0 || current === items.length - 1 ? 0 : current + 1
        ].focus();
        break;
      case 'ArrowUp':
        event.preventDefault();
        items[current <= 0 ? items.length - 1 : current - 1].focus();
        break;
      case 'Home':
        event.preventDefault();
        items[0].focus();
        break;
      case 'End':
        event.preventDefault();
        items[items.length - 1].focus();
        break;
      case 'Tab':
        // Return to the trigger and let the browser tab on from there.
        this.closeMenu(true);
        break;
    }
  }

  private menuItems(menu: HTMLElement): HTMLButtonElement[] {
    return Array.from(
      menu.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not([disabled])'
      )
    );
  }

  startEdit(): void {
    const post = this.post();
    if (!post || !this.isOwner()) {
      return;
    }
    // A draft stashed by a same-route navigation wins over the server copy.
    this.draft.setValue(
      this.savedDrafts.get(post.id) ?? post.content ?? ''
    );
    this.menuOpen.set(false);
    this.editing.set(true);
  }

  async cancelEdit(): Promise<void> {
    if (!(await this.confirmDiscardEdit())) {
      return;
    }
    this.savedDrafts.delete(this.postId());
  }

  async saveEdit(): Promise<void> {
    const post = this.post();
    if (!this.canSaveEdit() || !post) {
      return;
    }
    const content = this.draft.value.trim() ? this.draft.value.trim() : null;
    // `PUT` replaces the resource, so re-send the current media ids to avoid
    // dropping the carousel when the backend treats the request as a full write.
    const mediaIds = postMediaIds(post);
    this.savingEdit.set(true);
    try {
      const updated = await firstValueFrom(
        this.postsApi.editPost(post.id, { content, mediaIds })
      );
      this.feed.updatePostContent(
        post.id,
        updated.content ?? '',
        toMentionViews(updated.content, updated.mentions)
      );
      this.savedDrafts.delete(post.id);
      this.editing.set(false);
      this.loadError.set(null);
      this.postResource.reload();
      await this.notification.showSuccess('Post updated');
    } catch (error) {
      const appError = toAppError(error);
      this.logger.error('Failed to edit post', {
        context: 'PostDetailPage',
        data: { postId: post.id },
      });
      this.errorFacade.handle(appError, POST_ERROR_MAP['post-edit']);
      if (isAppError(appError) && appError.status === 404) {
        this.editing.set(false);
        this.postResource.reload();
      }
    } finally {
      this.savingEdit.set(false);
    }
  }

  async askDelete(): Promise<void> {
    if (!this.isOwner() || this.deleting()) {
      return;
    }
    this.menuOpen.set(false);
    const alert = await this.alertController.create({
      header: 'Delete post?',
      message: 'This cannot be undone.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => void this.deletePost(),
        },
      ],
    });
    await alert.present();
  }

  async deletePost(): Promise<void> {
    const post = this.post();
    if (!post || !this.isOwner() || this.deleting()) {
      return;
    }
    this.deleting.set(true);
    // Optimistic: drop it from every list immediately, before the round trip.
    this.feed.removePost(post.id);
    try {
      await firstValueFrom(this.postsApi.deletePost(post.id));
      this.savedDrafts.delete(post.id);
      await this.notification.showSuccess('Post deleted');
      await this.goBack();
    } catch (error) {
      const appError = toAppError(error);
      this.logger.error('Failed to delete post', {
        context: 'PostDetailPage',
        data: { postId: post.id },
      });
      this.errorFacade.handle(appError, POST_ERROR_MAP['post-delete']);
      if (isAppError(appError) && appError.status === 404) {
        // Already gone server-side: the optimistic removal was correct.
        await this.goBack();
      } else {
        // Roll the optimistic removal back so the Post reappears.
        this.feed.restorePost(post.id);
      }
    } finally {
      this.deleting.set(false);
    }
  }
}

/** Parses the `?image=` query value into a non-negative carousel index. */
export function parseImageIndex(raw: string | null): number {
  const parsed = raw ? Number.parseInt(raw, 10) : 0;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
