import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { noAuthGuard } from './core/guards/no-auth.guard';
import { onboardingSeenGuard } from './core/guards/onboarding-seen.guard';
import { pendingEditGuard } from './core/guards/pending-edit.guard';
import { SETTINGS_ROUTES } from './features/settings/settings.routes';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'onboarding',
    pathMatch: 'full',
  },

  {
    path: 'onboarding',
    canMatch: [onboardingSeenGuard],
    loadChildren: () =>
      import('./features/onboarding/onboarding.routes').then(
        (m) => m.ONBOARDING_ROUTES
      ),
  },
  {
    path: 'auth',
    canMatch: [noAuthGuard],
    loadChildren: () =>
      import('./features/auth/auth.routes').then((m) => m.AUTH_ROUTES),
  },
  {
    path: 'tabs',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./layout/tabs/tabs.page').then((m) => m.TabsPage),
    children: [
      {
        path: 'home',
        loadChildren: () =>
          import('./features/home/home.routes').then((m) => m.HOME_ROUTES),
      },
      {
        path: 'notifications',
        loadChildren: () =>
          import('./features/notifications/notifications.routes').then(
            (m) => m.NOTIFICATIONS_ROUTES
          ),
      },
      {
        path: 'create-post',
        loadComponent: () =>
          import('./features/posts/pages/composer/composer.page').then(
            (m) => m.ComposerPage
          ),
      },
      {
        path: 'message',
        loadChildren: () =>
          import('./features/message/message.routes').then(
            (m) => m.MESSAGE_ROUTES
          ),
      },
      {
        path: 'profile',
        loadChildren: () =>
          import('./features/profile/profile.routes').then(
            (m) => m.PROFILE_ROUTES
          ),
      },
      {
        path: '',
        redirectTo: 'home',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: 'search',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/search/search.page').then((m) => m.SearchPage),
  },
  {
    path: 'search-detail',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/search-detail/search-detail.page').then(
        (m) => m.SearchDetailPage
      ),
  },
  {
    path: 'create-story',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/create-story/create-story.page').then(
        (m) => m.CreateStoryPage
      ),
  },
  {
    path: 'story1',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/story1/story1.page').then((m) => m.Story1Page),
  },
  {
    path: 'open-story',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/open-story/open-story.page').then(
        (m) => m.OpenStoryPage
      ),
  },
  {
    path: 'user-profile/:username',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./features/profile/pages/user-profile/user-profile.page').then(
        (m) => m.UserProfilePage
      ),
  },
  {
    path: 'followers/:userId',
    canMatch: [authGuard],
    data: { mode: 'followers' },
    loadComponent: () =>
      import('./features/profile/pages/follow-list/follow-list.page').then(
        (m) => m.FollowListPage
      ),
  },
  {
    path: 'followings/:userId',
    canMatch: [authGuard],
    data: { mode: 'followings' },
    loadComponent: () =>
      import('./features/profile/pages/follow-list/follow-list.page').then(
        (m) => m.FollowListPage
      ),
  },
  {
    path: 'suggestions',
    canMatch: [authGuard],
    data: { mode: 'suggestions' },
    loadComponent: () =>
      import('./features/profile/pages/follow-list/follow-list.page').then(
        (m) => m.FollowListPage
      ),
  },
  {
    path: 'user-posts',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/user-posts/user-posts.page').then(
        (m) => m.UserPostsPage
      ),
  },
  {
    path: 'videos',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/videos/videos.page').then((m) => m.VideosPage),
  },
  {
    path: 'post-detail/:id',
    canMatch: [authGuard],
    canDeactivate: [pendingEditGuard],
    loadComponent: () =>
      import('./features/posts/pages/post-detail/post-detail.page').then(
        (m) => m.PostDetailPage
      ),
  },
  {
    path: 'comment-thread/:postId/:commentId',
    canMatch: [authGuard],
    loadComponent: () =>
      import(
        './features/posts/pages/comment-thread/comment-thread.page'
      ).then((m) => m.CommentThreadPage),
  },
  {
    path: 'hashtag/:tag',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./features/hashtags/pages/hashtag-feed/hashtag-feed.page').then(
        (m) => m.HashtagFeedPage
      ),
  },
  {
    path: 'follow-requests',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./features/profile/pages/follow-requests/follow-requests.page').then(
        (m) => m.FollowRequestsPage
      ),
  },
  {
    path: 'chat',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/chat/chat.page').then((m) => m.ChatPage),
  },
  {
    path: 'video-call',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/video-call/video-call.page').then(
        (m) => m.VideoCallPage
      ),
  },
  {
    path: 'call',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/call/call.page').then((m) => m.CallPage),
  },
  {
    path: 'search-chat',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/search-chat/search-chat.page').then(
        (m) => m.SearchChatPage
      ),
  },
  {
    path: 'edit-profile',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./features/profile/pages/edit-profile/edit-profile.page').then(
        (m) => m.EditProfilePage
      ),
  },
  {
    path: 'user-activity',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/user-activity/user-activity.page').then(
        (m) => m.UserActivityPage
      ),
  },
  {
    path: 'account-privacy',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/account-privacy/account-privacy.page').then(
        (m) => m.AccountPrivacyPage
      ),
  },
  {
    path: 'settings',
    canMatch: [authGuard],
    loadChildren: () =>
      import('./features/settings/settings.routes').then((m) => m.SETTINGS_ROUTES),
  },
  {
    path: 'block-accounts',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/block-accounts/block-accounts.page').then(
        (m) => m.BlockAccountsPage
      ),
  },
  {
    path: 'link-accounts',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/link-accounts/link-accounts.page').then(
        (m) => m.LinkAccountsPage
      ),
  },
  {
    path: 'about',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/about/about.page').then((m) => m.AboutPage),
  },
  {
    path: 'help',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/help/help.page').then((m) => m.HelpPage),
  },
  {
    path: 'help-detail/:title',
    canMatch: [authGuard],
    loadComponent: () =>
      import('./screens/help-detail/help-detail.page').then(
        (m) => m.HelpDetailPage
      ),
  },
];
