# Help App — Domain Context

Social app (Ionic + Angular) where authenticated users publish posts with images and text, follow other users, and see a feed.

## Language

**Post**:
A publication created by an author. It consists of optional textual content and an ordered list of attached media.
_Avoid_: loose "publication", "user post"

**Content**:
The post's text. Optional when the post has media.
_Avoid_: caption, description, body

**Caption**:
UI-inherited term for Content. Use only in interface copy; in code and API it is `content`.

**MediaFile**:
A file (image in v1) uploaded by a user to the media system. It has an owner; a Post can only reference MediaFiles owned by its author.
_Avoid_: photo, file, attachment

**MediaIds**:
Ordered references to the MediaFiles attached to a Post. The order defines position within the post.

**Author**:
The user who created a Post, Comment or Reply, embedded as an author block (`id`, `username`, `displayName`, `avatarUrl`) in the post, feed item or comment response — resolved at read time, never part of the content itself. An empty block renders an honest placeholder instead of a name.
_Avoid_: writer, poster, CommentAuthor

**Hashtag**:
A token starting with `#` inside the Content, extracted by the backend at write time (lowercased, at most 10 per Post) and read back as the Post's `hashtags`. Rendered inline as a tappable token that opens the hashtag page; the composer autocompletes tags while typing. It is not its own entity beyond that listing.
_Avoid_: tag, label

**Mention**:
A reference inside Content from an `@`-prefixed Username to an existing active user, resolved when the content is written. The text stays exactly as authored even if that user renames; a malformed handle, an unknown username, an email local part or a removed account stays plain text.
_Avoid_: handle, at-tag, loose "mención"

**Feed**:
Server-ranked list of Posts shown on Home, read from `GET /api/v1/feed`: published Posts from the Viewer and followed users, plus recent Posts from second-degree connections, ordered by UTC day with direct-network Posts before affinity candidates, cursor-paginated. Like totals, the Viewer's save flag and the visible comment total travel embedded (`likeCount`, `hasLiked`, `hasSaved`, `commentCount`); session mutations (delete, edit, like, save, create) propagate across lists through `FeedService`'s mutation log (see `docs/adr/0004` and `docs/adr/0005`).
_Avoid_: timeline, wall, chronological feed, "Home Feed" (endpoint/route name only)

### Engagement

**Like**:
The Viewer's appreciation of a `published` Post, persisted through `POST`/`DELETE /api/v1/posts/{postId}/like` (both idempotent). Every read embeds the engagement per Post: `hasLiked` (whether the Viewer liked it) and `likeCount` (running total). In the UI it is the filled heart. Any counter the source does not expose stays hidden — no zero is invented (see `docs/adr/0004`).
_Avoid_: heart, fav, loose "me gusta"

**Unlike**:
Reversal of a Like on the same Post. The `DELETE` answers 204 with no counter, so the projected total after an Unlike is the client-trusted decrement until the next authoritative read conciliates it (see `docs/adr/0005`).
_Avoid_: loose remove like, discount

**Save**:
The Viewer's private bookmark of a `published` Post, persisted through `POST`/`DELETE /api/v1/posts/{postId}/save` (both idempotent). Every read embeds the state per Post as `hasSaved`. Saves are private by scope decision: only the Viewer's own mark exists, no save count travels on any contract and no save counter is rendered — the UI is the filled bookmark. In the UI it is the toggle behind the bookmark button; both endpoints answer under the same optimistic toggle pattern as Like (see `docs/adr/0005`). Naming note: the read contract (DTO) uses `hasSaved`; the unified `Post` view model deliberately names the field `postSaved` (see `docs/adr/0004`) — both names refer to the same state.
_Avoid_: bookmark (as a noun for the feature), favorite, keep, loose "guardado"

**Unsave**:
Reversal of a Save on the same Post. The `DELETE` answers 204 with no body, so the projected flag after an Unsave stands until the next authoritative read (same optimistic pattern as Unlike).
_Avoid_: loose remove save

**Comment**:
An immutable, authored written response to a `published` Post, persisted through `POST /api/v1/posts/{postId}/comments` and read back with an embedded author block and `replyCount` (see Reply). The author may withdraw it (`DELETE /api/v1/comments/{commentId}`, author-only); withdrawn comments become Tombstones when they carry surviving replies. Reads travel as a lazy tree: a Post's roots newest-first, each comment's replies oldest-first, one level per request. Every Post read embeds `commentCount`, the total of visible comments (Tombstones excluded); when a read carries no count, the counter stays hidden — no zero is invented (see `docs/adr/0004`).
_Avoid_: loose feedback, response, chat message

**Reply**:
A Comment whose parent is another Comment, written through `POST /api/v1/comments/{commentId}/replies` at any depth: the Post is inherited from the parent, never carried in the path. A thread is read as a conversation, so replies are ordered oldest-first while a Post's roots are newest-first. Answering a Tombstone is rejected with 422.
_Avoid_: answer, loose response, nested comment

**Tombstone**:
The placeholder left where a Comment with surviving descendants was withdrawn (by its author or a soft-deleted account): no body, no author, not counted in the Post's `commentCount`, and never replyable. Deliberately different from the `replyCount` it appears in: `replyCount` is a navigation affordance counting the direct replies a comment carries, Tombstones included, while `commentCount` counts only visible comments — a "42 comments" label can never be satisfied by placeholders. When the last live descendant goes, the chain is pruned upward (see the backend's ADR 0028).
_Avoid_: removed comment, deleted comment, ghost

**Thread view**:
The full-screen screen a Comment's reply affordance opens when its conversation runs deeper than the inline render: the Comment heads the page and every direct reply renders beneath it at once — all cursor pages load on open, nothing hides behind an affordance — while a reply that has replies of its own opens a further Thread view, so the reply tree lives in the navigation stack, not in indent depth. It is a navigation view of the lazy tree, not a new read model: it reads through the same `GET /api/v1/comments/{commentId}/replies` cursor and is headed by the Comment carried in navigation state.
_Avoid_: conversation page, comment detail, nested screen

**LikedPosts**:
Private list of Posts the Viewer liked (`GET /api/v1/me/likes`), cursor-paginated, ordered from the most recently liked (`likedAt`). It only renders on the Viewer's own profile; another user's profile has no Likes tab. An Unlike from the list itself removes the item immediately (its `hasLiked` flag goes `false`); a failed request rolls the removal back, and a later Like from another list shows it again without a refresh.
_Avoid_: likes feed, my likes, public likes list

**SavedPosts**:
Private list of Posts the Viewer saved (`GET /api/v1/me/saves`), cursor-paginated, ordered from the most recently saved (`savedAt`). It only renders on the Viewer's own profile, private like LikedPosts. An Unsave from the list itself removes the item immediately (its `postSaved` flag goes `false`); a failed request rolls the removal back.
_Avoid_: saved feed, my saves, bookmarks list

**Post status**:
Post state: `published`, `draft` or `scheduled`. In v1 the app only creates `published`; the others exist in the API but are not creatable from the app.

### Post creation

**Composer**:
The single screen where an Author composes a Post: picks media, applies Filter and Edits, and writes Content, all in one place. Successor of the multi-step creation pages.
_Avoid_: wizard, create-post flow, multi-step flow

**Composer draft**:
The unpublished Post being composed in the Composer: its Content and attached MediaItems, kept locally so an interruption does not lose the work. It belongs to the Viewer's session (cleared at logout, see `docs/adr/0012`) and is consumed by publishing or by discarding it.
_Avoid_: unsaved post, temp post

### Post creation with image

**Filter**:
Named visual preset (Normal, Gingham, Lark...) that maps to a single CSS `filter` string. It is exclusive: only one Filter is active at a time per selected image. If Edits are active, the Filter is the base they compose on.
_Avoid_: effect, preset, loose CSS filter

**Edit**:
Parametric adjustment that composes on top of the Filter. In v1 the Edits with real functionality are `Brightness`, `Contrast`, `Blur` (continuous via slider) and `Rotate` (discrete in 90° steps). `Adjust`, `Curves`, `Crop` and `Perspective` are not part of the Composer UI in v1; they remain a v2 possibility.
_Avoid_: filter, generic adjustment, effect

**Effective Filter**:
Composition `Filter + Edits (brightness/contrast/blur)` expressed as a CSS string applied in preview (`[style.filter]`) and baked into the bitmap via canvas before upload.
_Avoid_: computed filter, final filter

**Effective Transform**:
Geometric transformation of the `Rotate` Edit (and future `Crop`) expressed as a CSS `transform` in preview and as a canvas operation (`rotate`/`translate`) during baking.
_Avoid_: rotation, loose CSS transform

**BakedImage**:
Optimized image file resulting from drawing the original image on canvas applying `Effective Filter` and `Effective Transform`, rescaled to `POST_IMAGE_MAX_DIMENSION` (≤2048) and with EXIF stripped. Differentiated format: photo → JPEG q≈0.85, screenshot/illustration → WebP q≈0.88, alpha → WebP q≈0.88 with alpha (PNG fallback). It is what is uploaded to storage and what the feed sees: what is previewed is what is published.
_Avoid_: processed image, filtered image, loose jpeg, loose webp

**Optimized BakedImage**:
BakedImage that meets the optimization budget: long side ≤2048, photo JPEG q≈0.85 / screenshot WebP q≈0.88 / alpha WebP q≈0.88 (PNG fallback), no retry if ≤2MB, if >2MB retried at q≈0.80→0.75. The concrete format travels in `MediaFile.mimeType`.
_Avoid_: compressed image, optimized jpeg

### Post carousel (v1 images-only)

**MediaItem**:
Generic visual piece inside a Carousel. In v1 only ImageItem exists.
_Avoid_: media, item, loose attachment

**ImageItem**:
Image MediaItem with its own Filter and Edits that bakes to its own Optimized BakedImage.
_Avoid_: image, photo, filtered image

**Carousel**:
Ordered list of MediaItems in a Post that maps to ordered MediaIds. In v1 holds images only, up to 5; it may be empty for a text-only Post.
_Avoid_: album, gallery, slider

**VideoItem**:
Video MediaItem with duration, Poster, trim, muted and rotate. Reserved for v2; does not exist in v1.
_Avoid_: video, clip, movie

**Poster**:
Optimized preview image derived from a VideoItem. Reserved for v2 with VideoItem.
_Avoid_: thumbnail, cover, preview image

### Post media viewing

**Lightbox**:
Fullscreen overlay that presents the images of one Post, opening at the image the card was showing and swiping only within that Post. It is opened from the media's explicit expand button, not from a media tap (see `docs/adr/0007`).
_Avoid_: image viewer, gallery, modal

**Media Grid**:
Profile tab that presents every image of a user's Profile Posts as a single flattened list. Its Lightbox browses that flattened list, unlike the per-Post Lightbox.
_Avoid_: gallery, photos tab

### Profile and Social

**Username**:
Unique user handle with implicit `@`. Stable identifier for routes (`/user-profile/:username`).
_Avoid_: loose handle, user, nick

**UsernameSuggestions**:
The prefix-matched usernames offered while composing a Mention; autocomplete by prefix, not a search over profiles.
_Avoid_: user search, user lookup

**DisplayName**:
Visible user name. Mutable, not unique.
_Avoid_: name, full name

**Avatar**:
A MediaFile image used as the profile picture. May be `null`.
_Avoid_: profileImage, photo (avatarUrl is only a DTO field)

**Bio**:
Short free-text profile description. Optional, max ~150 characters. Never includes `birthDate`.
_Avoid_: description, about, biography

**Website**:
Optional profile URL. Stored normalized and displayed without protocol.
_Avoid_: link, web, loose url

**BirthDate**:
User birth date. Private data only for `edit-profile`; never shown on any profile.
_Avoid_: birthday, DOB in public UI

**AuthUser**:
Minimal view of the authenticated user cached in `AuthService` (`id, email, username, displayName, avatarUrl`). No `bio/website/birthDate`.
_Avoid_: generic currentUser, user, loose me

**Me (My Profile)**:
Full view of the authenticated user (`MeResponseDto`) obtained via `GET /me`. Source of truth for `edit-profile`.
_Avoid_: loose my profile, ambiguous currentProfile

**PublicProfile**:
Public view of another user by `username` (`GET /api/v1/users/{username}/profile`). Exposes `bio/website/avatar` + `relationship`.
_Avoid_: generic user profile, other user

**Viewer**:
The authenticated user in their relation to a visited profile: the subject of `Relationship` and `SocialCounts`. Not to be confused with the Lightbox. The Viewer's session ends at logout (explicit, conclusive-401 or password reset — all funnel through `AuthService.logout`); the stores scoped to it (`FeedService`'s mutation log, `CommentsStore`, the Composer draft) register in the `SESSION_SCOPED_STORES` seam so no logout path can forget one (see `docs/adr/0012`).
_Avoid_: current user, me (see AuthUser / Me)

**Relationship**:
Social state between the Viewer and the visited profile: `isFollowing` (whether you follow them) and `followsYou` (whether they follow you). Binary in v1; `requested` does not exist.
_Avoid_: followState, friendship, loose isFollow

**SocialCounts**:
Derived counters `followerCount` and `followingCount` obtained from `SocialState`. In v1 all accounts are public.
_Avoid_: loose followers/followings number, counts

**Profile Posts**:
The user's posts listed by `GET /api/v1/users/{userId}/posts`, paginated by an opaque cursor `{createdAt, id}` with `limit=20`, ordered by `createdAt DESC`, and responding `{items, nextCursor, total?}` with enriched media (`publicUrl`). `total` is only present when requested via `IncludeTotal opt-in`. The UI `postsCount` is `total ?? loaded items`. In v1 there is only `All`; there is no `Videos` nor `Tagged` — they are placeholders without an API contract. Independent data source from the Home Feed, but session mutations are kept in sync through `FeedService` (see `docs/adr/0004`).
_Avoid_: gallery, videos, tagged posts, profile feed

**IncludeTotal opt-in**:
Query flag `includeTotal=true` that asks the backend to run the extra COUNT query and include `total` in a paginated response. Profile Posts always requests it to render the real `postsCount`; followers/following/suggestions omit it (default `false`) because no UI needs that total — `SocialCounts` comes from `SocialState` instead.
_Avoid_: withTotal, loose total flag

**UserPosts**:
Canonical name of the endpoint that serves Profile Posts (`UserPostsController_getUserPosts_v1`). Same meaning as Profile Posts; use one term in code and the other in route/operation names consistently.
_Avoid_: loose userPosts vs profilePosts mix

**Posts List**:
The single module behind every paginated list of Posts on a profile: Profile Posts, LikedPosts and SavedPosts. It accumulates pages behind an opaque cursor, applies the 422 reset-and-retry policy, and projects every item through the session mutation log (tombstones, caption patches, engagement overlay, session-created Posts), so each list reacts to mutations made anywhere in the app. Pages only see projected view models and never touch DTOs, overrides internals or the projection. Refresh on re-entry (stale-while-revalidate) stays the reconciliation with the server (see `docs/adr/0006`); the log itself stays in `FeedService` (see `docs/adr/0004`).
_Avoid_: loaders (as three separate objects), feed projection, per-tab list service

**Private Account**:
An account that requires approval to view posts. Does not exist in v1: all accounts are public by scope decision.
_Avoid_: private profile, locked account in v1

**Story on Avatar**:
Indicator ring of an active story around the avatar. Does not exist in v1; `storyAvailable` stays `false` with no UI.
_Avoid_: story ring, story, bordered avatar

### Loading states

**Skeleton**:
Layout-shaped placeholder shown while a content region loads. It imitates the real structure of the region it replaces — same blocks, order and approximate dimensions — so the swap to real content does not shift the layout. Used for content regions (Profile header, Profile Posts, Media Grid).
_Avoid_: loader, placeholder, shimmer, spinner

**Spinner**:
Indeterminate progress indicator (`ion-spinner`) for a short, local pending operation (follow toggle, avatar upload, list loading). Never used for a content region that has a Skeleton.
_Avoid_: loader, loading indicator

**Data loader**:
The non-visual object that fetches and accumulates pages. The concept is embodied by the Posts List module. In this codebase "loader" alone always means this, never the Skeleton nor the Spinner.
_Avoid_: using "loader" for the Skeleton or Spinner

### Appearance

**ThemePreference**:
The user's chosen appearance: follow the device (`system`), or force `light` or `dark`. It is a local preference of the device, not of the account.
_Avoid_: theme, dark mode toggle, color scheme

**ResolvedTheme**:
The effective appearance (`light` or `dark`) obtained after resolving a `system` ThemePreference against the device setting. It is what the interface actually renders.
_Avoid_: current theme, active mode
