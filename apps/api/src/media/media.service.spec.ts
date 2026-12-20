import { MediaService } from './media.module';

describe('MediaService security validation', () => {
  const media = new MediaService();
  const userId = '11111111-1111-4111-8111-111111111111';

  it('accepts valid scoped object keys', () => {
    expect(
      media.validateScopedObjectKey(
        `public/products/${userId}/22222222-2222-4222-8222-222222222222.jpg`,
        `public/products/${userId}`,
      ),
    ).toBe(true);
    expect(
      media.validateScopedObjectKey(
        `private/receipts/${userId}/receipt-1.webp`,
        `private/receipts/${userId}`,
      ),
    ).toBe(true);
  });

  it('rejects path traversal, wrong scopes, and non-image extensions', () => {
    expect(
      media.validateScopedObjectKey(
        `public/products/${userId}/../other/file.jpg`,
        `public/products/${userId}`,
      ),
    ).toBe(false);
    expect(
      media.validateScopedObjectKey(
        `public/products/other-user/file.jpg`,
        `public/products/${userId}`,
      ),
    ).toBe(false);
    expect(
      media.validateScopedObjectKey(
        `public/products/${userId}/payload.svg`,
        `public/products/${userId}`,
      ),
    ).toBe(false);
  });

  it('blocks arbitrary external URLs and private keys in getPublicUrl', () => {
    expect(media.getPublicUrl('https://evil.example.com/tracker.png')).toBeNull();
    expect(media.getPublicUrl('private/receipts/u/doc.jpg')).toBeNull();
    expect(media.getPublicUrl('public/stalls/u/../secret.jpg')).toBeNull();
    expect(media.getPublicUrl('public/stalls/u/avatar/img.jpg')).toContain('/public/stalls/u/avatar/img.jpg');
  });
});
