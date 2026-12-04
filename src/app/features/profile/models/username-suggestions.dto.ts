/**
 * `GET /api/v1/users/suggest?q=` — prefix matches of active usernames, used
 * while composing a Mention. Items share the embedded author block shape.
 */
export interface UsernameSuggestionDto {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
}

export interface UsernameSuggestionsResponseDto {
  items: UsernameSuggestionDto[];
}
