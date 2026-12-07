'use client';

import { publishFeedback } from '@/shared/utils/feedback';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Product } from '@/shared/types/product';
import { useAuth } from '@/context/authProvider';
import { useReview } from '@/context/reviewProvider';
import { useAddToCart } from '@/shared/hooks/useCart';
import { useRelatedProducts } from '@/shared/hooks/useProducts';
import {
  useRecentProductTracking,
  useWishlistActivity,
} from '@/shared/hooks/useUserActivityQueries';
import { getProductColorValue } from '@/shared/utils/productColor';
import type { DemoProductReviews } from '@/shared/utils/demoProductReviews';
import {
  formatProductOptionValue,
  hasSizeMeasurements,
} from '@/shared/utils/productDisplayValue';
import { getProductPricing } from '@/shared/utils/productPricing';
import { calculateDeliveryFee } from '@/shared/utils/orderPricing';
import {
  ProductIntentAction,
  ProductIntentDraft,
  consumeProductIntent,
  saveProductIntent,
} from '@/shared/utils/productIntent';
import Button from '@/app/_components/Button';
import ProductCard from './ProductCard';
import ProductDetailEditorial from './ProductDetailEditorial';
import type { ProductEditorialStory } from './productEditorialTypes';
import ProductReviews from './ProductReviews';
import { QnAService } from '@/shared/services/qnaService';
import { PublicQnA } from '@/shared/types/qna';
import styles from './ProductDetail.module.css';

interface Props {
  product: Product;
  editorialStory?: ProductEditorialStory;
  demoReviews?: DemoProductReviews;
}

type ProductDetailTab = 'detail' | 'size' | 'review' | 'qna';
const PRODUCT_DETAIL_TABS: ProductDetailTab[] = ['detail', 'size', 'review', 'qna'];

const PURCHASE_OPTION_ERRORS = {
  size: '사이즈를 선택해 주세요.',
  color: '색상을 선택해 주세요.',
  quantity: '재고가 부족합니다. 수량을 확인해 주세요.',
};
type PurchaseOption = keyof typeof PURCHASE_OPTION_ERRORS;

export default function ProductDetailClient({ product, editorialStory, demoReviews }: Props) {
  const router = useRouter();
  const { user } = useAuth();
  const { reviewSummaryByProductId, loadReviewSummary, productReviews, error: reviewListError } = useReview();
  const { wishlistItems, addToWishlist, removeFromWishlist } = useWishlistActivity();
  const { addRecentProduct } = useRecentProductTracking();
  const { data: relatedProducts = [] } = useRelatedProducts(product.id, 4);

  const addToCartMutation = useAddToCart();

  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [imageErrors, setImageErrors] = useState<{ [key: number]: boolean }>({});

  // 이미지 오류 처리 함수
  const handleImageError = (index: number) => {
    setImageErrors(prev => ({ ...prev, [index]: true }));
    console.error('이미지 로드 실패:', product.images[index]);
  };

  // 대표 이미지 우선 표시를 위한 이미지 배열 재정렬
  const reorderedImages = (() => {
    // images 배열이 없으면 빈 배열 반환
    if (!product.images || !Array.isArray(product.images)) {
      return [];
    }
    
    if (product.mainImage && product.images.includes(product.mainImage)) {
      // 대표 이미지를 첫 번째로 이동
      const mainImageIndex = product.images.indexOf(product.mainImage);
      const images = [...product.images];
      const [mainImage] = images.splice(mainImageIndex, 1);
      return [mainImage, ...images];
    }
    return product.images;
  })();

  // 유효한 이미지들만 필터링 (재정렬된 배열 기준)
  const validImages = reorderedImages.filter((_, index) => !imageErrors[index]);
  const currentImageSrc = validImages[selectedImageIndex] || reorderedImages[0] || '/placeholder-image.svg';
  const detailImages = Array.isArray(product.detailImages)
    ? product.detailImages.filter((image): image is string => typeof image === 'string' && image.trim().length > 0)
    : [];

  // 컴포넌트 마운트 시 대표 이미지가 첫 번째로 보이도록 설정
  useEffect(() => {
    setSelectedImageIndex(0); // 대표 이미지를 첫 번째로 재정렬했으므로 0번 인덱스
  }, [product.id]);
  const [quantity, setQuantity] = useState(1);
  const [activeTab, setActiveTab] = useState<ProductDetailTab>('detail');
  const [optionError, setOptionError] = useState<PurchaseOption | null>(null);
  const optionId = useId();
  const optionErrorId = `${optionId}-error`;
  const firstSizeButtonRef = useRef<HTMLButtonElement>(null);
  const firstColorButtonRef = useRef<HTMLButtonElement>(null);
  const decreaseQuantityButtonRef = useRef<HTMLButtonElement>(null);
  const tabRefs = useRef<Record<ProductDetailTab, HTMLButtonElement | null>>({
    detail: null,
    size: null,
    review: null,
    qna: null,
  });
  const [isAddingToCart, setIsAddingToCart] = useState(false);
  const [isWishlistLoading, setIsWishlistLoading] = useState(false);
  const [optimisticWishlisted, setOptimisticWishlisted] = useState<boolean | null>(null);
  const [productQnAs, setProductQnAs] = useState<PublicQnA[]>([]);
  const [isProductQnAsLoading, setIsProductQnAsLoading] = useState(false);
  const [productQnAsError, setProductQnAsError] = useState<string | null>(null);
  const [resumeIntentFeedback, setResumeIntentFeedback] = useState<string | null>(null);
  const hasResumedIntentRef = useRef(false);

  // 찜 상태 확인
  const storedWishlisted = user?.uid
    ? wishlistItems.some(item => item.productId === product.id)
    : false;
  const isWishlisted = optimisticWishlisted ?? storedWishlisted;

  useEffect(() => {
    setOptimisticWishlisted(null);
  }, [product.id, user?.uid, storedWishlisted]);

  const reviewSummaryState = reviewSummaryByProductId[product.id] ?? {
    status: 'loading' as const,
    summary: null,
  };
  const demoReviewSummary = demoReviews && reviewSummaryState.status === 'ready'
    && reviewSummaryState.summary?.totalReviews === 0
    && !reviewListError
    && !productReviews.some((review) => review.productId === product.id)
    ? demoReviews.summary
    : undefined;
  const displayedReviewSummary = demoReviewSummary ?? reviewSummaryState.summary;

  useEffect(() => {
    void loadReviewSummary(product.id);
  }, [loadReviewSummary, product.id]);

  useEffect(() => {
    if (activeTab !== 'qna') {
      return;
    }

    let isActive = true;

    const loadProductQnAs = async () => {
      setIsProductQnAsLoading(true);
      setProductQnAsError(null);

      try {
        const result = await QnAService.getQnAList(
          { productId: product.id },
          1,
          5
        );

        if (isActive) {
          setProductQnAs(result.qnas);
        }
      } catch (error) {
        console.error('상품 Q&A 조회 실패:', error);
        if (isActive) {
          setProductQnAsError('상품 문의를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
        }
      } finally {
        if (isActive) {
          setIsProductQnAsLoading(false);
        }
      }
    };

    void loadProductQnAs();

    return () => {
      isActive = false;
    };
  }, [activeTab, product.id]);

  // 컴포넌트 마운트 시 최근 본 상품에 기록
  useEffect(() => {
    if (product.id && user?.uid) {
      void addRecentProduct(product.id);
    }
  }, [product.id, addRecentProduct, user?.uid]);

  const redirectToLoginWithIntent = (action: ProductIntentAction) => {
    const currentUrl = new URL(window.location.href);
    const returnUrl = new URL(currentUrl.href);
    returnUrl.searchParams.set('resumeIntent', '1');

    saveProductIntent(sessionStorage, {
      action,
      productId: product.id,
      productName: product.name,
      pathname: currentUrl.pathname,
      size: product.sizes?.length ? selectedSize : '',
      color: product.colors?.length ? selectedColor : '',
      quantity,
    }, Date.now());

    const returnTarget = `${returnUrl.pathname}${returnUrl.search}${returnUrl.hash}`;
    router.push(`/auth/login?redirect=${encodeURIComponent(returnTarget)}`);
  };

  const executeAddToCart = useCallback(async (intent: ProductIntentDraft) => {
    if (!user) {
      return;
    }

    setIsAddingToCart(true);

    try {
      await addToCartMutation.mutateAsync({
        userId: user.uid,
        product,
        request: {
          productId: product.id,
          size: intent.size,
          color: intent.color,
          quantity: intent.quantity,
        },
      });

      publishFeedback({ message: '장바구니에 추가되었습니다.', tone: 'success' });
    } catch (error) {
      console.error('장바구니 추가 실패:', error);
      publishFeedback({ message: '장바구니 추가에 실패했습니다. 다시 시도해주세요.', tone: 'error' });
    } finally {
      setIsAddingToCart(false);
    }
  }, [addToCartMutation, product, user]);

  const executeBuyNow = useCallback((intent: ProductIntentDraft) => {
    const productPricing = getProductPricing(product);
    const subtotal = productPricing.salePrice * intent.quantity;
    const deliveryFee = calculateDeliveryFee(subtotal, 'standard', false);

    const orderData = {
      items: [{
        productId: product.id,
        id: `${product.id}-${intent.size}-${intent.color}`,
        productName: product.name,
        productImage: product.images[0],
        brand: product.brand,
        size: intent.size,
        color: intent.color,
        quantity: intent.quantity,
        price: productPricing.salePrice,
        discountAmount: productPricing.discountAmount,
      }],
      subtotal,
      couponDiscount: 0,
      deliveryFee,
      finalAmount: subtotal + deliveryFee,
      selectedCoupon: '',
      deliveryOption: 'standard',
    };

    sessionStorage.setItem('orderData', JSON.stringify(orderData));
    router.push('/orders/checkout');
  }, [product, router]);

  const executeWishlistAdd = useCallback(async () => {
    if (!user || isWishlisted) {
      return;
    }

    setIsWishlistLoading(true);
    setOptimisticWishlisted(true);

    try {
      await addToWishlist(product.id);
    } catch (error) {
      setOptimisticWishlisted(false);
      console.error('찜하기 추가 실패:', error);
      publishFeedback(error instanceof Error ? error.message : '찜하기 처리에 실패했습니다.');
    } finally {
      setIsWishlistLoading(false);
    }
  }, [addToWishlist, isWishlisted, product.id, user]);

  const showPurchaseOptionError = (option: PurchaseOption, button: HTMLButtonElement | null) => {
    setOptionError(option);
    button?.focus({ preventScroll: true });
    button?.scrollIntoView?.({ block: 'center' });
  };

  const handlePurchaseAction = (action: 'cart' | 'buy') => {
    if (product.sizes?.length && (!selectedSize || !product.sizes.includes(selectedSize))) {
      showPurchaseOptionError('size', firstSizeButtonRef.current);
      return;
    }

    if (product.colors?.length && (!selectedColor || !product.colors.includes(selectedColor))) {
      showPurchaseOptionError('color', firstColorButtonRef.current);
      return;
    }

    if (!inStock || quantity > product.stock) {
      showPurchaseOptionError('quantity', decreaseQuantityButtonRef.current);
      return;
    }

    setOptionError(null);

    if (!user) {
      redirectToLoginWithIntent(action);
      return;
    }

    const intent: ProductIntentDraft = {
      action,
      productId: product.id,
      pathname: window.location.pathname,
      size: product.sizes?.length ? selectedSize : '',
      color: product.colors?.length ? selectedColor : '',
      quantity,
    };

    if (action === 'cart') {
      void executeAddToCart(intent);
    } else {
      executeBuyNow(intent);
    }
  };

  // 찜하기 토글
  const handleWishlistToggle = async () => {
    if (!user) {
      publishFeedback('로그인이 필요합니다.');
      redirectToLoginWithIntent('wishlist');
      return;
    }

    setIsWishlistLoading(true);
    const nextWishlisted = !isWishlisted;
    setOptimisticWishlisted(nextWishlisted);
    
    try {
      if (isWishlisted) {
        await removeFromWishlist(product.id);
      } else {
        await addToWishlist(product.id);
      }
    } catch (error) {
      setOptimisticWishlisted(isWishlisted);
      console.error('찜하기 토글 실패:', error);
      if (error instanceof Error) {
        publishFeedback(error.message);
      } else {
        publishFeedback('찜하기 처리에 실패했습니다.');
      }
    } finally {
      setIsWishlistLoading(false);
    }
  };

  const pricing = getProductPricing(product);
  const displayPrice = pricing.salePrice;

  const inStock = product.stock > 0;
  const sizeMeasurements = product.details?.sizes ?? {};
  const hasRegisteredSizeMeasurements = hasSizeMeasurements(sizeMeasurements);

  const reviewLabel = reviewSummaryState.status === 'ready'
    ? `리뷰 (${displayedReviewSummary?.totalReviews ?? 0})`
    : reviewSummaryState.status === 'error' ? '리뷰 정보 확인 필요' : '리뷰 확인 중';

  const handleTabKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    currentTab: ProductDetailTab,
  ) => {
    const currentIndex = PRODUCT_DETAIL_TABS.indexOf(currentTab);
    let nextIndex = currentIndex;

    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % PRODUCT_DETAIL_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + PRODUCT_DETAIL_TABS.length) % PRODUCT_DETAIL_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = PRODUCT_DETAIL_TABS.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const nextTab = PRODUCT_DETAIL_TABS[nextIndex];
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  useEffect(() => {
    if (
      hasResumedIntentRef.current
      || !user
      || new URLSearchParams(window.location.search).get('resumeIntent') !== '1'
    ) {
      return;
    }

    hasResumedIntentRef.current = true;
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete('resumeIntent');
    window.history.replaceState(
      window.history.state,
      '',
      `${cleanUrl.pathname}${cleanUrl.search}${cleanUrl.hash}`,
    );
    const result = consumeProductIntent(sessionStorage, Date.now());

    if (!result.ok) {
      setResumeIntentFeedback('옵션을 다시 선택해 주세요.');
      return;
    }

    const { intent } = result;
    const matchesProduct = intent.productId === product.id
      && intent.pathname === window.location.pathname;

    if (!matchesProduct) {
      setResumeIntentFeedback('옵션을 다시 선택해 주세요.');
      return;
    }

    if (intent.action === 'wishlist') {
      void executeWishlistAdd();
      return;
    }

    const hasSizes = Boolean(product.sizes?.length);
    const hasColors = Boolean(product.colors?.length);
    const hasValidSize = hasSizes
      ? Boolean(product.sizes?.includes(intent.size))
      : intent.size === '';
    const hasValidColor = hasColors
      ? Boolean(product.colors?.includes(intent.color))
      : intent.color === '';
    const hasValidStock = inStock && intent.quantity <= product.stock;

    if (!hasValidSize || !hasValidColor || !hasValidStock) {
      setResumeIntentFeedback('옵션을 다시 선택해 주세요.');
      return;
    }

    setSelectedSize(intent.size);
    setSelectedColor(intent.color);
    setQuantity(intent.quantity);
    setResumeIntentFeedback(null);

    if (intent.action === 'cart') {
      void executeAddToCart(intent);
      return;
    }

    executeBuyNow(intent);
  }, [executeAddToCart, executeBuyNow, executeWishlistAdd, inStock, product, user]);

  return (
    <div className={styles.container}>
      {/* 상품 이미지 및 기본 정보 */}
      <div className={styles.productInfo}>
        <div className={styles.imageSection}>
          <div className={styles.mainImage}>
            {product.images && product.images.length > 0 ? (
              <Image
                src={currentImageSrc}
                alt={product.name}
                className={styles.productImage}
                onError={() => handleImageError(selectedImageIndex)}
                fill
                sizes="(max-width: 768px) 100vw, 50vw"
                priority
              />
            ) : (
              <div className={styles.noImage}>
                <span>이미지가 없습니다</span>
              </div>
            )}
          </div>
          <div className={styles.thumbnails}>
            {reorderedImages && reorderedImages.map((image, index) => (
              !imageErrors[index] && (
                <button
                  key={index}
                  className={`${styles.thumbnail} ${index === selectedImageIndex ? styles.active : ''}`}
                  onClick={() => setSelectedImageIndex(index)}
                >
                  <Image
                    src={image}
                    alt={`${product.name} ${index + 1}`} 
                    className={styles.thumbnailImage}
                    onError={() => handleImageError(index)}
                    fill
                    sizes="80px"
                  />
                </button>
              )
            ))}
          </div>
          {editorialStory && (
            <a
              className={styles.editorialLink}
              href="#product-tab-detail"
              onClick={() => setActiveTab('detail')}
            >
              착용컷과 상품 디테일 보기
            </a>
          )}
        </div>

        <div className={styles.infoSection}>
          <div className={styles.brand}>{product.brand}</div>
          <h1 className={styles.productName}>{product.name}</h1>
          
          <div className={styles.rating}>
            <div className={styles.stars}>
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} className={i < Math.floor(displayedReviewSummary?.averageRating ?? 0) ? styles.filled : styles.empty}>
                  ★
                </span>
              ))}
            </div>
            <span className={styles.ratingText}>
              {reviewSummaryState.status === 'ready'
                ? `${displayedReviewSummary?.averageRating ?? 0} (${displayedReviewSummary?.totalReviews ?? 0}개 리뷰)`
                : reviewLabel}
            </span>
          </div>

          <div className={styles.tags}>
            {(product.tags || []).map((tag, index) => (
              <span key={index} className={styles.tag}>{tag}</span>
            ))}
          </div>

          <div className={styles.priceSection}>
            {pricing.listPrice > pricing.salePrice && (
              <div className={styles.originalPrice}>
                {pricing.listPrice.toLocaleString()}원
              </div>
            )}
            <div className={styles.currentPrice}>
              {displayPrice.toLocaleString()}원
              {pricing.discountRate > 0 && (
                <span className={styles.saleRate}>{pricing.discountRate}%</span>
              )}
            </div>
          </div>

          {/* 재고 상태 */}
          <div className={styles.stockInfo}>
            {inStock ? (
              <span className={styles.inStock}>재고 있음 ({product.stock}개)</span>
            ) : (
              <span className={styles.outOfStock}>품절</span>
            )}
          </div>

          {/* 옵션 선택 */}
          <div className={styles.options}>
            {/* 사이즈 선택 - 사이즈가 있을 때만 표시 */}
            {product.sizes && product.sizes.length > 0 && (
              <div
                className={styles.optionGroup}
                role="group"
                aria-labelledby={`${optionId}-size`}
                aria-describedby={optionError === 'size' ? optionErrorId : undefined}
              >
                <span id={`${optionId}-size`} className={styles.optionLabel}>사이즈</span>
                {optionError === 'size' && (
                  <p id={optionErrorId} className={styles.optionError} role="alert">{PURCHASE_OPTION_ERRORS.size}</p>
                )}
                <div className={styles.sizeOptions}>
                  {product.sizes.map((size, index) => (
                    <button
                      key={size}
                      ref={index === 0 ? firstSizeButtonRef : undefined}
                      className={`${styles.sizeButton} ${selectedSize === size ? styles.selected : ''}`}
                      aria-pressed={selectedSize === size}
                      onClick={() => {
                        setSelectedSize(size);
                        setOptionError(null);
                      }}
                      disabled={!inStock}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* 색상 선택 - 색상이 있을 때만 표시 */}
            {product.colors && product.colors.length > 0 && (
              <div
                className={styles.optionGroup}
                role="group"
                aria-labelledby={`${optionId}-color`}
                aria-describedby={optionError === 'color' ? optionErrorId : undefined}
              >
                <span id={`${optionId}-color`} className={styles.optionLabel}>색상</span>
                {optionError === 'color' && (
                  <p id={optionErrorId} className={styles.optionError} role="alert">{PURCHASE_OPTION_ERRORS.color}</p>
                )}
                <div className={styles.colorOptions}>
                  {product.colors.map((color, index) => (
                    <button
                      key={color}
                      ref={index === 0 ? firstColorButtonRef : undefined}
                      className={`${styles.colorButton} ${selectedColor === color ? styles.selected : ''}`}
                      aria-pressed={selectedColor === color}
                      onClick={() => {
                        setSelectedColor(color);
                        setOptionError(null);
                      }}
                      title={formatProductOptionValue(color)}
                      aria-label={`${formatProductOptionValue(color)} 색상 선택`}
                      disabled={!inStock}
                      style={{ backgroundColor: getProductColorValue(color) }}
                    />
                  ))}
                </div>
              </div>
            )}

            <div
              className={styles.optionGroup}
              role="group"
              aria-labelledby={`${optionId}-quantity`}
              aria-describedby={optionError === 'quantity' ? optionErrorId : undefined}
            >
              <span id={`${optionId}-quantity`} className={styles.optionLabel}>수량</span>
              {optionError === 'quantity' && (
                <p id={optionErrorId} className={styles.optionError} role="alert">{PURCHASE_OPTION_ERRORS.quantity}</p>
              )}
              <div className={styles.quantitySelector}>
                <button
                  ref={decreaseQuantityButtonRef}
                  className={styles.quantityButton}
                  aria-label={`수량 ${quantity}개 감소`}
                  onClick={() => {
                    setQuantity(Math.max(1, quantity - 1));
                    if (optionError === 'quantity' && quantity - 1 <= product.stock) {
                      setOptionError(null);
                    }
                  }}
                  disabled={!inStock || quantity <= 1}
                >
                  -
                </button>
                <span className={styles.quantityValue}>{quantity}</span>
                <button
                  className={styles.quantityButton}
                  aria-label={`수량 ${quantity}개 증가`}
                  onClick={() => setQuantity(Math.min(product.stock, quantity + 1))}
                  disabled={!inStock || quantity >= product.stock}
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* 구매 버튼 */}
          {resumeIntentFeedback && (
            <p role="status" aria-live="polite">{resumeIntentFeedback}</p>
          )}
          <div className={styles.actions}>
            <button
              className={`${styles.wishlistButton} ${isWishlisted ? styles.wishlisted : ''}`}
              onClick={handleWishlistToggle}
              disabled={isWishlistLoading}
              title={isWishlisted ? '찜 해제' : '찜하기'}
              aria-label={isWishlisted ? '찜 해제' : '찜하기'}
              aria-busy={isWishlistLoading}
            >
              <svg
                className={styles.wishlistIcon}
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>
            <Button
              variant="secondary"
              size="lg"
              onClick={() => handlePurchaseAction('cart')}
              className={styles.cartButton}
              disabled={!inStock || isAddingToCart}
            >
              {isAddingToCart ? '추가 중...' : '장바구니'}
            </Button>
            <Button
              variant="primary"
              size="lg"
              onClick={() => handlePurchaseAction('buy')}
              className={styles.buyButton}
              disabled={!inStock}
            >
              {inStock ? '바로구매' : '품절'}
            </Button>
          </div>

          {/* 상품 정보 요약 */}
          <div className={styles.summary}>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>배송</span>
              <span className={styles.summaryValue}>배송비는 주문서에서 조건에 따라 계산됩니다.</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>반품</span>
              <span className={styles.summaryValue}>자동 반품 처리는 제공하지 않으며 가능 여부와 시점은 보장하지 않습니다.</span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>재고</span>
              <span className={styles.summaryValue}>
                {inStock ? `${product.stock}개` : '품절'}
              </span>
            </div>
            <div className={styles.summaryItem}>
              <span className={styles.summaryLabel}>SKU</span>
              <span className={styles.summaryValue}>{product.sku}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 연관 상품 */}
      {relatedProducts.length > 0 && (
        <div className={styles.relatedProducts}>
          <h2 className={styles.sectionTitle}>관련 상품</h2>
          <div className={styles.relatedGrid}>
            {relatedProducts.map(relatedProduct => (
              <ProductCard
                key={relatedProduct.id}
                id={relatedProduct.id}
                name={relatedProduct.name}
                brand={relatedProduct.brand}
                price={relatedProduct.price}
                originalPrice={relatedProduct.originalPrice}
                isNew={relatedProduct.isNew}
                isSale={relatedProduct.isSale}
                saleRate={relatedProduct.saleRate}
                rating={relatedProduct.rating}
                reviewCount={relatedProduct.reviewCount}
                image={relatedProduct.mainImage || relatedProduct.images[0]} // 대표 이미지 우선 사용
                stock={relatedProduct.stock}
              />
            ))}
          </div>
        </div>
      )}

      {/* 상세 정보 탭 */}
      <div className={styles.detailTabs}>
        <div className={styles.tabHeaders} role="tablist" aria-label="상품 상세 정보">
          <button
            ref={(node) => { tabRefs.current.detail = node; }}
            id="product-tab-detail"
            role="tab"
            aria-selected={activeTab === 'detail'}
            aria-controls="product-panel-detail"
            tabIndex={activeTab === 'detail' ? 0 : -1}
            className={`${styles.tabHeader} ${styles.detailTab} ${activeTab === 'detail' ? styles.active : ''}`}
            onClick={() => setActiveTab('detail')}
            onKeyDown={(event) => handleTabKeyDown(event, 'detail')}
          >
            상품상세
          </button>
          <button
            ref={(node) => { tabRefs.current.size = node; }}
            id="product-tab-size"
            role="tab"
            aria-selected={activeTab === 'size'}
            aria-controls="product-panel-size"
            tabIndex={activeTab === 'size' ? 0 : -1}
            className={`${styles.tabHeader} ${activeTab === 'size' ? styles.active : ''}`}
            onClick={() => setActiveTab('size')}
            onKeyDown={(event) => handleTabKeyDown(event, 'size')}
          >
            사이즈 가이드
          </button>
          <button
            ref={(node) => { tabRefs.current.review = node; }}
            id="product-tab-review"
            role="tab"
            aria-selected={activeTab === 'review'}
            aria-controls="product-panel-review"
            tabIndex={activeTab === 'review' ? 0 : -1}
            className={`${styles.tabHeader} ${activeTab === 'review' ? styles.active : ''}`}
            onClick={() => setActiveTab('review')}
            onKeyDown={(event) => handleTabKeyDown(event, 'review')}
          >
            {reviewLabel}
          </button>
          <button
            ref={(node) => { tabRefs.current.qna = node; }}
            id="product-tab-qna"
            role="tab"
            aria-selected={activeTab === 'qna'}
            aria-controls="product-panel-qna"
            tabIndex={activeTab === 'qna' ? 0 : -1}
            className={`${styles.tabHeader} ${activeTab === 'qna' ? styles.active : ''}`}
            onClick={() => setActiveTab('qna')}
            onKeyDown={(event) => handleTabKeyDown(event, 'qna')}
          >
            Q&A
          </button>
        </div>

        <div className={styles.tabContent}>
          {activeTab === 'detail' && (
            <div
              id="product-panel-detail"
              role="tabpanel"
              aria-labelledby="product-tab-detail"
              className={styles.detailContent}
            >
              {editorialStory && (
                <ProductDetailEditorial
                  key={editorialStory.basePath}
                  productName={product.name}
                  story={editorialStory}
                />
              )}
              <h3>상품 정보</h3>
              <p>{product.description}</p>
              
              <div className={styles.productDetails}>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>소재</span>
                  <span className={styles.detailValue}>{formatProductOptionValue(product.details?.material)}</span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>원산지</span>
                  <span className={styles.detailValue}>{product.details?.origin || '정보 없음'}</span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>제조사</span>
                  <span className={styles.detailValue}>{product.details?.manufacturer || '정보 없음'}</span>
                </div>
                <div className={styles.detailItem}>
                  <span className={styles.detailLabel}>취급주의사항</span>
                  <span className={styles.detailValue}>{product.details?.precautions || '정보 없음'}</span>
                </div>
              </div>

              {detailImages.length > 0 && (
                <div className={styles.detailImages}>
                  {detailImages.map((image, index) => (
                    <Image
                      key={image}
                      src={image}
                      alt={`${product.name} 상세 이미지 ${index + 1}`}
                      className={styles.detailImage}
                      width={1080}
                      height={1440}
                      sizes="100vw"
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'size' && (
            <div
              id="product-panel-size"
              role="tabpanel"
              aria-labelledby="product-tab-size"
              className={styles.sizeGuide}
            >
              <h3>사이즈 가이드</h3>
              {hasRegisteredSizeMeasurements ? (
                <div className={styles.sizeTable}>
                  <table>
                    <thead>
                      <tr>
                        <th>사이즈</th>
                        {Object.values(sizeMeasurements)[0] && Object.keys(Object.values(sizeMeasurements)[0]).map(key => (
                          <th key={key}>
                            {key === 'chest' ? '가슴둘레' :
                             key === 'length' ? '총장' :
                             key === 'shoulder' ? '어깨너비' :
                             key === 'waist' ? '허리둘레' :
                             key === 'thigh' ? '허벅지둘레' :
                             key === 'width' ? '너비' :
                             key === 'height' ? '높이' : key}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(sizeMeasurements).map(([size, measurements]) => (
                        <tr key={size}>
                          <td>{size}</td>
                          {Object.entries(measurements).map(([key, value]) => (
                            <td key={key}>{value ? `${value}cm` : '-'}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p>등록된 실측 치수 정보가 없습니다.</p>
              )}
            </div>
          )}

          {activeTab === 'review' && (
            <div id="product-panel-review" role="tabpanel" aria-labelledby="product-tab-review">
              <ProductReviews key={product.id} productId={product.id} demoReviews={demoReviews} />
            </div>
          )}

          {activeTab === 'qna' && (
            <div
              id="product-panel-qna"
              role="tabpanel"
              aria-labelledby="product-tab-qna"
              className={styles.qnaContent}
            >
              <h3>상품 Q&A</h3>
              <p>공개 문의와 답변을 확인할 수 있습니다. 비밀글은 작성자와 관리자만 볼 수 있습니다.</p>
              {isProductQnAsLoading ? (
                <p role="status">상품 문의를 불러오는 중입니다.</p>
              ) : productQnAsError ? (
                <p role="alert">{productQnAsError}</p>
              ) : productQnAs.length === 0 ? (
                <p>등록된 공개 상품 문의가 없습니다.</p>
              ) : (
                <ul className={styles.qnaList}>
                  {productQnAs.map((qna) => (
                    <li key={qna.id} className={styles.qnaItem}>
                      <strong>{qna.title}</strong>
                      <span>{qna.status === 'answered' ? '답변 완료' : '답변 대기'}</span>
                      {qna.answer && <p>{qna.answer.content}</p>}
                    </li>
                  ))}
                </ul>
              )}
              <Button
                variant="primary"
                className={styles.inquiryButton}
                onClick={() => router.push(
                  `/qna/write?productId=${encodeURIComponent(product.id)}&productName=${encodeURIComponent(product.name)}`
                )}
              >
                문의하기
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
