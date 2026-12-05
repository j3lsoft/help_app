import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideIonicAngular } from '@ionic/angular/standalone';
import { of } from 'rxjs';
import { ErrorFacade } from '@core/errors/facades/error.facade';
import { FollowUserDto } from '../../models/follow.dto';
import { FollowService } from '../../services/follow.service';
import { RelationshipService } from '../../services/relationship.service';
import { FollowListPage } from './follow-list.page';

const SUGGESTION: FollowUserDto = {
  id: 'u2',
  username: 'alice',
  displayName: 'Alice Sierra',
  avatarUrl: 'alice.png',
  isFollow: false,
  followsYou: false,
  bio: null,
};

describe('FollowListPage', () => {
  let component: FollowListPage;
  let fixture: ComponentFixture<FollowListPage>;
  let followService: FollowService;

  function configureTestBed(mode: string, userId?: string) {
    const loadSuggestions = jasmine
      .createSpy('loadSuggestions')
      .and.returnValue(of(undefined));
    const loadFollowers = jasmine
      .createSpy('loadFollowers')
      .and.returnValue(of(undefined));
    const loadFollowings = jasmine
      .createSpy('loadFollowings')
      .and.returnValue(of(undefined));

    followService = {
      suggestions: signal<FollowUserDto[]>([SUGGESTION]),
      suggestionsLoading: signal(false),
      suggestionsError: signal(null),
      hasMoreSuggestions: signal(false),
      followers: signal<FollowUserDto[]>([]),
      followersLoading: signal(false),
      followersError: signal(null),
      hasMoreFollowers: signal(false),
      followings: signal<FollowUserDto[]>([]),
      followingsLoading: signal(false),
      followingsError: signal(null),
      hasMoreFollowings: signal(false),
      loadSuggestions,
      loadFollowers,
      loadFollowings,
    } as unknown as FollowService;

    TestBed.configureTestingModule({
      imports: [FollowListPage],
      providers: [
        provideRouter([]),
        provideIonicAngular(),
        { provide: FollowService, useValue: followService },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap(userId ? { userId } : {})),
            data: of({ mode }),
          },
        },
        {
          provide: RelationshipService,
          useValue: {
            relationship: () => signal({ isFollowing: false, isToggling: false }),
            toggle: () => of(undefined),
          },
        },
        {
          provide: ErrorFacade,
          useValue: jasmine.createSpyObj('ErrorFacade', ['handle', 'getMessage']),
        },
      ],
    });

    fixture = TestBed.createComponent(FollowListPage);
    component = fixture.componentInstance;
  }

  it('loads suggestions without a userId and renders them', () => {
    configureTestBed('suggestions');
    component.ionViewWillEnter();
    fixture.detectChanges();

    expect(followService.loadSuggestions).toHaveBeenCalledWith(true);
    expect(followService.loadFollowers).not.toHaveBeenCalled();
    expect(component.pageTitle()).toBe('Suggestions for you');
    expect(component.items()).toEqual([SUGGESTION]);
    expect(component.hasMore()).toBeFalse();
  });

  it('keeps requiring a userId for the followers mode', () => {
    configureTestBed('followers', 'u1');
    component.ionViewWillEnter();
    fixture.detectChanges();

    expect(followService.loadFollowers).toHaveBeenCalledWith('u1', true);
    expect(followService.loadSuggestions).not.toHaveBeenCalled();
    expect(component.pageTitle()).toBe('Followers');
  });
});
