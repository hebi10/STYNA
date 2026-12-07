import { buildDemoProductReviews } from './demoProductReviews';

const demoProduct = { id: 'style-now-winter-12', name: '레더 첼시부츠', category: 'shoes' };

describe('buildDemoProductReviews', () => {
  it('keeps local reviews stable, distinct, and separate from purchase records', () => {
    const result = buildDemoProductReviews(demoProduct);

    expect(buildDemoProductReviews(demoProduct)).toEqual(result);
    expect(result.reviews.length).toBeGreaterThanOrEqual(15);
    expect(result.reviews.length).toBeLessThanOrEqual(20);
    expect(new Set(result.reviews.map(({ id }) => id)).size).toBe(result.reviews.length);
    expect(new Set(result.reviews.map(({ userName }) => userName)).size).toBe(result.reviews.length);
    expect(new Set(result.reviews.map(({ title }) => title)).size).toBe(result.reviews.length);

    for (const review of result.reviews) {
      expect(review).toMatchObject({
        productId: demoProduct.id,
        userId: expect.stringContaining(`demo-reviewer:${demoProduct.id}:`),
        verifiedPurchase: false,
        images: [],
      });
      expect(review.userName.trim()).not.toBe('');
      expect(`${review.userName} ${review.title} ${review.content}`).not.toMatch(/데모|시연용/);
      expect(review.orderId).toBeUndefined();
      expect(review.content.trim()).not.toBe('');
      expect(review.createdAt.getTime()).toBeLessThanOrEqual(Date.UTC(2026, 11, 7));
    }
  });

  it('builds the summary from the generated rows', () => {
    const { reviews, summary } = buildDemoProductReviews(demoProduct);
    const count = reviews.length;

    expect(summary.totalReviews).toBe(count);
    expect(summary.averageRating).toBe(
      Math.round(reviews.reduce((total, review) => total + review.rating, 0) / count * 10) / 10,
    );
    expect(summary.recommendationRate).toBe(
      Math.round(reviews.filter((review) => review.isRecommended).length / count * 100),
    );
    expect(Object.entries(summary.ratingDistribution).every(([rating, total]) => (
      reviews.filter((review) => review.rating === Number(rating)).length === total
    ))).toBe(true);
  });

  it('varies the product details and number of reviews', () => {
    const shoes = buildDemoProductReviews(demoProduct).reviews;
    const bag = buildDemoProductReviews({ ...demoProduct, name: '패딩 토트백', category: 'bags' }).reviews;

    expect(shoes.map(({ content }) => content).join(' ')).toMatch(/발목|밑창/);
    expect(bag.map(({ content }) => content).join(' ')).toMatch(/손잡이|가방/);
    expect(shoes.map(({ title }) => title).join(' ')).toMatch(/앞코|발볼|밑창/);
    expect(bag.map(({ title }) => title).join(' ')).toMatch(/가방|손잡이/);
    expect(shoes.some(({ content }) => content.length < 40)).toBe(true);
    expect(shoes.some(({ content }) => content.length > 50)).toBe(true);
    expect(new Set(Array.from({ length: 18 }, (_, index) => (
      buildDemoProductReviews({ ...demoProduct, id: `sample-${index}` }).reviews.length
    ))).size).toBe(6);
  });
});
