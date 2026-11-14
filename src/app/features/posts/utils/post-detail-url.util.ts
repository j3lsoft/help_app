/**
 * Deep link to a Post detail: optionally pins the media carousel to the image
 * the user tapped in the list (`?image=N`) and optionally targets the inline
 * comments section (`?comments=1`, set by the card's comment button). Absent
 * values stay out of the URL.
 */
export function buildPostDetailUrl(
  postId: string,
  imageIndex?: number,
  target?: 'comments',
): string {
  if (!postId) {
    return 'post-detail/';
  }
  const params: string[] = [];
  if (imageIndex && imageIndex > 0) {
    params.push(`image=${imageIndex}`);
  }
  if (target === 'comments') {
    params.push('comments=1');
  }
  return params.length > 0
    ? `post-detail/${postId}?${params.join('&')}`
    : `post-detail/${postId}`;
}
