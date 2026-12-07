import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ProductReviews from './ProductReviews';
import { ReviewService } from '@/shared/services/reviewService';
import type { Review } from '@/shared/types/review';

const createReview = jest.fn();
const loadProductReviews = jest.fn();
const loadMoreProductReviews = jest.fn();
const loadReviewSummary = jest.fn();
let reviewContext = {
  productReviews: [] as Review[],
  reviewSummaryByProductId: {
    'product-1': {
      status: 'ready' as const,
      summary: {
        averageRating: 0,
        totalReviews: 0,
        ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
        recommendationRate: 0,
      },
    },
  },
  hasMoreReviews: false,
  loading: false,
  error: null as string | null,
};

const reviewDate = new Date('2026-01-01T05:00:00Z');
const demoReviewRows: Review[] = Array.from({ length: 18 }, (_, index) => ({
  id: `demo-${index + 1}`,
  productId: 'product-1',
  userId: 'user-1',
  userName: `리뷰어 ${index + 1}`,
  rating: 5,
  title: `시연용 리뷰 ${index + 1}`,
  content: '시연용 리뷰 내용입니다.',
  images: [],
  size: 'M',
  color: 'black',
  isRecommended: true,
  verifiedPurchase: true,
  createdAt: reviewDate,
  updatedAt: reviewDate,
}));
const demoReviews = {
  reviews: demoReviewRows,
  summary: {
    averageRating: 5,
    totalReviews: 18,
    ratingDistribution: { 5: 18, 4: 0, 3: 0, 2: 0, 1: 0 },
    recommendationRate: 100,
  },
};

jest.mock('@/context/reviewProvider', () => ({
  useReview: () => ({
    ...reviewContext,
    loadProductReviews,
    loadMoreProductReviews,
    loadReviewSummary,
    createReview,
    deleteReview: jest.fn(),
  }),
}));

jest.mock('@/context/authProvider', () => ({
  useAuth: () => ({ user: { uid: 'user-1' } }),
}));

jest.mock('@/shared/services/reviewService', () => ({
  ReviewService: {
    getEligibleReviewOptions: jest.fn(),
  },
}));

jest.mock('./ProductReviews.module.css', () => new Proxy({}, {
  get: (_, property) => String(property),
}));

describe('ProductReviews', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    loadProductReviews.mockResolvedValue(undefined);
    reviewContext = {
      productReviews: [],
      reviewSummaryByProductId: {
        'product-1': {
          status: 'ready',
          summary: {
            averageRating: 0,
            totalReviews: 0,
            ratingDistribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
            recommendationRate: 0,
          },
        },
      },
      hasMoreReviews: false,
      loading: false,
      error: null,
    };
    jest.spyOn(window, 'alert').mockImplementation(() => undefined);
    jest.mocked(ReviewService.getEligibleReviewOptions).mockResolvedValue([{
      orderId: 'order-1',
      orderNumber: 'ORD-1',
      productId: 'product-1',
      size: 'M',
      color: 'black',
    }]);
  });

  test('shows a retry prompt when a nonzero summary has no first page reviews', () => {
    reviewContext = {
      ...reviewContext,
      reviewSummaryByProductId: {
        'product-1': {
          status: 'ready',
          summary: {
            averageRating: 4,
            totalReviews: 1,
            ratingDistribution: { 5: 0, 4: 1, 3: 0, 2: 0, 1: 0 },
            recommendationRate: 100,
          },
        },
      },
    };

    render(<ProductReviews productId="product-1" />);

    expect(screen.getByText('리뷰를 불러오지 못했습니다. 다시 시도해 주세요.')).toBeInTheDocument();
    expect(screen.queryByText('아직 리뷰가 없습니다. 첫 리뷰를 작성해보세요!')).not.toBeInTheDocument();
    expect(loadReviewSummary).not.toHaveBeenCalled();
  });

  test('uses standard review labels once the actual list loads and expands from 10 to 18 locally', async () => {
    let finishLoad!: () => void;
    loadProductReviews.mockReturnValueOnce(new Promise<void>((resolve) => { finishLoad = resolve; }));

    render(<ProductReviews productId="product-1" demoReviews={demoReviews} />);

    expect(screen.queryByText('(18개 리뷰)')).not.toBeInTheDocument();

    await act(async () => finishLoad());

    expect(screen.getByText('(18개 리뷰)')).toBeInTheDocument();
    expect(screen.queryByText(/데모/)).not.toBeInTheDocument();
    expect(screen.getAllByText('추천', { exact: true })).toHaveLength(10);
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(10);
    expect(screen.queryByText('구매 인증')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '삭제' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '더 보기' }));

    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(18);
    expect(screen.queryByRole('button', { name: '더 보기' })).not.toBeInTheDocument();
    expect(loadMoreProductReviews).not.toHaveBeenCalled();
  });

  test('gives an actual review precedence over demo reviews when the summary is stale', async () => {
    reviewContext.productReviews = [{ ...demoReviewRows[0], id: 'review-1', title: '실제 리뷰 제목' }];

    await act(async () => {
      render(<ProductReviews productId="product-1" demoReviews={demoReviews} />);
    });

    expect(screen.getByRole('heading', { name: '실제 리뷰 제목' })).toBeInTheDocument();
    expect(screen.getByText('구매 인증')).toBeInTheDocument();
    expect(screen.queryByText('(18개 리뷰)')).not.toBeInTheDocument();
  });

  test('keeps a review-list error visible when demo reviews are supplied', async () => {
    reviewContext.error = '리뷰 조회 실패';

    await act(async () => {
      render(<ProductReviews productId="product-1" demoReviews={demoReviews} />);
    });

    expect(screen.getByText('리뷰를 불러오지 못했습니다. 다시 시도해 주세요.')).toBeInTheDocument();
    expect(screen.queryByText('(18개 리뷰)')).not.toBeInTheDocument();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('requires selecting a server-provided completed-order option before review submission', async () => {
    render(<ProductReviews productId="product-1" />);

    fireEvent.click(screen.getByRole('button', { name: '리뷰 작성' }));

    const optionSelect = await screen.findByLabelText('구매 상품 옵션');
    expect(optionSelect).toHaveTextContent('ORD-1 / black / M');
    expect(ReviewService.getEligibleReviewOptions).toHaveBeenCalledWith('product-1');

    fireEvent.change(optionSelect, { target: { value: (optionSelect as HTMLSelectElement).options[1].value } });
    fireEvent.change(screen.getByLabelText('제목'), { target: { value: '좋아요' } });
    fireEvent.change(screen.getByLabelText('내용'), { target: { value: '내용' } });
    fireEvent.click(screen.getByRole('button', { name: '리뷰 등록' }));

    await waitFor(() => {
      expect(createReview).toHaveBeenCalledWith('product-1', expect.objectContaining({
        orderId: 'order-1',
        size: 'M',
        color: 'black',
      }));
    });
  });
});
