import { describe, expect, it } from 'vitest';
import {
  sanitizePostMedia,
  sanitizeStoryMedia,
  verifySignedMediaUrl,
} from './mediaHelper.js';

const recordId = '507f1f77bcf86cd799439011';

function mediaUrlParts(url) {
  const parsed = new URL(url, 'https://msgione.test');
  return {
    pathname: parsed.pathname,
    expiresAt: Number(parsed.searchParams.get('expires')),
    signature: parsed.searchParams.get('signature'),
  };
}

describe('signed media URLs', () => {
  it('replaces embedded post images with verifiable media URLs', () => {
    const post = sanitizePostMedia({
      _id: recordId,
      media: [{ url: 'data:image/webp;base64,AAAA', type: 'image' }],
    });
    const media = mediaUrlParts(post.media[0].url);

    expect(post.media[0].url).not.toContain('base64');
    expect(media.pathname).toBe(`/api/media/post/${recordId}/0`);
    expect(verifySignedMediaUrl('post', recordId, 0, media.expiresAt, media.signature)).toBe(true);
    expect(verifySignedMediaUrl('post', recordId, 1, media.expiresAt, media.signature)).toBe(false);
  });

  it('signs story media and preserves already hosted images', () => {
    const story = sanitizeStoryMedia({
      _id: recordId,
      mediaUrl: 'data:image/jpeg;base64,AAAA',
    });
    const media = mediaUrlParts(story.mediaUrl);

    expect(media.pathname).toBe(`/api/media/story/${recordId}/0`);
    expect(verifySignedMediaUrl('story', recordId, 0, media.expiresAt, media.signature)).toBe(true);
    expect(sanitizePostMedia({
      _id: recordId,
      media: [{ url: 'https://cdn.example.test/photo.webp', type: 'image' }],
    }).media[0].url).toBe('https://cdn.example.test/photo.webp');
  });

  it('rejects expired or tampered signatures', () => {
    const post = sanitizePostMedia({
      _id: recordId,
      media: [{ url: 'data:image/webp;base64,AAAA', type: 'image' }],
    });
    const media = mediaUrlParts(post.media[0].url);

    expect(verifySignedMediaUrl('post', recordId, 0, media.expiresAt - 100000, media.signature)).toBe(false);
    expect(verifySignedMediaUrl('post', recordId, 0, media.expiresAt, `${media.signature}0`)).toBe(false);
  });
});
