"use client";

import { publishFeedback } from '@/shared/utils/feedback';
import { useState, useEffect, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { arrayUnion, doc, serverTimestamp, updateDoc } from "firebase/firestore";
import PageHeader from "../../_components/PageHeader";
import AsyncStatePanel from "../../_components/AsyncStatePanel";
import { useAuth } from "@/context/authProvider";
import { useCoupon } from "@/context/couponProvider";
import { OrderService } from "@/shared/services/orderService";
import { db } from "@/shared/libs/firebase/firebase";
import { usePointBalance } from "@/shared/hooks/usePoint";
import { useAvailableOrderCoupons } from "@/shared/hooks/useAvailableOrderCoupons";
import { COMMERCE_POLICY } from "@/shared/constants/commercePolicy";
import { calculateOrderPreview, getCouponAvailability } from "@/shared/utils/orderPricing";
import { refreshPostPurchaseState } from "@/shared/utils/postPurchaseSync";
import { CheckoutDraft, parseCheckoutDraft } from "./checkoutDraft";
import {
  buildCheckoutDeliveryAddresses,
  createManualDeliveryAddress,
  DeliveryAddress,
  ManualDeliveryAddressErrors,
  ManualDeliveryAddressInput,
  validateManualDeliveryAddress,
} from "./deliveryAddress";
import styles from "./page.module.css";

const paymentMethods = [
  { value: "card", label: "카드 결제" },
  { value: "bank", label: "무통장입금" },
  { value: "virtual", label: "가상계좌" },
  { value: "phone", label: "휴대폰 결제" },
] as const;

const addressLabels: Record<string, string> = {
  default: "기본 배송지",
  office: "회사 배송지",
};

export default function CheckoutPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, userData, loading: authLoading } = useAuth();
  const {
    userCoupons,
    userCouponsReady,
    loading: couponLoading,
    error: couponError,
    refreshUserCoupons,
    getAvailableCouponsForOrder,
  } = useCoupon();
  const { data: pointBalanceData } = usePointBalance();
  const pointBalance = pointBalanceData?.pointBalance ?? 0;

  const [orderData, setOrderData] = useState<CheckoutDraft | null>(null);
  const [selectedCouponId, setSelectedCouponId] = useState("");
  const [selectedAddress, setSelectedAddress] = useState<DeliveryAddress | null>(null);
  const [useManualAddress, setUseManualAddress] = useState(false);
  const [manualAddress, setManualAddress] = useState<ManualDeliveryAddressInput>({
    name: "집",
    recipient: "",
    phone: "",
    address: "",
    detailAddress: "",
    zipCode: "",
  });
  const [manualAddressErrors, setManualAddressErrors] = useState<ManualDeliveryAddressErrors>({});
  const [saveManualAddress, setSaveManualAddress] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<(typeof paymentMethods)[number]["value"]>("card");
  const [usePoints, setUsePoints] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [completedOrderId, setCompletedOrderId] = useState<string | null>(null);
  const [agreesToDemoOrder, setAgreesToDemoOrder] = useState(false);
  const [checkoutRecoveryReason, setCheckoutRecoveryReason] = useState<string | null>(null);
  const submissionLockRef = useRef(false);

  const addresses = useMemo(
    () => buildCheckoutDeliveryAddresses(userData),
    [userData]
  );

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/auth/login?redirect=/orders/checkout");
      return;
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    const savedOrderData = sessionStorage.getItem("orderData");
    const result = parseCheckoutDraft(savedOrderData);
    if (!result.ok) {
      setCheckoutRecoveryReason(result.reason);
      return;
    }

    setCheckoutRecoveryReason(null);
    setOrderData(result.draft);
    setSelectedCouponId(result.draft.selectedCoupon || "");
  }, []);

  useEffect(() => {
    if (addresses.length === 0) {
      setSelectedAddress(null);
      setUseManualAddress(true);
      return;
    }

    setSelectedAddress((currentAddress) => {
      const defaultAddress = addresses.find((address) => address.isDefault) || addresses[0] || null;
      if (!currentAddress) {
        return defaultAddress;
      }

      return addresses.find((address) => address.id === currentAddress.id) || defaultAddress;
    });
  }, [addresses]);

  useEffect(() => {
    setManualAddress((current) => ({
      ...current,
      recipient: current.recipient || (typeof userData?.name === "string" ? userData.name : user?.displayName || ""),
      phone: current.phone || (typeof userData?.phone === "string" ? userData.phone : ""),
    }));
  }, [user?.displayName, userData]);

  const pricingItems = useMemo(() => orderData?.items.map((item) => ({
    productId: item.productId,
    originalPrice: item.originalPrice ?? item.price + (item.discountAmount ?? 0),
    salePrice: item.salePrice ?? item.price,
    price: item.price,
    discountAmount: item.discountAmount,
    quantity: item.quantity,
    isAvailable: true,
  })) ?? [], [orderData]);
  const couponLookupAmount = pricingItems.reduce(
    (sum, item) => sum + Math.max(0, Math.floor(item.price)) * Math.max(0, Math.floor(item.quantity)),
    0,
  );
  const orderCouponState = useAvailableOrderCoupons({
    enabled: Boolean(user && orderData),
    orderAmount: couponLookupAmount,
    overviewCoupons: userCoupons,
    loadAvailableCoupons: getAvailableCouponsForOrder,
  });
  const checkoutCoupons = orderCouponState.coupons;
  const selectedCouponView = checkoutCoupons.find((coupon) => coupon.id === selectedCouponId) || null;
  const orderPreview = useMemo(() => {
    if (!orderData) {
      return null;
    }

    return calculateOrderPreview({
      items: pricingItems,
      deliveryOption: orderData.deliveryOption,
      selectedCoupon: selectedCouponView,
      requestedPointAmount: usePoints,
      pointBalance,
    });
  }, [orderData, pointBalance, pricingItems, selectedCouponView, usePoints]);

  const subtotal = orderPreview?.subtotal ?? 0;
  const originalSubtotal = orderPreview?.originalSubtotal ?? 0;
  const discountAmount = orderPreview?.productDiscountAmount ?? 0;
  const couponDiscount = orderPreview?.couponDiscount ?? 0;
  const deliveryFee = orderPreview?.deliveryFee ?? 0;
  const maxUsablePoints = orderPreview?.maxUsablePoints ?? 0;
  const finalAmount = orderPreview?.finalAmount ?? 0;
  const selectedCouponAvailability = selectedCouponView
    ? getCouponAvailability(selectedCouponView, subtotal)
    : null;
  let couponSelectionMessage: string | null = null;
  if (orderCouponState.loading) {
    couponSelectionMessage = selectedCouponId
      ? "저장된 쿠폰을 포함한 사용 가능한 쿠폰을 확인하는 중입니다. 확인이 끝날 때까지 주문할 수 없습니다."
      : "사용 가능한 쿠폰을 확인하는 중입니다. 확인이 끝날 때까지 주문할 수 없습니다.";
  } else if (selectedCouponId) {
    if (selectedCouponView && !selectedCouponAvailability?.usable) {
      couponSelectionMessage = "선택한 쿠폰을 현재 주문에 사용할 수 없습니다. 다른 쿠폰을 선택해주세요.";
    } else if (!selectedCouponView && orderCouponState.error) {
      couponSelectionMessage = "사용 가능한 쿠폰 전체를 불러오지 못했습니다. 쿠폰 없이 주문하려면 '쿠폰을 선택하지 않음'을 선택해주세요.";
    } else if (!selectedCouponView && couponLoading && !userCouponsReady) {
      couponSelectionMessage = "저장된 쿠폰 정보를 확인하는 중입니다. 확인이 끝날 때까지 주문할 수 없습니다.";
    } else if (!selectedCouponView && couponError) {
      couponSelectionMessage = "쿠폰 정보를 불러오지 못했습니다. 다시 불러오거나 쿠폰 없이 주문할지 선택해주세요.";
    } else if (!selectedCouponView && (!orderCouponState.ready || !userCouponsReady)) {
      couponSelectionMessage = "저장된 쿠폰 정보가 아직 확인되지 않았습니다. 쿠폰 없이 주문할지 선택해주세요.";
    } else if (!selectedCouponView) {
      couponSelectionMessage = "저장된 쿠폰을 확인할 수 없습니다. 쿠폰 없이 주문하려면 '쿠폰을 선택하지 않음'을 선택해주세요.";
    }
  }

  const handlePointChange = (raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed)) {
      setUsePoints(0);
      return;
    }
    setUsePoints(Math.max(0, Math.min(maxUsablePoints, Math.floor(parsed))));
  };

  const handleManualAddressChange = (field: keyof ManualDeliveryAddressInput, value: string) => {
    setManualAddress((current) => ({ ...current, [field]: value }));
    setManualAddressErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleCompleteOrder = async () => {
    if (submissionLockRef.current) {
      return;
    }

    if (!user || !orderData || !agreesToDemoOrder) {
      publishFeedback({ message: "필수 정보를 입력해주세요.", tone: 'error' });
      return;
    }

    if (!orderData.items.length) {
      publishFeedback({ message: "주문 대상 상품이 없습니다.", tone: 'error' });
      return;
    }

    if (couponSelectionMessage) {
      publishFeedback(couponSelectionMessage);
      return;
    }

    let deliveryAddress: DeliveryAddress;
    if (useManualAddress) {
      const errors = validateManualDeliveryAddress(manualAddress);
      if (Object.keys(errors).length > 0) {
        setManualAddressErrors(errors);
        return;
      }

      const addressId = typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `checkout-${Date.now()}`;
      deliveryAddress = createManualDeliveryAddress(manualAddress, addressId, addresses.length === 0);
    } else if (selectedAddress) {
      deliveryAddress = selectedAddress;
    } else {
      publishFeedback({ message: "배송지를 선택해주세요.", tone: 'error' });
      return;
    }

    submissionLockRef.current = true;
    setIsProcessing(true);
    let response;
    try {
      response = await OrderService.createOrder({
        items: orderData.items.map((item) => ({
          productId: item.productId,
          id: item.id,
          size: item.size,
          color: item.color,
          quantity: item.quantity,
        })),
        deliveryAddress: {
          id: deliveryAddress.id,
          name: deliveryAddress.name,
          recipient: deliveryAddress.recipient,
          phone: deliveryAddress.phone,
          address: deliveryAddress.address,
          detailAddress: deliveryAddress.detailAddress,
          zipCode: deliveryAddress.zipCode,
          isDefault: deliveryAddress.isDefault,
        },
        paymentMethod,
        deliveryOption: orderData.deliveryOption,
        selectedCoupon: orderPreview?.usableCoupon?.id || undefined,
        requestedPointAmount: orderPreview?.pointUsed ?? usePoints,
      });
    } catch (error) {
      console.error("order create failed:", error);
      publishFeedback({ message: "주문 생성에 실패했습니다.", tone: 'error' });
      submissionLockRef.current = false;
      setIsProcessing(false);
      return;
    }

    setCompletedOrderId(response.orderId);

    if (useManualAddress && saveManualAddress) {
      try {
        await updateDoc(doc(db, "users", user.uid), {
          addresses: arrayUnion(deliveryAddress),
          updatedAt: serverTimestamp(),
        });
      } catch (saveError) {
        console.error("delivery address save failed:", saveError);
        publishFeedback("주문은 완료됐지만 입력한 배송지는 저장하지 못했습니다.");
      }
    }

    try {
      sessionStorage.setItem("orderResult", JSON.stringify({ orderId: response.orderId }));
    } catch (storageError) {
      console.error("order result storage failed:", storageError);
    }
    try {
      sessionStorage.removeItem("orderData");
    } catch (storageError) {
      console.error("order draft removal failed:", storageError);
    }
    try {
      const refreshSummary = await refreshPostPurchaseState({
        queryClient,
        userId: user.uid,
        refreshUserCoupons,
      });
      if (refreshSummary.failed > 0) {
        console.error("post-purchase state refresh failed:", refreshSummary);
      }
    } catch (refreshError) {
      console.error("post-purchase state refresh failed:", refreshError);
    }
    try {
      await router.push(`/orders/complete?orderId=${encodeURIComponent(response.orderId)}`);
    } catch (navigationError) {
      console.error("order completion navigation failed:", navigationError);
    } finally {
      setIsProcessing(false);
    }
  };

  if (authLoading || !user) {
    return (
      <AsyncStatePanel
        kind="loading"
        title="로그인과 주문 정보를 확인하고 있습니다."
        headingLevel="h1"
      />
    );
  }

  if (checkoutRecoveryReason) {
    return (
      <div className={styles.container}>
        <PageHeader
          title="데모 주문서"
          description="주문 정보를 다시 확인해주세요"
          breadcrumb={[
            { label: "홈", href: "/" },
            { label: "장바구니", href: "/orders/cart" },
            { label: "데모 주문서" },
          ]}
        />
        <div className={styles.content}>
          <AsyncStatePanel
            kind="error"
            title="주문 정보를 불러올 수 없습니다"
            description="장바구니에서 주문할 상품을 다시 선택하면 데모 주문을 이어갈 수 있습니다."
            primaryAction={{ label: "장바구니로 돌아가기", href: "/orders/cart" }}
          />
        </div>
      </div>
    );
  }

  if (!orderData) {
    return (
      <AsyncStatePanel
        kind="loading"
        title="주문 정보를 확인하고 있습니다."
        headingLevel="h1"
      />
    );
  }

  return (
    <div className={styles.container}>
      <PageHeader
        title="데모 주문서"
        description="상품과 배송 정보를 확인하고 데모 주문을 기록하세요."
        breadcrumb={[
          { label: "홈", href: "/" },
          { label: "장바구니", href: "/orders/cart" },
          { label: "데모 주문서" },
        ]}
      />
      <div className={styles.content}>
        <div className={styles.checkoutLayout}>
          <div className={styles.orderSection}>
            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>상품</h3>
              <div className={styles.orderItems}>
                {orderData.items.map((item) => (
                  <div key={`${item.productId}-${item.size}-${item.color}`} className={styles.orderItem}>
                    <div className={styles.itemInfo}>
                      {item.brand && <div className={styles.itemBrand}>{item.brand}</div>}
                      <div className={styles.itemName}>{item.productName || item.productId}</div>
                      <div className={styles.itemOptions}>{item.color} / {item.size} / 수량 {item.quantity}</div>
                    </div>
                    <div className={styles.itemPrice}>
                      {(Math.max(0, item.price) * item.quantity).toLocaleString()}원
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className={styles.section} aria-labelledby="checkout-address-title" aria-describedby="checkout-address-notice">
              <h3 id="checkout-address-title" className={styles.sectionTitle}>배송 주소</h3>
              <p id="checkout-address-notice" className={styles.paymentNotice}>
                배송지 정보는 주문 내역과 함께 {COMMERCE_POLICY.demo.dataStore}에 저장됩니다. 내 배송지에 추가하는 것은 선택 사항입니다.
              </p>
              <div className={styles.addressList}>
                {addresses.map((address) => (
                  <label key={address.id} className={styles.addressOption}>
                    <input
                      type="radio"
                      name="address"
                      checked={!useManualAddress && selectedAddress?.id === address.id}
                      onChange={() => {
                        setSelectedAddress(address);
                        setUseManualAddress(false);
                      }}
                    />
                    <div className={styles.addressContent}>
                      <div className={styles.addressHeader}>
                        <span className={styles.addressName}>{addressLabels[address.name] || address.name}</span>
                      </div>
                      <div className={styles.addressRecipient}>{address.recipient} | {address.phone}</div>
                      <div className={styles.addressLocation}>
                        {`(${address.zipCode}) ${address.address} ${address.detailAddress}`}
                      </div>
                    </div>
                  </label>
                ))}
                <label className={styles.addressOption}>
                  <input
                    type="radio"
                    name="address"
                    checked={useManualAddress}
                    onChange={() => setUseManualAddress(true)}
                  />
                  <span className={styles.addressName}>새 배송지 입력</span>
                </label>
                {useManualAddress && (
                  <div className={styles.manualAddressForm}>
                    <div className={styles.addressFieldRow}>
                      <label className={styles.addressField}>
                        <span>배송지명</span>
                        <input
                          type="text"
                          aria-label="배송지명"
                          value={manualAddress.name}
                          onChange={(event) => handleManualAddressChange("name", event.target.value)}
                        />
                        {manualAddressErrors.name && <span role="alert" className={styles.addressError}>{manualAddressErrors.name}</span>}
                      </label>
                      <label className={styles.addressField}>
                        <span>받는 분</span>
                        <input
                          type="text"
                          aria-label="받는 분"
                          value={manualAddress.recipient}
                          onChange={(event) => handleManualAddressChange("recipient", event.target.value)}
                        />
                        {manualAddressErrors.recipient && <span role="alert" className={styles.addressError}>{manualAddressErrors.recipient}</span>}
                      </label>
                    </div>
                    <div className={styles.addressFieldRow}>
                      <label className={styles.addressField}>
                        <span>연락처</span>
                        <input
                          type="tel"
                          aria-label="연락처"
                          placeholder="010-1234-5678"
                          value={manualAddress.phone}
                          onChange={(event) => handleManualAddressChange("phone", event.target.value)}
                        />
                        {manualAddressErrors.phone && <span role="alert" className={styles.addressError}>{manualAddressErrors.phone}</span>}
                      </label>
                      <label className={styles.addressField}>
                        <span>우편번호</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label="우편번호"
                          value={manualAddress.zipCode}
                          onChange={(event) => handleManualAddressChange("zipCode", event.target.value)}
                        />
                        {manualAddressErrors.zipCode && <span role="alert" className={styles.addressError}>{manualAddressErrors.zipCode}</span>}
                      </label>
                    </div>
                    <label className={styles.addressField}>
                      <span>주소</span>
                      <input
                        type="text"
                        aria-label="주소"
                        value={manualAddress.address}
                        onChange={(event) => handleManualAddressChange("address", event.target.value)}
                      />
                      {manualAddressErrors.address && <span role="alert" className={styles.addressError}>{manualAddressErrors.address}</span>}
                    </label>
                    <label className={styles.addressField}>
                      <span>상세 주소</span>
                      <input
                        type="text"
                        aria-label="상세 주소"
                        value={manualAddress.detailAddress}
                        onChange={(event) => handleManualAddressChange("detailAddress", event.target.value)}
                      />
                    </label>
                    <label className={styles.saveAddressCheck}>
                      <input
                        type="checkbox"
                        checked={saveManualAddress}
                        onChange={(event) => setSaveManualAddress(event.target.checked)}
                      />
                      <span>입력한 배송지를 내 배송지에 추가</span>
                    </label>
                  </div>
                )}
              </div>
            </section>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>결제 방식 (데모)</h3>
              <p className={styles.paymentNotice}>
                선택한 결제 방식은 데모 주문 기록에만 사용합니다.
              </p>
              <div className={styles.paymentMethods}>
                {paymentMethods.map((method) => (
                  <label key={method.value} className={styles.paymentMethod}>
                    <input
                      type="radio"
                      name="payment"
                      value={method.value}
                      checked={paymentMethod === method.value}
                      onChange={() => setPaymentMethod(method.value)}
                    />
                    <span className={styles.methodLabel}>{method.label}</span>
                  </label>
                ))}
              </div>
            </section>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>쿠폰</h3>
              <label>
                <span>쿠폰 선택</span>
                <select
                  aria-label="쿠폰 선택"
                  aria-describedby={couponSelectionMessage ? "checkout-coupon-status" : undefined}
                  value={selectedCouponId}
                  onChange={(event) => setSelectedCouponId(event.target.value)}
                  disabled={orderCouponState.loading}
                >
                  <option value="">쿠폰을 선택하지 않음</option>
                  {selectedCouponId && !selectedCouponView && (
                    <option value={selectedCouponId} disabled>
                      {orderCouponState.loading || couponLoading ? "저장된 쿠폰 확인 중" : "저장된 쿠폰 확인 필요"}
                    </option>
                  )}
                  {checkoutCoupons.map((coupon) => {
                    const availability = getCouponAvailability(coupon, subtotal);
                    const reason = availability.reason === "expired"
                      ? "기간 만료"
                      : availability.reason === "minimum"
                        ? `최소 주문금액 ${coupon.coupon.minOrderAmount?.toLocaleString("ko-KR")}원`
                        : availability.reason === "inactive"
                          ? "사용 중지"
                          : availability.reason === "used"
                            ? "사용 불가"
                            : "";
                    return (
                      <option key={coupon.id} value={coupon.id} disabled={!availability.usable}>
                        {coupon.coupon.name}{reason ? ` (${reason})` : ""}
                      </option>
                    );
                  })}
                </select>
              </label>
              {couponSelectionMessage && (
                <p id="checkout-coupon-status" role="alert" className={styles.pointNote}>
                  {couponSelectionMessage}
                </p>
              )}
              {!selectedCouponId && orderCouponState.error && (
                <p role="status" className={styles.pointNote}>
                  사용 가능한 쿠폰 전체를 불러오지 못했습니다. 쿠폰 없이 주문은 계속할 수 있습니다.
                </p>
              )}
            </section>

            <section className={styles.section}>
              <h3 className={styles.sectionTitle}>포인트 사용</h3>
              <div className={styles.pointSection}>
                <div className={styles.pointInfo}>
                  <span>가용 포인트: {pointBalance.toLocaleString()}원</span>
                  <span className={styles.pointNote}>
                    보유 포인트와 쿠폰·배송비 적용 후 포인트 사용 전 주문 금액 중 작은 금액까지 사용할 수 있습니다. (최대 {maxUsablePoints.toLocaleString()}원)
                  </span>
                </div>
                <div className={styles.pointInput}>
                  <input
                    type="number"
                    value={usePoints}
                    onChange={(event) => handlePointChange(event.target.value)}
                    max={maxUsablePoints}
                  />
                  <button type="button" className={styles.maxButton} onClick={() => setUsePoints(maxUsablePoints)}>
                    전액 사용
                  </button>
                </div>
              </div>
            </section>
          </div>

          <aside className={styles.paymentSummary}>
            <div className={styles.summaryContent}>
              <h3 className={styles.summaryTitle}>주문 요약</h3>
              <div className={styles.summaryItems}>
                <div className={styles.summaryItem}>
                  <span>상품 금액</span>
                  <span>{originalSubtotal.toLocaleString()}원</span>
                </div>
                <div className={styles.summaryItem}>
                  <span>상품 할인</span>
                  <span>-{discountAmount.toLocaleString()}원</span>
                </div>
                {couponDiscount > 0 && (
                  <div className={styles.summaryItem}>
                    <span>쿠폰 할인</span>
                    <span>-{couponDiscount.toLocaleString()}원</span>
                  </div>
                )}
                <div className={styles.summaryItem}>
                  <span>배송비</span>
                  <span>{deliveryFee ? `${deliveryFee.toLocaleString()}원` : "무료"}</span>
                </div>
                <div className={styles.summaryItem}>
                  <span>포인트 사용</span>
                  <span>-{usePoints.toLocaleString()}원</span>
                </div>
                <div className={styles.summaryDivider} />
                <div className={styles.totalAmount}>
                  <span>데모 주문 금액</span>
                  <span>{finalAmount.toLocaleString()}원</span>
                </div>
              </div>

              <label className={styles.termsCheck}>
                <input
                  type="checkbox"
                  checked={agreesToDemoOrder}
                  onChange={(event) => setAgreesToDemoOrder(event.target.checked)}
                />
                <span>데모 주문 기록에 동의합니다</span>
              </label>

              <p id="checkout-submit-notice" className={styles.paymentNotice}>
                실제 결제·배송 없이 데모 주문만 기록합니다.
              </p>
              <button
                className={styles.checkoutButton}
                onClick={handleCompleteOrder}
                aria-describedby="checkout-submit-notice"
                disabled={
                  !agreesToDemoOrder
                  || isProcessing
                  || Boolean(completedOrderId)
                  || Boolean(couponSelectionMessage)
                }
              >
                {completedOrderId
                  ? "데모 주문 기록 완료"
                  : isProcessing
                    ? "데모 주문 기록 중..."
                    : "데모 주문 기록하기"}
              </button>

              {completedOrderId && (
                <div role="status" className={styles.paymentNotice}>
                  <p>데모 주문이 기록되었습니다. 화면이 이동하지 않으면 아래 링크를 이용해주세요.</p>
                  <Link href={`/orders/complete?orderId=${encodeURIComponent(completedOrderId)}`}>
                    주문 완료 화면으로 이동
                  </Link>
                </div>
              )}

              <Link href="/orders/cart" className={styles.backButton}>
                뒤로가기
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
