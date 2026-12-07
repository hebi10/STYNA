import { StrictMode } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ProductDetailClient from './ProductDetailClient';
import { getProductEditorialStory } from './productEditorialStories';
import { Product } from '@/shared/types/product';
import type { Review } from '@/shared/types/review';
import {
  useRecentProductTracking,
  useWishlistActivity,
} from '@/shared/hooks/useUserActivityQueries';
import { QnAService } from '@/shared/services/qnaService';
import {
  PRODUCT_INTENT_STORAGE_KEY,
  saveProductIntent,
} from '@/shared/utils/productIntent';

jest.mock('server-only', () => ({}), { virtual: true });

const loadReviewSummary = jest.fn();
let productReviews: Review[] = [];
let reviewError: string | null = null;
let reviewSummaryByProductId: Record<string, {
  status: 'loading' | 'ready' | 'error';
  summary: {
    totalReviews: number;
    averageRating: number;
    ratingDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
    recommendationRate: number;
  } | null;
}> = {
  'product-1': {
    status: 'ready',
    summary: {
      averageRating: 0,
      totalReviews: 0,
      ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      recommendationRate: 0,
    },
  },
};

const push = jest.fn();
const addRecentProduct = jest.fn();
const addToWishlist = jest.fn();
const removeFromWishlist = jest.fn();
const mutateAsync = jest.fn();

let mockUser: { uid: string } | null = { uid: 'user-1' };

let mockWishlistItems: Array<{ id: string; productId: string; userId: string; addedAt: Date }> = [];

function mockActivityHooks() {
  jest.mocked(useWishlistActivity).mockReturnValue({
    wishlistItems: mockWishlistItems,
    addToWishlist,
    removeFromWishlist,
  } as unknown as ReturnType<typeof useWishlistActivity>);
  jest.mocked(useRecentProductTracking).mockReturnValue({
    addRecentProduct,
  } as ReturnType<typeof useRecentProductTracking>);
}

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push }),
}));

jest.mock('@/context/authProvider', () => ({
  useAuth: () => ({ user: mockUser }),
}));

jest.mock('@/context/reviewProvider', () => ({
  useReview: () => ({
    reviewSummaryByProductId,
    loadReviewSummary,
    productReviews,
    error: reviewError,
  }),
}));

jest.mock('@/shared/hooks/useUserActivityQueries', () => ({
  useWishlistActivity: jest.fn(),
  useRecentProductTracking: jest.fn(),
}));

jest.mock('@/shared/hooks/useProducts', () => ({
  useRelatedProducts: () => ({ data: [] }),
}));

jest.mock('@/shared/hooks/useCart', () => ({
  useAddToCart: () => ({ mutateAsync }),
}));

jest.mock('@/shared/services/qnaService', () => ({
  QnAService: {
    getQnAList: jest.fn(),
  },
}));

jest.mock('@/app/_components/Button', () => function MockButton({
  children,
  className,
  disabled,
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  onClick?: () => void;
}) {
  return (
    <button className={className} disabled={disabled} onClick={onClick}>
      {children}
    </button>
  );
});

jest.mock('./ProductCard', () => function MockProductCard() {
  return <div data-testid="product-card" />;
});

jest.mock('./ProductReviews', () => function MockProductReviews() {
  return <div data-testid="product-reviews" />;
});

jest.mock('./ProductDetail.module.css', () => new Proxy({}, {
  get: (_, property) => String(property),
}));

const product: Product = {
  id: 'product-1',
  name: '블루 사파이어 칵테일 반지',
  description: '테스트 상품 설명',
  price: 985000,
  originalPrice: 1250000,
  brand: 'SAPPHIRE ROYAL',
  category: 'jewelry',
  images: ['/ring.jpg'],
  sizes: ['13호'],
  colors: ['white gold'],
  stock: 12,
  rating: 4.5,
  reviewCount: 13,
  isNew: true,
  isSale: true,
  saleRate: 21,
  tags: ['신상'],
  createdAt: new Date('2026-05-01T00:00:00.000Z'),
  updatedAt: new Date('2026-05-01T00:00:00.000Z'),
  details: {
    material: '18K 골드',
    origin: 'Korea',
    manufacturer: 'SAPPHIRE ROYAL',
    precautions: '보관 주의',
    sizes: {},
  },
  mainImage: '/ring.jpg',
};

describe('ProductDetailClient wishlist button', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    mockWishlistItems = [{
      id: 'wishlist-1',
      productId: 'product-1',
      userId: 'user-1',
      addedAt: new Date('2026-05-01T00:00:00.000Z'),
    }];
    jest.mocked(useWishlistActivity).mockReturnValue({
      wishlistItems: mockWishlistItems,
      addToWishlist,
      removeFromWishlist,
    } as unknown as ReturnType<typeof useWishlistActivity>);
    jest.mocked(useRecentProductTracking).mockReturnValue({
      addRecentProduct,
    } as ReturnType<typeof useRecentProductTracking>);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('reflects wishlist removal immediately without a blocking alert', async () => {
    let resolveRemove!: () => void;
    removeFromWishlist.mockReturnValue(new Promise<void>((resolve) => {
      resolveRemove = resolve;
    }));

    render(<ProductDetailClient product={product} />);

    const wishlistButton = screen.getByRole('button', { name: '찜 해제' });
    fireEvent.click(wishlistButton);

    expect(screen.getByRole('button', { name: '찜하기' })).toBeInTheDocument();
    expect(window.alert).not.toHaveBeenCalledWith('찜 목록에서 제거되었습니다.');

    resolveRemove();

    await waitFor(() => {
      expect(removeFromWishlist).toHaveBeenCalledWith('product-1');
    });
    expect(window.alert).not.toHaveBeenCalledWith('찜 목록에서 제거되었습니다.');
  });
});

describe('ProductDetailClient review summary', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWishlistItems = [];
    mockActivityHooks();
    productReviews = [];
    reviewError = null;
    reviewSummaryByProductId = {
      'product-1': {
        status: 'ready',
        summary: {
          averageRating: 0,
          totalReviews: 0,
          ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
          recommendationRate: 0,
        },
      },
    };
  });

  test('renders a zero loaded summary instead of the stale product review count', () => {
    render(<ProductDetailClient product={product} />);

    expect(screen.getByText('0 (0개 리뷰)')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '리뷰 (0)' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: '리뷰 (13)' })).not.toBeInTheDocument();
    expect(loadReviewSummary).toHaveBeenCalledWith('product-1');
  });

  test('uses standard summary and tab labels for local preview reviews', () => {
    const demoReviews = {
      reviews: [],
      summary: {
        averageRating: 4.8,
        totalReviews: 18,
        ratingDistribution: { 5: 15, 4: 3, 3: 0, 2: 0, 1: 0 },
        recommendationRate: 100,
      },
    };

    const { rerender } = render(<ProductDetailClient product={product} demoReviews={demoReviews} />);

    expect(screen.getByText('4.8 (18개 리뷰)')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '리뷰 (18)' })).toBeInTheDocument();
    expect(screen.queryByText(/데모 리뷰/)).not.toBeInTheDocument();

    reviewError = '리뷰 조회 실패';
    rerender(<ProductDetailClient product={product} demoReviews={demoReviews} />);

    expect(screen.getByRole('tab', { name: '리뷰 (0)' })).toBeInTheDocument();
    expect(screen.queryByText('4.8 (18개 리뷰)')).not.toBeInTheDocument();
  });

  test('shows a retry-safe summary error without the stale product review count', () => {
    reviewSummaryByProductId = { 'product-1': { status: 'error', summary: null } };

    render(<ProductDetailClient product={product} />);

    expect(screen.getByRole('tab', { name: '리뷰 정보 확인 필요' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: '리뷰 (13)' })).not.toBeInTheDocument();
  });
});

describe('ProductDetailClient detail images', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWishlistItems = [];
    mockActivityHooks();
  });

  test('renders product detail images in the detail tab', () => {
    const productWithDetailImages = {
      ...product,
      detailImages: ['/detail-ring.webp'],
    } as Product & { detailImages: string[] };

    render(<ProductDetailClient product={productWithDetailImages} />);

    const detailImage = screen.getByRole('img', { name: '블루 사파이어 칵테일 반지 상세 이미지 1' });
    expect(decodeURIComponent(detailImage.getAttribute('src') || '')).toContain('/detail-ring.webp');
    expect(screen.queryByRole('region', { name: '상품 디테일' })).not.toBeInTheDocument();
  });

  test.each([
    ['01', '롱 구스다운 패딩', '겨울 도심의 롱 구스다운', '앞섶 아래 감춰진 지퍼'],
    ['03', '더블 울 코트', '길게 떨어지는 차콜 더블 코트', '두 줄 단추와 피크드 라펠'],
    ['05', '헤비 케이블 니트', '굵게 짠 크림 케이블 니트', '높은 리브 넥과 드롭 숄더'],
    ['07', '메리노 터틀넥', '미드나이트 블루 메리노 터틀넥', '접힌 터틀넥과 목둘레 연결부'],
    ['12', '레더 첼시부츠', '블랙 레더 첼시부츠', '신축 패널과 가죽 접합선'],
    ['16', '패딩 토트백', '아이스 실버 패딩 토트백', '손잡이를 고정하는 봉제선'],
  ])('shows the editorial chapters and five matching photos in reading order for %s', (number, name, title, constructionTitle) => {
    const id = `style-now-winter-${number}`;
    render(<ProductDetailClient product={{ ...product, id, name }} editorialStory={getProductEditorialStory(id)} />);

    const editorial = within(screen.getByRole('region', { name: '상품 디테일' }));
    const photos = editorial.getAllByRole('img');
    expect(photos).toHaveLength(5);
    ['hero', 'wear', 'angle', 'construction', 'texture'].forEach((role, index) => {
      const image = photos[index];
      const photoPath = `/products/editorial/winter-2026/${id}/${role}`;
      const source = image.closest('picture')?.querySelector('source');
      expect(decodeURIComponent(image.getAttribute('src') || '')).toContain(`${photoPath}.webp`);
      expect(source).toHaveAttribute('media', '(max-width: 768px)');
      expect(source).toHaveAttribute('srcset', `${photoPath}-mobile.webp 780w, ${photoPath}.webp 1122w`);
      expect(image).toHaveAttribute('loading', 'lazy');
      expect(image).toHaveAccessibleName(expect.stringContaining(name));
    });
    expect(editorial.getByRole('heading', { level: 2, name: title })).toBeInTheDocument();
    const chapterHeadings = editorial.getAllByRole('heading', { level: 3 });
    expect(chapterHeadings).toHaveLength(4);
    expect(chapterHeadings[2]).toHaveTextContent(constructionTitle);
    expect(editorial.getByText('상품을 바탕으로 제작한 연출 이미지입니다.')).toBeInTheDocument();
    expect(screen.getByText('18K 골드')).toBeInTheDocument();
    expect(screen.getByRole('img', { name })).toBeInTheDocument();
  });

  test('loads a versioned editorial path for a product outside the winter collection', () => {
    const existingStory = getProductEditorialStory('style-now-winter-03');
    if (!existingStory) {
      throw new Error('Missing approved coat story fixture');
    }
    const basePath = `/products/editorial/catalog-v1/${product.id}`;

    render(<ProductDetailClient product={product} editorialStory={{ ...existingStory, basePath }} />);

    const editorial = within(screen.getByRole('region', { name: '상품 디테일' }));
    const [hero] = editorial.getAllByRole('img');
    expect(decodeURIComponent(hero.getAttribute('src') || '')).toContain(`${basePath}/hero.webp`);
    expect(hero.closest('picture')?.querySelector('source')).toHaveAttribute(
      'srcset', `${basePath}/hero-mobile.webp 780w, ${basePath}/hero.webp 1122w`,
    );
  });

  test('keeps the approved long puffer chapter titles and details', () => {
    const id = 'style-now-winter-01';
    render(<ProductDetailClient product={{ ...product, id, name: '롱 구스다운 패딩' }} editorialStory={getProductEditorialStory(id)} />);
    const editorial = within(screen.getByRole('region', { name: '상품 디테일' }));

    expect(editorial.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)).toEqual([
      '종아리까지 내려오는 길이',
      '큰 후드와 세로 퀼팅',
      '앞섶 아래 감춰진 지퍼',
      '미드나이트 네이비 나일론',
    ]);
    expect(editorial.getByText('머리를 둥글게 감싸는 볼륨')).toBeInTheDocument();
    expect(editorial.getByText('몸판을 따라 길게 내려오는 봉제선')).toBeInTheDocument();
  });

  test('falls back to the original editorial photo when its mobile variant fails', () => {
    const id = 'style-now-winter-12';
    render(<ProductDetailClient product={{ ...product, id, name: '레더 첼시부츠' }} editorialStory={getProductEditorialStory(id)} />);
    const editorial = within(screen.getByRole('region', { name: '상품 디테일' }));
    const image = editorial.getByRole('img', { name: '레더 첼시부츠 측면 신축 패널과 가죽 접합선 확대' });
    const photoPath = `/products/editorial/winter-2026/${id}/construction`;
    Object.defineProperty(image, 'currentSrc', { value: `https://example.com${photoPath}-mobile.webp` });

    fireEvent.error(image);

    expect(image).toBeInTheDocument();
    expect(image.closest('picture')?.querySelector('source')).toBeNull();
    expect(decodeURIComponent(image.getAttribute('src') || '')).toContain(`${photoPath}.webp`);
    expect(editorial.getAllByRole('img')).toHaveLength(5);
  });

  test('keeps the other editorial photos and product facts visible if one photo fails to load', () => {
    const id = 'style-now-winter-12';
    render(<ProductDetailClient product={{ ...product, id, name: '레더 첼시부츠' }} editorialStory={getProductEditorialStory(id)} />);
    const editorial = within(screen.getByRole('region', { name: '상품 디테일' }));

    fireEvent.error(editorial.getByRole('img', { name: '레더 첼시부츠 측면 신축 패널과 가죽 접합선 확대' }));

    expect(editorial.getByText('이미지를 불러오지 못했습니다.')).toBeInTheDocument();
    expect(editorial.getAllByRole('img')).toHaveLength(4);
    expect(editorial.getByRole('heading', { name: '신축 패널과 가죽 접합선' })).toBeInTheDocument();
    expect(screen.getByText('18K 골드')).toBeInTheDocument();
  });

  test('opens the detail tab from the photo gallery link', () => {
    const id = 'style-now-winter-03';
    render(<ProductDetailClient product={{ ...product, id, name: '더블 울 코트' }} editorialStory={getProductEditorialStory(id)} />);
    const link = screen.getByRole('link', { name: '착용컷과 상품 디테일 보기' });
    expect(link).toHaveAttribute('href', '#product-tab-detail');

    fireEvent.click(screen.getByRole('tab', { name: '사이즈 가이드' }));
    expect(screen.queryByRole('region', { name: '상품 디테일' })).not.toBeInTheDocument();

    fireEvent.click(link);
    expect(screen.getByRole('tab', { name: '상품상세' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('region', { name: '상품 디테일' })).toBeInTheDocument();
  });

  test('names color swatches for assistive technology', () => {
    render(<ProductDetailClient product={product} />);

    expect(screen.getByRole('button', { name: '화이트 골드 색상 선택' })).toBeInTheDocument();
  });

  test('shows an honest empty state instead of an empty size table', () => {
    render(<ProductDetailClient product={product} />);

    fireEvent.click(screen.getByRole('tab', { name: '사이즈 가이드' }));

    expect(screen.getByText('등록된 실측 치수 정보가 없습니다.')).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  test('renders the existing size table when a measurement is registered', () => {
    const productWithMeasurements: Product = {
      ...product,
      details: {
        ...product.details,
        sizes: { M: { chest: 52, length: 70 } },
      },
    };

    render(<ProductDetailClient product={productWithMeasurements} />);

    fireEvent.click(screen.getByRole('tab', { name: '사이즈 가이드' }));

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: '가슴둘레' })).toBeInTheDocument();
    expect(screen.getByText('52cm')).toBeInTheDocument();
  });

  test('uses the shared ready review summary without fetching review documents', () => {
    reviewSummaryByProductId = {
      'product-1': {
        status: 'ready',
        summary: {
          averageRating: 4.5,
          totalReviews: 13,
          ratingDistribution: { 5: 8, 4: 5, 3: 0, 2: 0, 1: 0 },
          recommendationRate: 100,
        },
      },
    };

    render(<ProductDetailClient product={product} />);

    expect(screen.getByText('4.5 (13개 리뷰)')).toBeInTheDocument();
  });
});

describe('ProductDetailClient product Q&A', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockWishlistItems = [];
    mockActivityHooks();
    jest.mocked(QnAService.getQnAList).mockResolvedValue({
      qnas: [{
        id: 'qna-1',
        title: '사이즈 문의',
        content: '13호 착용감이 궁금합니다.',
        category: 'product',
        isSecret: false,
        status: 'answered',
        userName: '작**',
        views: 0,
        createdAt: new Date('2026-05-01T00:00:00.000Z'),
        updatedAt: new Date('2026-05-01T00:00:00.000Z'),
        answer: {
          content: '상세 사이즈 표를 참고해 주세요.',
          answeredBy: '관리자',
          answeredAt: new Date('2026-05-02T00:00:00.000Z'),
          isAdmin: true,
        },
      }],
      pagination: { page: 1, limit: 5, totalCount: 1, totalPages: 1 },
    });
  });

  test('shows public Q&A for the product and opens a prefilled inquiry form', async () => {
    render(<ProductDetailClient product={product} />);

    fireEvent.click(screen.getByRole('tab', { name: 'Q&A' }));

    expect(await screen.findByText('사이즈 문의')).toBeInTheDocument();
    expect(screen.getByText('상세 사이즈 표를 참고해 주세요.')).toBeInTheDocument();
    expect(QnAService.getQnAList).toHaveBeenCalledWith({ productId: 'product-1' }, 1, 5);

    fireEvent.click(screen.getByRole('button', { name: '문의하기' }));
    expect(push).toHaveBeenCalledWith(
      `/qna/write?productId=${product.id}&productName=${encodeURIComponent(product.name)}`
    );
  });
});

describe('ProductDetailClient policy summary', () => {
  beforeEach(() => {
    mockWishlistItems = [];
    mockActivityHooks();
  });

  test('does not promise unconditional free shipping or returns', () => {
    render(<ProductDetailClient product={product} />);

    expect(screen.getByText('배송비는 주문서에서 조건에 따라 계산됩니다.')).toBeInTheDocument();
    expect(screen.getByText('자동 반품 처리는 제공하지 않으며 가능 여부와 시점은 보장하지 않습니다.')).toBeInTheDocument();
    expect(screen.queryByText('무료배송')).not.toBeInTheDocument();
    expect(screen.queryByText('무료반품 (7일)')).not.toBeInTheDocument();
  });
});

describe('ProductDetailClient login intent', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.clear();
    window.history.pushState({}, '', '/products/product-1');
    window.confirm = jest.fn(() => false);
    window.alert = jest.fn();
    mockUser = { uid: 'user-1' };
    mutateAsync.mockResolvedValue(undefined);
    mockWishlistItems = [];
    mockActivityHooks();
    addToWishlist.mockResolvedValue(undefined);
  });

  afterEach(() => {
    mockUser = { uid: 'user-1' };
  });

  test.each(['장바구니', '바로구매'])('guides guests to required options before %s login', (buttonName) => {
    mockUser = null;
    render(<ProductDetailClient product={product} />);

    const purchaseButton = screen.getByRole('button', { name: buttonName });
    const sizeButton = screen.getByRole('button', { name: '13호' });
    const colorButton = screen.getByRole('button', { name: '화이트 골드 색상 선택' });

    fireEvent.click(purchaseButton);

    expect(screen.getByRole('alert')).toHaveTextContent('사이즈를 선택해 주세요.');
    expect(sizeButton).toHaveFocus();

    fireEvent.click(sizeButton);
    fireEvent.click(purchaseButton);

    expect(screen.getByRole('alert')).toHaveTextContent('색상을 선택해 주세요.');
    expect(colorButton).toHaveFocus();
    expect(push).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(PRODUCT_INTENT_STORAGE_KEY)).toBeNull();
  });

  test('omits option validation for a guest purchasing an optionless product', () => {
    mockUser = null;
    render(<ProductDetailClient product={{ ...product, sizes: [], colors: [] }} />);

    fireEvent.click(screen.getByRole('button', { name: '바로구매' }));

    expect(push).toHaveBeenCalledWith(
      `/auth/login?redirect=${encodeURIComponent('/products/product-1?resumeIntent=1')}`,
    );
  });

  test.each([
    ['cart', '장바구니'],
    ['buy', '바로구매'],
    ['wishlist', '찜하기'],
  ] as const)('stores the %s action before sending an anonymous user to login', (action, buttonName) => {
    mockUser = null;
    render(<ProductDetailClient product={product} />);

    fireEvent.click(screen.getByRole('button', { name: '13호' }));
    fireEvent.click(screen.getByRole('button', { name: '화이트 골드 색상 선택' }));
    fireEvent.click(screen.getByRole('button', { name: buttonName }));

    expect(JSON.parse(sessionStorage.getItem(PRODUCT_INTENT_STORAGE_KEY) || '{}')).toMatchObject({
      action,
      productId: 'product-1',
      productName: product.name,
      pathname: '/products/product-1',
      size: '13호',
      color: 'white gold',
      quantity: 1,
    });
    expect(push).toHaveBeenCalledWith(
      `/auth/login?redirect=${encodeURIComponent('/products/product-1?resumeIntent=1')}`,
    );
  });

  test('restores a cart action once, including under StrictMode', async () => {
    window.history.pushState({}, '', '/products/product-1?resumeIntent=1');
    saveProductIntent(sessionStorage, {
      action: 'cart',
      productId: 'product-1',
      pathname: '/products/product-1',
      size: '13호',
      color: 'white gold',
      quantity: 2,
    }, Date.now());

    render(
      <StrictMode>
        <ProductDetailClient product={product} />
      </StrictMode>,
    );

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync).toHaveBeenCalledWith(expect.objectContaining({
      userId: 'user-1',
      request: expect.objectContaining({
        productId: 'product-1',
        size: '13호',
        color: 'white gold',
        quantity: 2,
      }),
    }));
    expect(sessionStorage.getItem(PRODUCT_INTENT_STORAGE_KEY)).toBeNull();
    expect(window.location.search).not.toContain('resumeIntent');
  });

  test('restores a buy action with the original options and quantity', async () => {
    window.history.pushState({}, '', '/products/product-1?resumeIntent=1');
    saveProductIntent(sessionStorage, {
      action: 'buy',
      productId: 'product-1',
      pathname: '/products/product-1',
      size: '13호',
      color: 'white gold',
      quantity: 3,
    }, Date.now());

    render(<ProductDetailClient product={product} />);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/orders/checkout'));
    expect(JSON.parse(sessionStorage.getItem('orderData') || '{}')).toMatchObject({
      items: [expect.objectContaining({
        productId: 'product-1',
        size: '13호',
        color: 'white gold',
        quantity: 3,
      })],
      deliveryFee: 0,
    });
  });

  test('uses the shared shipping policy when preparing a low-value buy-now draft', async () => {
    window.history.pushState({}, '', '/products/product-1?resumeIntent=1');
    saveProductIntent(sessionStorage, {
      action: 'buy',
      productId: 'product-1',
      pathname: '/products/product-1',
      size: '13호',
      color: 'white gold',
      quantity: 3,
    }, Date.now());

    render(<ProductDetailClient product={{
      ...product,
      price: 10000,
      originalPrice: 10000,
      isSale: false,
      saleRate: 0,
    }} />);

    await waitFor(() => expect(push).toHaveBeenCalledWith('/orders/checkout'));
    expect(JSON.parse(sessionStorage.getItem('orderData') || '{}')).toMatchObject({
      subtotal: 30000,
      deliveryFee: 3000,
      finalAmount: 33000,
    });
  });

  test('restores a wishlist action as an add exactly once', async () => {
    window.history.pushState({}, '', '/products/product-1?resumeIntent=1');
    saveProductIntent(sessionStorage, {
      action: 'wishlist',
      productId: 'product-1',
      pathname: '/products/product-1',
      size: '',
      color: '',
      quantity: 1,
    }, Date.now());

    render(<ProductDetailClient product={product} />);

    await waitFor(() => expect(addToWishlist).toHaveBeenCalledTimes(1));
    expect(addToWishlist).toHaveBeenCalledWith('product-1');
    expect(removeFromWishlist).not.toHaveBeenCalled();
  });

  test('consumes an invalid option without executing the stored action', async () => {
    window.history.pushState({}, '', '/products/product-1?resumeIntent=1');
    saveProductIntent(sessionStorage, {
      action: 'cart',
      productId: 'product-1',
      pathname: '/products/product-1',
      size: '99호',
      color: 'white gold',
      quantity: 1,
    }, Date.now());

    render(<ProductDetailClient product={product} />);

    expect(await screen.findByRole('status')).toHaveTextContent('옵션을 다시 선택해 주세요.');
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(sessionStorage.getItem(PRODUCT_INTENT_STORAGE_KEY)).toBeNull();
  });
});
