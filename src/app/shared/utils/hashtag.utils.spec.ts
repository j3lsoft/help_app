import {
  HASHTAG_LIMIT,
  completeHashtag,
  countHashtags,
  currentHashtagQuery,
  extractHashtags,
  splitHashtagSegments,
} from './hashtag.utils';

describe('hashtag.utils', () => {
  it('should extract lowercased, deduped hashtags capped at the backend limit', () => {
    const content = 'trip #Travel #travel #café #niño_2 ok';
    expect(extractHashtags(content)).toEqual(['travel', 'café', 'niño_2']);
  });

  it('should cap extracted hashtags like the backend', () => {
    const content = Array.from({ length: 12 }, (_, i) => `#tag${i}`).join(' ');
    expect(extractHashtags(content).length).toBe(HASHTAG_LIMIT);
  });

  it('should count unique hashtags without the cap', () => {
    const content = `${Array.from({ length: 12 }, (_, i) => `#tag${i}`).join(' ')} #tag0`;
    expect(countHashtags(content)).toBe(12);
  });

  it('should split text into plain and hashtag segments', () => {
    expect(splitHashtagSegments('a #one b #two')).toEqual([
      { text: 'a ' },
      { text: '#one', hashtag: 'one' },
      { text: ' b ' },
      { text: '#two', hashtag: 'two' },
    ]);
  });

  it('should return a single plain segment when there are no hashtags', () => {
    expect(splitHashtagSegments('plain text')).toEqual([{ text: 'plain text' }]);
  });

  const at = (text: string, caret: number = text.length) => ({ text, caret });

  it('should read the trailing partial hashtag being typed', () => {
    expect(currentHashtagQuery(at('hello #trav'))).toBe('trav');
    expect(currentHashtagQuery(at('hello #'))).toBe('');
    expect(currentHashtagQuery(at('hello #tag done'))).toBeNull();
  });

  it('should complete the trailing partial hashtag with a space', () => {
    expect(completeHashtag(at('hello #trav'), 'travel')).toEqual({
      text: 'hello #travel ',
      caret: 14,
    });
  });

  it('should read the partial hashtag at the caret, not only at the end', () => {
    expect(currentHashtagQuery(at('hola #tra mundo', 9))).toBe('tra');
    expect(currentHashtagQuery(at('hola #tra mundo'))).toBeNull();
    expect(currentHashtagQuery(at('hola #done #par', 15))).toBe('par');
  });

  it('should complete a partial hashtag at the caret keeping the trailing text', () => {
    expect(completeHashtag(at('hola #tra mundo', 9), 'travel')).toEqual({
      text: 'hola #travel mundo',
      caret: 12,
    });
    expect(completeHashtag(at('hola #trav'), 'travel')).toEqual({
      text: 'hola #travel ',
      caret: 13,
    });
  });
});
