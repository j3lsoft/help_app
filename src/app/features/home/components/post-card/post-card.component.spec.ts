import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { Router } from '@angular/router';
import { NotificationService } from '@core/services/notification.service';
import { EngagementStore } from '@features/posts/services/engagement.store';
import { Post } from '@features/posts/models/post-view.model';
import { PostCardComponent } from './post-card.component';

const SINGLE: Post = {
  id: 'p1',
  userProfilePic: 'avatar.png',
  userName: 'Alicia',
  username: 'alicia',
  createdAt: '2026-09-01T00:00:00Z',
  aboutPost: 'hello',
  likeCount: 10300,
  commentCount: 100,
  postSaved: false,
  postImages: ['a.png'],
  hasLiked: false,
};

const CAROUSEL: Post = {
  ...SINGLE,
  id: 'p2',
  postImages: ['a.png', 'b.png', 'c.png'],
};

const TEXT_ONLY: Post = { ...SINGLE, id: 'p3', postImages: [] };

const TRUNCATED: Post = { ...SINGLE, id: 'p4', aboutPost: 'word '.repeat(80) };

const TEXTLESS: Post = {
  ...SINGLE,
  id: 'p5',
  aboutPost: '',
  postImages: [],
};

const TEXTLESS_IMAGE: Post = {
  ...SINGLE,
  id: 'p6',
  aboutPost: '',
};

describe('PostCardComponent', () => {
  let component: PostCardComponent;
  let fixture: ComponentFixture<PostCardComponent>;
  let routerSpy: jasmine.SpyObj<Router>;
  let engagementSpy: jasmine.SpyObj<EngagementStore>;

  beforeEach(waitForAsync(() => {
    routerSpy = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']);
    engagementSpy = jasmine.createSpyObj('EngagementStore', [
      'toggleLike',
      'toggleSave',
    ]);

    TestBed.configureTestingModule({
      imports: [PostCardComponent],
      providers: [
        { provide: Router, useValue: routerSpy },
        { provide: EngagementStore, useValue: engagementSpy },
        {
          provide: NotificationService,
          useValue: jasmine.createSpyObj('NotificationService', [
            'showSuccess',
            'showInfo',
          ]),
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PostCardComponent);
    component = fixture.componentInstance;
  }));

  afterEach(() => {
    delete (navigator as unknown as { share?: unknown }).share;
    delete (navigator as unknown as { clipboard?: unknown }).clipboard;
  });

  it('should render a single image without dots', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.carousel__single-image').length).toBe(1);
    expect(host.querySelector('.carousel__dots')).toBeNull();
  });

  it('should render a carousel with dots for multiple images', () => {
    fixture.componentRef.setInput('post', CAROUSEL);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelectorAll('.carousel__image').length).toBe(3);
    expect(host.querySelectorAll('.carousel__dot').length).toBe(3);
  });

  it('should render no media for text-only posts', () => {
    fixture.componentRef.setInput('post', TEXT_ONLY);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-post-media-carousel')).toBeNull();
  });

  it('should open the detail pinned to the tapped image, not the Lightbox', () => {
    fixture.componentRef.setInput('post', CAROUSEL);
    fixture.detectChanges();

    const images = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.carousel__image'
    );
    (images[1] as HTMLElement).click();
    fixture.detectChanges();

    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith(
      'post-detail/p2?image=1'
    );
    expect(component.viewerOpen()).toBeFalse();
  });

  it('should open the Lightbox from the media expand button', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement)
      .querySelector('.post-card__media-expand')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(component.viewerOpen()).toBeTrue();
    expect(component.viewerIndex()).toBe(0);
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should close the Lightbox', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    component.openViewer(0);
    fixture.detectChanges();
    expect(component.viewerOpen()).toBeTrue();

    component.closeViewer();
    fixture.detectChanges();
    expect(component.viewerOpen()).toBeFalse();
  });

  it('should mount the Lightbox outside the card so modal clicks cannot navigate', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    component.openViewer(0);
    fixture.detectChanges();

    const lightbox = (fixture.nativeElement as HTMLElement).querySelector(
      'app-image-lightbox'
    );
    expect(lightbox).not.toBeNull();
    expect(lightbox?.closest('article')).toBeNull();
  });

  it('should not open the Lightbox for a text-only post', () => {
    fixture.componentRef.setInput('post', TEXT_ONLY);
    fixture.detectChanges();

    component.openViewer(0);

    expect(component.viewerOpen()).toBeFalse();
  });

  it('should open the post detail when tapping anywhere on the card', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const card = (fixture.nativeElement as HTMLElement).querySelector(
      '.post-card'
    ) as HTMLElement;
    expect(card.hasAttribute('aria-label')).toBeFalse();
    card.click();

    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('post-detail/p1');
  });

  it('should open the post detail on keyboard activation', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const card = (fixture.nativeElement as HTMLElement).querySelector(
      '.post-card'
    ) as HTMLElement;
    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('post-detail/p1');
  });

  it('should offer the author profile on a masthead tap without opening the detail', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    let followedUser: string | undefined;
    component.userClick.subscribe((name) => (followedUser = name));

    (fixture.nativeElement as HTMLElement)
      .querySelector('.post-card__author')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(followedUser).toBe('alicia');
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should not offer a profile tap when the author block has no handle', () => {
    fixture.componentRef.setInput('post', { ...SINGLE, username: '' });
    fixture.detectChanges();

    let followed = false;
    component.userClick.subscribe(() => (followed = true));

    (fixture.nativeElement as HTMLElement)
      .querySelector('.post-card__author')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(followed).toBeFalse();
  });

  it('should like through the engagement store without opening the detail', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const like = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.post-card__action'
    )[0] as HTMLElement;
    like.click();

    expect(engagementSpy.toggleLike).toHaveBeenCalledWith(SINGLE);
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should land the comment action on the detail comments section', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const comment = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.post-card__action'
    )[1] as HTMLElement;
    comment.click();

    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith(
      'post-detail/p1?comments=1'
    );
  });

  it('should save through the engagement store without opening the detail', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const save = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.post-card__action'
    )[2] as HTMLElement;
    save.click();

    expect(engagementSpy.toggleSave).toHaveBeenCalledWith(SINGLE);
    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should share the post deep link through the Web Share API', async () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();
    const share = jasmine.createSpy('share').and.resolveTo(undefined);
    Object.defineProperty(navigator, 'share', {
      value: share,
      configurable: true,
    });

    const shareAction = (fixture.nativeElement as HTMLElement).querySelectorAll(
      '.post-card__action'
    )[3] as HTMLElement;
    shareAction.click();
    await fixture.whenStable();

    expect(share).toHaveBeenCalledWith(
      jasmine.objectContaining({
        title: 'Alicia',
        text: 'hello',
        url: jasmine.stringContaining('post-detail/p1'),
      })
    );
  });

  it('should not open the post when expanding the truncated text', () => {
    fixture.componentRef.setInput('post', TRUNCATED);
    fixture.detectChanges();

    const more = (fixture.nativeElement as HTMLElement).querySelector(
      '.expandable-text__more'
    ) as HTMLElement;
    expect(more).not.toBeNull();
    more.click();

    expect(routerSpy.navigateByUrl).not.toHaveBeenCalled();
  });

  it('should render the username and date inline after the author name', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const meta = (fixture.nativeElement as HTMLElement).querySelector(
      '.post-card__author-meta'
    ) as HTMLElement;
    const lines = Array.from(meta.querySelectorAll('ion-text')).map((el) =>
      el.textContent?.trim()
    );

    expect(lines[0]).toBe('Alicia');
    expect(lines[1]).toBe('@alicia');
    expect(lines[2]).toContain('·');
  });

  it('should size the media like the detail page', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const carousel = (fixture.nativeElement as HTMLElement).querySelector(
      'app-post-media-carousel'
    ) as HTMLElement;
    expect(carousel.getAttribute('style')).toContain(
      '--post-carousel-height: 320px'
    );
  });

  it('should reserve a tappable target when the post has no text', () => {
    fixture.componentRef.setInput('post', TEXTLESS);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.post-card__open-target')).not.toBeNull();
  });

  it('should open the post when tapping the textless target', () => {
    fixture.componentRef.setInput('post', TEXTLESS);
    fixture.detectChanges();

    (fixture.nativeElement as HTMLElement)
      .querySelector('.post-card__open-target')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('post-detail/p5');
  });

  it('should not reserve the target when the post has text', () => {
    fixture.componentRef.setInput('post', SINGLE);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.post-card__open-target')).toBeNull();
  });

  it('should not reserve the blank target when a textless post has media', () => {
    fixture.componentRef.setInput('post', TEXTLESS_IMAGE);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.post-card__open-target')).toBeNull();
  });
});
