import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import {
  AlertController,
  IonIcon,
  IonImg,
  IonSpinner,
  IonText,
  IonTextarea,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  chatbubbleOutline,
  closeOutline,
  send,
  trashOutline,
} from 'ionicons/icons';
import { AuthService } from '@features/auth/services/auth.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { TimeAgoPipe } from '@shared/pipes/time-ago.pipe';
import { ExpandableTextComponent } from '@shared/components/expandable-text/expandable-text.component';
import { MentionPickerComponent } from '@shared/components/mention-picker/mention-picker.component';
import { MentionHighlightComponent } from '@shared/components/mention-highlight/mention-highlight.component';
import { MentionSuggestion } from '@shared/models/mention.model';
import {
  completeHashtag,
  currentHashtagQuery,
  hashtagSuggestions as hashtagSuggestionsPipeline,
} from '@shared/utils/hashtag.utils';
import {
  completeMention,
  mentionSuggestions,
  readMentionQuery,
  restoreMentionFocus,
} from '@shared/utils/mention.utils';
import { toAppError } from '@core/utils/app-error.utils';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { COMMENTS_ERROR_MAP } from '../../errors/comments-error.config';
import { CommentView } from '../../models/comment-view.model';
import { CommentsStore } from '../../services/comments.store';
import { PostsApiService } from '../../services/posts-api.service';

/**
 * Inline comments of a Post, backed by the comments API. Roots load eagerly
 * (newest first); replies preload one level at a time through each comment's
 * `replyCount`, oldest first. The visual indent caps at `REPLY_INDENT_LEVELS`
 * steps — deeper replies stop indenting and name their parent with an
 * "@Author" prefix. A removed comment with surviving replies renders as a
 * tombstone — no author, no body, not replyable — so the conversation below
 * it stays readable. Deletes answer the Viewer's own hold on a comment.
 */
const REPLY_INDENT_LEVELS = 1;

/** The suggest endpoints return up to 10 matches; comments show the first few. */
const SUGGESTION_LIMIT = 3;

/**
 * The inline comments section of a Post: one recursive node template, a
 * session-scoped store, and a composer that follows the reader.
 */
@Component({
  selector: 'app-post-comments',
  templateUrl: './post-comments.component.html',
  styleUrls: ['./post-comments.component.scss'],
  imports: [
    IonIcon,
    IonImg,
    IonSpinner,
    IonText,
    IonTextarea,
    TimeAgoPipe,
    NgTemplateOutlet,
    ExpandableTextComponent,
    MentionPickerComponent,
    MentionHighlightComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PostCommentsComponent {
  private readonly auth = inject(AuthService);
  private readonly store = inject(CommentsStore);
  private readonly errorFacade = inject(ErrorFacade);
  private readonly alertController = inject(AlertController);
  private readonly router = inject(Router);
  private readonly profileApi = inject(ProfileApiService);
  private readonly postsApi = inject(PostsApiService);
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private readonly composerRef = viewChild<ElementRef<HTMLElement>>('composerRoot');
  /** Measured height of the fixed band; the thread reserves exactly this much. */
  readonly composerHeight = signal(64);

  readonly postId = input.required<string>();

  /**
   * Root of the full-screen thread view (`comment-thread`): the comment the
   * view is headed by. `null` renders the Post's own inline comments.
   */
  readonly threadRoot = input<CommentView | null>(null);

  /** The Viewer's draft for this Post, persisted in the session store. */
  readonly draft = computed(() => this.store.draft(this.postId()));
  /** Comment the composer is answering; `null` writes a root comment. */
  readonly replyTo = signal<CommentView | null>(null);
  /** Threads the Viewer opened beyond the teaser reply, by parent id. */
  private readonly expandedReplies = signal<ReadonlySet<string>>(
    new Set<string>()
  );
  /** Business failure of the last submission, projected onto the composer. */
  readonly composerError = signal<string | null>(null);
  /** Usernames matching the `@prefix` being typed in the draft. */
  readonly mentionSuggestions = signal<readonly MentionSuggestion[]>([]);
  /** Tags matching the `#partial` being typed in the draft. */
  readonly hashtagSuggestions = signal<readonly string[]>([]);
  private readonly mentionQueryChange = new Subject<string | null>();
  private readonly hashtagQueryChange = new Subject<string | null>();
  private caret: number | null = null;
  /** Announced through the live region: posting outcome for assistive tech. */
  readonly status = signal('');

  readonly thread = computed(() => this.store.thread(this.postId()));
  /**
   * Thread view: the root comment is the only top-level entry; Post view:
   * the Post's roots. (The thread root may be a tombstone — the header of
   * a conversation that lost its head but keeps its replies.)
   */
  readonly comments = computed(() => {
    const root = this.threadRoot();
    return root ? [root] : (this.thread()?.roots.items ?? []);
  });
  readonly rootsLoading = computed(
    () => !this.threadRoot() && !!this.thread()?.roots.loading
  );
  readonly count = computed(() => this.comments().length);
  readonly submitting = computed(() => !!this.thread()?.creating);
  readonly canSubmit = computed(
    () => this.draft().trim().length > 0 && !this.submitting()
  );
  readonly viewerName = computed(() => {
    const user = this.auth.currentUser();
    return user?.displayName || user?.username || 'You';
  });
  readonly viewerInitial = computed(() => {
    const name = this.viewerName().trim();
    return (name.charAt(0) || '•').toUpperCase();
  });
  readonly viewerAvatar = computed(
    () => this.auth.currentUser()?.avatarUrl || ''
  );

  /** Load failure of the roots, rendered inline with a retry action. */
  readonly commentsError = computed(() => {
    const error = this.thread()?.loadError;
    return error
      ? this.errorFacade.getMessage(error, COMMENTS_ERROR_MAP['comments-load'])
      : null;
  });

  private readonly commentTextarea = (): HTMLIonTextareaElement | null =>
    this.elementRef.nativeElement.querySelector('ion-textarea');

  constructor() {
    addIcons({ chatbubbleOutline, closeOutline, send, trashOutline });
    // A fresh Post starts a fresh reply target and kicks the roots load off
    // once. In thread view the composer answers the thread root instead,
    // and the Post's roots are never loaded. The only tracked reads are
    // `postId` and `threadRoot`: `ensureRoots` reads the thread state, so
    // it runs untracked — a store mutation mid-composition (a background
    // preload, a load of replies) must never reset the composer.
    effect(() => {
      const postId = this.postId();
      const root = this.threadRoot();
      untracked(() => {
        this.replyTo.set(root ?? null);
        this.composerError.set(null);
        if (!root) {
          this.store.ensureRoots(postId);
        }
      });
    });
    // The teaser preloader owns the thread reactivity in its own effect.
    effect(() => {
      this.prewarmReplies();
    });
    // A failed lookup clears the picker; short prefixes never hit the API.
    mentionSuggestions(this.mentionQueryChange, this.profileApi)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((items) =>
        this.mentionSuggestions.set(items.slice(0, SUGGESTION_LIMIT))
      );
    // Ambient hashtag completions share the Post/Reply pipeline: a failed
    // lookup clears the row instead of interrupting the author.
    hashtagSuggestionsPipeline(
      this.hashtagQueryChange,
      this.postsApi,
      SUGGESTION_LIMIT
    )
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((items) => this.hashtagSuggestions.set(items));
    // The band grows with the Reply strip and auto-grow, so its reserved
    // space is measured instead of assumed.
    effect(() => {
      const el = this.composerRef()?.nativeElement;
      if (!el || typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(() =>
        this.composerHeight.set(Math.ceil(el.getBoundingClientRect().height))
      );
      observer.observe(el);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });
    // A pending hold must not fire its dialog after the view is gone.
    this.destroyRef.onDestroy(() => this.cancelPress());
  }

  onDraftInput(event: Event): void {
    const target = event.target as HTMLIonTextareaElement;
    const value = target.value ?? '';
    // Skip no-op writes: feeding the same value back can reset the caret
    // position while typing.
    if (value !== this.draft()) {
      this.store.setDraft(this.postId(), value);
    }
    readMentionQuery(target, value, (query, caret) => {
      this.caret = caret;
      this.mentionQueryChange.next(query);
      this.hashtagQueryChange.next(currentHashtagQuery({ text: value, caret }));
    });
  }

  /** Completes the `#partial` ending at the caret with the picked hashtag. */
  applyHashtagSuggestion(hashtag: string): void {
    const draft = this.draft();
    const completion = completeHashtag(
      { text: draft, caret: this.caret ?? draft.length },
      hashtag
    );
    if (completion.text === draft) {
      this.hashtagSuggestions.set([]);
      this.hashtagQueryChange.next(null);
      return;
    }
    this.store.setDraft(this.postId(), completion.text);
    const textarea = this.commentTextarea();
    if (textarea) {
      textarea.value = completion.text;
    }
    this.hashtagSuggestions.set([]);
    this.hashtagQueryChange.next(null);
    restoreMentionFocus(textarea, completion.caret, completion.text);
  }

  /** Completes the `@partial` ending at the caret with the chosen Username. */
  applyMentionSuggestion(user: MentionSuggestion): void {
    const completion = completeMention(
      this.draft(),
      user.username,
      this.caret ?? undefined
    );
    this.store.setDraft(this.postId(), completion.text);
    const textarea = this.commentTextarea();
    if (textarea) {
      textarea.value = completion.text;
    }
    this.mentionSuggestions.set([]);
    this.hashtagSuggestions.set([]);
    this.hashtagQueryChange.next(null);
    this.caret = completion.caret;
    this.mentionQueryChange.next(null);
    restoreMentionFocus(textarea, completion.caret, completion.text);
  }

  /** A tapped Hashtag opens its hashtag page, as in posts and the post detail. */
  goToHashtag(hashtag: string): void {
    if (hashtag) {
      void this.router.navigateByUrl(`/hashtag/${hashtag}`);
    }
  }

  /** A tapped Mention lands on the person by their current Username. */
  goToMention(username: string): void {
    if (username) {
      void this.router.navigate(['/user-profile', username]);
    }
  }

  /**
   * A tapped author avatar or name opens their PublicProfile by Username;
   * the Viewer's own author block opens their profile instead. Tombstones
   * and blocks without a Username stay non-interactive placeholders.
   */
  goToAuthor(comment: CommentView): void {
    if (!comment.authorUsername) {
      return;
    }
    void this.router.navigate(
      this.isOwn(comment) ? ['/tabs/profile'] : ['/user-profile', comment.authorUsername]
    );
  }

  authorProfileLabel(comment: CommentView): string {
    return this.isOwn(comment)
      ? 'Your profile'
      : `View profile of ${comment.authorName}`;
  }

  /** Enter posts the comment; Shift+Enter keeps inserting a newline. */
  onKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) {
      return;
    }
    event.preventDefault();
    void this.submit();
  }

  async submit(): Promise<void> {
    const text = this.draft().trim();
    const parent = this.replyTo();
    if (!text || this.submitting()) {
      return;
    }
    this.composerError.set(null);
    try {
      await this.store.createComment(
        this.postId(),
        text,
        parent ?? undefined
      );
      this.store.setDraft(this.postId(), '');
      this.mentionSuggestions.set([]);
      this.hashtagSuggestions.set([]);
      this.mentionQueryChange.next(null);
      this.hashtagQueryChange.next(null);
      // The composer rests on the thread root when one heads the view:
      // resetting to `null` would demote the next post to a root comment
      // the thread view never renders.
      this.replyTo.set(this.threadRoot());
      this.status.set(
        parent ? 'Reply posted' : 'Comment posted'
      );
    } catch (error) {
      // Business failures project inline; technical ones already toasted at
      // the interceptor, and this composer keeps the last message.
      const appError = toAppError(error);
      const message = this.errorFacade.getMessage(
        appError,
        COMMENTS_ERROR_MAP['comment-create']
      );
      this.composerError.set(message);
      this.status.set(message);
      appError.handled = true;
    }
  }

  startReply(comment: CommentView): void {
    if (comment.isRemoved) {
      return; // Tombstones cannot receive replies.
    }
    this.replyTo.set(comment);
    // The sticky composer is already on screen: focusing it is the whole
    // move, no scroll needed.
    this.focusComposer();
  }

  cancelReply(): void {
    // In thread view the composer always answers the thread root; the
    // strip's cancel restores that target instead of demoting to a root
    // comment the thread view never renders.
    this.replyTo.set(this.threadRoot());
  }

  /** Whether the composer is currently answering this comment. */
  isReplyTarget(comment: CommentView): boolean {
    return this.replyTo()?.id === comment.id;
  }

  retry(): void {
    this.store.loadRoots(this.postId());
  }

  /**
   * The teaser reply needs data the API does not embed, so the root
   * comments preload their first replies page in the background (one GET
   * per commented-on root, once per session). The thread view goes one
   * step further for its headed comment: it pages that level until the
   * cursor is exhausted, so every direct reply is on screen. Deeper levels
   * live in their own thread views and are not fetched here; a failed page
   * stops the auto-retry (its `failed` flag) and the retry affordance
   * doubles as the manual retry.
   */
  private prewarmReplies(): void {
    const postId = this.postId();
    const root = this.threadRoot();
    const state = this.thread();
    if (!state && !root) {
      return;
    }
    const pending = (id: string): boolean => {
      const page = state?.replies[id];
      return !page || (!page.loaded && !page.loading && !page.failed);
    };
    const preload = (comment: CommentView): void => {
      if (comment.replyCount > 0 && pending(comment.id)) {
        this.store.loadReplies(postId, comment);
      }
    };
    for (const comment of root ? [root] : (state?.roots.items ?? [])) {
      if (comment.replyCount === 0) {
        continue;
      }
      const page = state?.replies[comment.id];
      if (root && page?.loaded && page.cursor && !page.loading && !page.failed) {
        this.store.loadMoreReplies(postId, comment);
      } else {
        preload(comment);
      }
    }
  }

  loadReplies(comment: CommentView): void {
    this.store.loadReplies(this.postId(), comment);
  }

  loadMoreReplies(comment: CommentView): void {
    this.store.loadMoreReplies(this.postId(), comment);
  }

  repliesOf(comment: CommentView): CommentView[] {
    return this.store.repliesOf(this.postId(), comment.id);
  }

  /** Steps of visual indent the thread is allowed to grow. */
  readonly REPLY_INDENT_LEVELS = REPLY_INDENT_LEVELS;

  /** The reply affordance label, pluralized once for its three call sites. */
  repliesLabel(count: number): string {
    return `${count} ${count === 1 ? 'reply' : 'replies'}`;
  }

  /**
   * A capped comment hands its deeper conversation to the thread view: a
   * full-screen page rooted at the comment (which opens further thread
   * views for its own deeper levels). The `CommentView` travels in
   * navigation state so the view can render the comment without a
   * single-comment fetch the API does not offer.
   */
  openConversation(comment: CommentView): void {
    void this.router.navigateByUrl(
      `comment-thread/${this.postId()}/${comment.id}`,
      { state: { comment } }
    );
  }

  repliesLoaded(comment: CommentView): boolean {
    return !!this.thread()?.replies[comment.id]?.loaded;
  }

  /** Whether this comment heads the thread view (its replies render in full). */
  isThreadRoot(comment: CommentView): boolean {
    return this.threadRoot()?.id === comment.id;
  }

  /** The last page fetch of this level failed; the thread view offers a retry. */
  repliesFailed(comment: CommentView): boolean {
    return !!this.thread()?.replies[comment.id]?.failed;
  }

  /** Manual retry after a failed page; the happy path pages automatically. */
  retryReplies(comment: CommentView): void {
    if (this.thread()?.replies[comment.id]?.cursor) {
      this.store.loadMoreReplies(this.postId(), comment);
      return;
    }
    this.store.loadReplies(this.postId(), comment);
  }

  /** Preloaded replies past the teaser, revealed by `toggleReplies`. */
  remainingReplies(comment: CommentView): CommentView[] {
    return this.repliesOf(comment).slice(1);
  }

  isRepliesExpanded(comment: CommentView): boolean {
    return this.expandedReplies().has(comment.id);
  }

  /**
   * The affordance behind the teaser: first use preloads or retries the
   * page (the store guards re-entries), later use folds the remaining
   * replies out. Expansion is one-way — a revealed conversation stays open.
   */
  toggleReplies(comment: CommentView): void {
    if (!this.repliesLoaded(comment)) {
      this.loadReplies(comment);
      return;
    }
    if (
      this.remainingReplies(comment).length > 0 ||
      this.hasMoreReplies(comment)
    ) {
      this.expandedReplies.update((ids) => new Set(ids).add(comment.id));
    }
  }

  repliesLoading(comment: CommentView): boolean {
    return !!this.thread()?.replies[comment.id]?.loading;
  }

  hasMoreReplies(comment: CommentView): boolean {
    return !!this.thread()?.replies[comment.id]?.cursor;
  }

  isOwn(comment: CommentView): boolean {
    return !!comment.authorId && comment.authorId === this.auth.currentUser()?.id;
  }

  /** Whether the hold-to-delete gesture applies to this comment. */
  isRemovable(comment: CommentView): boolean {
    return this.isOwn(comment) && !comment.isRemoved;
  }

  // --- hold-to-delete ------------------------------------------------------
  // The inline delete button is gone: the Viewer's own comments answer a
  // sustained press with the same confirmation dialog the button used. The
  // keyboard equivalent is `onCommentKeydown`.

  private static readonly LONG_PRESS_MS = 500;
  private static readonly PRESS_DRAG_PX = 10;

  private pressTimer: ReturnType<typeof setTimeout> | null = null;
  private pressOrigin: { x: number; y: number } | null = null;

  /** Starts the hold; a press landing on a button (e.g. Reply) never counts. */
  onPressStart(event: PointerEvent, comment: CommentView): void {
    if (
      this.pressTimer !== null ||
      (event.target as HTMLElement | null)?.closest('button')
    ) {
      return;
    }
    if (!this.isRemovable(comment)) {
      return;
    }
    this.pressOrigin = { x: event.clientX, y: event.clientY };
    this.pressTimer = setTimeout(() => {
      this.pressTimer = null;
      this.pressOrigin = null;
      void this.askRemove(comment);
    }, PostCommentsComponent.LONG_PRESS_MS);
  }

  /** A press that turns into a drag (scroll, selection) is not a hold. */
  onPressMove(event: PointerEvent): void {
    const origin = this.pressOrigin;
    if (!origin) {
      return;
    }
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    const tolerance = PostCommentsComponent.PRESS_DRAG_PX;
    if (dx * dx + dy * dy > tolerance * tolerance) {
      this.cancelPress();
    }
  }

  onPressEnd(): void {
    this.cancelPress();
  }

  private cancelPress(): void {
    if (this.pressTimer !== null) {
      clearTimeout(this.pressTimer);
      this.pressTimer = null;
    }
    this.pressOrigin = null;
  }

  /**
   * Only the hold-to-delete gesture needs the suppression, and only where
   * long-press menus exist: the desktop right-click stays native.
   */
  onCommentContextMenu(event: Event, comment: CommentView): void {
    if (
      this.isRemovable(comment) &&
      window.matchMedia?.('(pointer: coarse)').matches
    ) {
      event.preventDefault();
    }
  }

  /**
   * Keyboard equivalent of the hold-to-delete: Enter or Space on the
   * focused own comment opens the same confirmation. Keydowns raised on
   * nested controls (the Reply button) bubble here and are ignored, so the
   * comment body itself is the only activation target.
   */
  onCommentKeydown(event: KeyboardEvent, comment: CommentView): void {
    if (event.target !== event.currentTarget) {
      return;
    }
    const isActivation = event.key === 'Enter' || event.key === ' ';
    if (isActivation && this.isRemovable(comment)) {
      event.preventDefault();
      void this.askRemove(comment);
    }
  }

  /** Confirmation first: a deleted comment never comes back, and one with
   * replies survives only as a tombstone for other people's words. */
  async askRemove(comment: CommentView): Promise<void> {
    if (!this.isOwn(comment) || this.submitting()) {
      return;
    }
    const alert = await this.alertController.create({
      header: 'Delete comment?',
      message:
        comment.replyCount > 0
          ? 'The replies to it will remain as placeholders. This cannot be undone.'
          : 'This cannot be undone.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => void this.remove(comment),
        },
      ],
    });
    await alert.present();
  }

  /**
   * Withdraws the Viewer's comment after `askRemove` confirmed it. Failures
   * surface through the error facade; the tree rolls back first.
   */
  async remove(comment: CommentView): Promise<void> {
    try {
      await this.store.removeComment(this.postId(), comment);
    } catch (error) {
      const appError = toAppError(error);
      this.errorFacade.handle(appError, COMMENTS_ERROR_MAP['comment-delete']);
    }
  }

  /**
   * Focuses the composer through Ionic's API: `setFocus` reaches the native
   * input inside the shadow DOM, so the caret is visible immediately.
   * Focusing the host element only lights the wrapper and leaves the cursor
   * hidden until the first keystroke.
   */
  private focusComposer(): void {
    const el = this.commentTextarea();
    if (!el) {
      return;
    }
    if (typeof el.setFocus === 'function') {
      el.setFocus();
    } else {
      // Un-upgraded element (tests): the native focus is all there is.
      el.focus();
    }
  }

  /** Brings the composer into view and focuses it (used by the Comments action). */
  focusInput(): void {
    const el = this.commentTextarea();
    if (!el) {
      return;
    }
    // `nearest`: the sticky composer is usually already on screen, and
    // scrolling to its in-flow position would jump away from the thread.
    el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    this.focusComposer();
  }

  /**
   * Scrolls the section into view without focusing the composer: the
   * `?comments=1` deep link lands the user here, and stealing focus on
   * navigation would pop the mobile keyboard without a gesture.
   */
  reveal(): void {
    this.elementRef.nativeElement.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }
}
