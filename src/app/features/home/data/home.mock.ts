import { UserStory } from '../components/story-list/story-list.component';

/**
 * Mock data for features the backend does not expose yet (stories).
 * The Home Feed reads from the API; only stories remain local in v1.
 */

export const MOCK_USERS_STORIES: UserStory[] = [
  {
    id: '1',
    userProfilePic: '../../../../assets/images/users/user1.png',
    storySeen: false,
    userName: 'ShreeTest',
  },
  {
    id: '2',
    userProfilePic: '../../../../assets/images/users/user2.png',
    storySeen: false,
    userName: 'Alicia',
  },
  {
    id: '3',
    userProfilePic: '../../../../assets/images/users/user3.png',
    storySeen: false,
    userName: 'Denny',
  },
];
