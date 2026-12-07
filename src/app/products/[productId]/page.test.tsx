import { render } from '@testing-library/react';
import { notFound } from 'next/navigation';
import { getCountFromServer, where } from 'firebase/firestore';
import { ProductService } from '@/shared/services/productService';
import type { Product } from '@/shared/types/product';
import ProductDetailClient from '../_components/ProductDetailClient';
import * as editorialStories from '../_components/productEditorialStories';
import ProductPage, { generateMetadata } from './page';

jest.mock('server-only', () => ({}), { virtual: true });

jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
}));

jest.mock('firebase/firestore', () => ({
  ...jest.requireActual('firebase/firestore'),
  collection: jest.fn(),
  getCountFromServer: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
}));

jest.mock('@/shared/libs/firebase/firebase', () => ({ db: {} }));

jest.mock('@/shared/services/productService', () => ({
  ProductService: { getPublicProductById: jest.fn() },
}));

jest.mock('../_components/ProductDetailClient', () => ({
  __esModule: true,
  default: jest.fn(({ product }: { product: Product }) => <div>{product.name}</div>),
}));

jest.mock('@/context/reviewProvider', () => ({
  ReviewProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

const product: Product = {
  id: 'linen-shirt',
  name: '린넨 <셔츠>',
  description: '가벼운 여름 셔츠',
  price: 39000,
  brand: 'STYNA',
  category: 'tops',
  images: ['https://example.com/linen.webp'],
  mainImage: 'https://example.com/linen.webp',
  sizes: [],
  colors: [],
  stock: 2,
  rating: 4.7,
  reviewCount: 8,
  isNew: false,
  isSale: false,
  tags: [],
  createdAt: new Date('2026-07-01T00:00:00.000Z'),
  updatedAt: new Date('2026-07-01T00:00:00.000Z'),
  status: 'active',
  details: { material: '', origin: '', manufacturer: '', precautions: '', sizes: {} },
};

const props = { params: Promise.resolve({ productId: product.id }) };

describe('product detail server boundary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(ProductService.getPublicProductById).mockResolvedValue(product);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('supplies labelled preview data only to the detail client for an empty development product', async () => {
    jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'development' });
    jest.mocked(ProductService.getPublicProductById).mockResolvedValue({ ...product, reviewCount: 0 });
    jest.mocked(getCountFromServer).mockResolvedValue({ data: () => ({ count: 0 }) } as Awaited<ReturnType<typeof getCountFromServer>>);

    const { container } = render(await ProductPage(props));

    expect(where).toHaveBeenCalledWith('productId', '==', product.id);
    const [detailProps] = jest.mocked(ProductDetailClient).mock.calls[0];
    expect(detailProps.demoReviews?.summary.totalReviews).toBeGreaterThanOrEqual(15);
    expect(detailProps.demoReviews?.summary.totalReviews).toBeLessThanOrEqual(20);
    expect(detailProps.product.reviewCount).toBe(0);
    const jsonLd = container.querySelector('script[type="application/ld+json"]');
    expect(JSON.parse(jsonLd?.textContent ?? '{}')).not.toHaveProperty('aggregateRating');
  });

  test('omits demo data in development when the actual count is nonzero or the count query fails', async () => {
    jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'development' });
    jest.mocked(ProductService.getPublicProductById).mockResolvedValue({ ...product, reviewCount: 0 });
    jest.mocked(getCountFromServer)
      .mockResolvedValueOnce({ data: () => ({ count: 2 }) } as Awaited<ReturnType<typeof getCountFromServer>>)
      .mockRejectedValueOnce(new Error('count query failed'));

    render(await ProductPage(props));
    render(await ProductPage(props));

    expect(getCountFromServer).toHaveBeenCalledTimes(2);
    for (const [detailProps] of jest.mocked(ProductDetailClient).mock.calls) {
      expect(detailProps.demoReviews).toBeUndefined();
    }
  });

  test('omits demo data and its count query in production', async () => {
    jest.replaceProperty(process, 'env', { ...process.env, NODE_ENV: 'production' });
    jest.mocked(ProductService.getPublicProductById).mockResolvedValue({ ...product, reviewCount: 0 });

    render(await ProductPage(props));

    expect(getCountFromServer).not.toHaveBeenCalled();
    const [detailProps] = jest.mocked(ProductDetailClient).mock.calls[0];
    expect(detailProps.demoReviews).toBeUndefined();
  });

  test('uses a canonical URL and the actual WebP MIME type', async () => {
    const metadata = await generateMetadata(props);

    expect(metadata.alternates?.canonical).toBe(
      'https://hebimall.web.app/products/linen-shirt/',
    );
    expect(metadata.openGraph).toEqual(expect.objectContaining({
      url: 'https://hebimall.web.app/products/linen-shirt/',
      images: [expect.objectContaining({ type: 'image/webp' })],
    }));
  });

  test('encodes a dynamic product id before building canonical URLs', async () => {
    const metadata = await generateMetadata({
      params: Promise.resolve({ productId: 'linen shirt?#' }),
    });

    expect(metadata.alternates?.canonical).toBe(
      'https://hebimall.web.app/products/linen%20shirt%3F%23/',
    );
    expect(metadata.openGraph).toEqual(expect.objectContaining({
      url: 'https://hebimall.web.app/products/linen%20shirt%3F%23/',
    }));
  });

  test('renders safe Product JSON-LD', async () => {
    const page = await ProductPage(props);
    const { container } = render(page);
    const script = container.querySelector('script[type="application/ld+json"]');

    expect(script).not.toBeNull();
    expect(script?.innerHTML).toContain('\\u003c셔츠>');
    expect(JSON.parse(script?.innerHTML || '{}')).toMatchObject({
      '@type': 'Product',
      name: '린넨 <셔츠>',
    });
  });

  test.each([
    ['style-now-winter-03', 'winter-2026', '길게 떨어지는 차콜 더블 코트'],
    ['style-now-winter-08', 'catalog-v1', '웜 차콜 기모 와이드 팬츠'],
    ['style-now-winter-11', 'catalog-v1', '발목을 감싸는 토프 퍼 부츠'],
  ])('passes only the requested product’s approved editorial story to the client for %s', async (id, version, title) => {
    jest.mocked(ProductService.getPublicProductById).mockResolvedValue({ ...product, id });

    render(await ProductPage({ params: Promise.resolve({ productId: id }) }));

    const [detailProps] = jest.mocked(ProductDetailClient).mock.calls[0];
    expect(detailProps).toEqual({
      product: expect.objectContaining({ id }),
      editorialStory: expect.objectContaining({
        basePath: `/products/editorial/${version}/${id}`,
        hero: expect.objectContaining({ title }),
      }),
    });
  });

  test('keeps the existing product detail for products without an approved editorial story', async () => {
    render(await ProductPage(props));

    const [detailProps] = jest.mocked(ProductDetailClient).mock.calls[0];
    expect(detailProps).toEqual({
      product: expect.objectContaining({ id: product.id }),
      editorialStory: undefined,
    });
  });

  test('uses an approved gallery replacement for the product detail and share image', async () => {
    const editorial = editorialStories.getProductEditorialStory('style-now-winter-03')!;
    const galleryImage = `${editorial.basePath}/angle.webp`;
    const getEditorialStory = jest.spyOn(editorialStories, 'getProductEditorialStory')
      .mockReturnValue({ ...editorial, galleryImage });

    try {
      render(await ProductPage(props));
      const [detailProps] = jest.mocked(ProductDetailClient).mock.calls[0];
      expect(detailProps.product).toMatchObject({ images: [galleryImage], mainImage: galleryImage });

      const metadata = await generateMetadata(props);
      expect(metadata.openGraph?.images).toEqual([
        expect.objectContaining({ url: `https://hebimall.web.app${galleryImage}` }),
      ]);
      expect(product.images).toEqual(['https://example.com/linen.webp']);
    } finally {
      getEditorialStory.mockRestore();
    }
  });

  test('omits repeated gallery images from the previous detail area on editorial pages', async () => {
    const id = 'style-now-winter-03';
    const extraDetail = '/detail-only.webp';
    jest.mocked(ProductService.getPublicProductById).mockResolvedValue({
      ...product,
      id,
      detailImages: [product.images[0], extraDetail],
    });

    render(await ProductPage({ params: Promise.resolve({ productId: id }) }));

    const [detailProps] = jest.mocked(ProductDetailClient).mock.calls[0];
    expect(detailProps.product).toMatchObject({
      images: product.images,
      detailImages: [extraDetail],
    });
  });

  test('routes only a confirmed missing product to notFound', async () => {
    jest.mocked(ProductService.getPublicProductById).mockResolvedValue(null);
    await expect(ProductPage(props)).rejects.toThrow('NEXT_NOT_FOUND');
    expect(notFound).toHaveBeenCalled();
  });

  test('propagates Firestore failures instead of converting them to 404', async () => {
    jest.mocked(ProductService.getPublicProductById).mockRejectedValue(
      new Error('firestore unavailable'),
    );

    await expect(ProductPage(props)).rejects.toThrow('firestore unavailable');
    await expect(generateMetadata(props)).rejects.toThrow('firestore unavailable');
  });
});
