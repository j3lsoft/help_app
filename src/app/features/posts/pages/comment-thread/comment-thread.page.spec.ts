import { ComponentFixture, TestBed, waitForAsync } from '@angular/core/testing';
import { of } from 'rxjs';
import {
  ActivatedRoute,
  convertToParamMap,
  Router,
} from '@angular/router';
import { NavController } from '@ionic/angular/standalone';
import { AuthService } from '@features/auth/services/auth.service';
import { ProfileApiService } from '@features/profile/services/profile-api.service';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { LoggerService } from '@core/services/logger.service';
import { CommentsApiService } from '../../services/comments-api.service';
import { PostsApiService } from '../../services/posts-api.service';
import { CommentView } from '../../models/comment-view.model';
import { PostCommentsComponent } from '../../components/post-comments/post-comments.component';
import { CommentThreadPage } from './comment-thread.page';

const VIEWER = {
  id: 'user-1',
  email: 'a@b.com',
  emailVerified: true,
  username: 'tester',
  displayName: 'Tester',
  avatarUrl: null,
};

function root(id: string, overrides: Partial<CommentView> = {}): CommentView {
  return {
    id,
    parentId: 'c0',
    text: `Comment ${id}`,
    isRemoved: false,
    authorId: 'user-18',
    authorName: 'Ishan',
    authorUsername: 'ishankhatri',
    authorAvatar: '',
    createdAt: '2026-11-15T10:00:00Z',
    replyCount: 0,
    ...overrides,
  };
}

describe('CommentThreadPage', () => {
  let fixture: ComponentFixture<CommentThreadPage>;
  let navCtrl: jasmine.SpyObj<NavController>;
  let router: jasmine.SpyObj<Router>;

  beforeEach(waitForAsync(() => {
    router = jasmine.createSpyObj<Router>('Router', [
      'navigateByUrl',
      'getCurrentNavigation',
    ]);
    router.getCurrentNavigation.and.returnValue({
      extras: { state: { comment: root('r1') } },
    } as never);
    navCtrl = jasmine.createSpyObj<NavController>('NavController', ['back']);

    TestBed.configureTestingModule({
      imports: [CommentThreadPage],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: convertToParamMap({
                postId: 'post-1',
                commentId: 'r1',
              }),
            },
          },
        },
        { provide: Router, useValue: router },
        { provide: NavController, useValue: navCtrl },
        {
          provide: AuthService,
          useValue: { currentUser: () => VIEWER },
        },
        {
          provide: CommentsApiService,
          useValue: jasmine.createSpyObj('CommentsApiService', [
            'create',
            'reply',
            'getRoots',
            'getReplies',
            'remove',
          ]),
        },
        {
          provide: PostsApiService,
          useValue: jasmine.createSpyObj('PostsApiService', {
            getHashtagSuggestions: of({ items: [] }),
          }),
        },
        {
          provide: ProfileApiService,
          useValue: jasmine.createSpyObj('ProfileApiService', {
            suggestUsernames: of({ items: [] }),
          }),
        },
        {
          provide: ErrorFacade,
          useValue: jasmine.createSpyObj('ErrorFacade', ['handle', 'getMessage']),
        },
        {
          provide: LoggerService,
          useValue: jasmine.createSpyObj('LoggerService', [
            'error',
            'warn',
            'info',
            'debug',
          ]),
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CommentThreadPage);
    fixture.detectChanges();
  }));

  it('renders the conversation headed by the comment carried in navigation state', () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.textContent).toContain('Comment r1');

    const child = fixture.debugElement.query(
      (d) => d.componentInstance instanceof PostCommentsComponent
    );
    const comments = child?.componentInstance as PostCommentsComponent;
    expect(comments.threadRoot()?.id).toBe('r1');
  });

  it('goes back through NavController when the header back control is tapped', () => {
    const back = (fixture.nativeElement as HTMLElement).querySelector(
      '.back-header__back-icon'
    ) as HTMLElement;
    back.click();

    expect(navCtrl.back).toHaveBeenCalled();
  });

  it('asks to open the post when the navigation state is missing', () => {
    router.getCurrentNavigation.and.returnValue(null);

    const fresh = TestBed.createComponent(CommentThreadPage);
    fresh.detectChanges();

    const host = fresh.nativeElement as HTMLElement;
    expect(host.textContent).toContain(
      'Open the post to view this conversation.'
    );
  });
});
