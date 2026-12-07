"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import AsyncStatePanel from "../../_components/AsyncStatePanel";
import PageHeader from "../../_components/PageHeader";
import { Order, OrderItem } from "@/shared/types/order";
import { useAuth } from "@/context/authProvider";
import { OrderService } from "@/shared/services/orderService";
import styles from "./page.module.css";

const orderLookupErrors = {
  missingId: {
    title: "확인할 주문번호가 없습니다",
    description: "내 주문 내역에서 데모 주문을 확인해 주세요.",
  },
  notFound: {
    title: "주문 내역을 찾을 수 없습니다",
    description: "주문번호를 확인하거나 내 주문 내역에서 찾아보세요.",
  },
  requestFailed: {
    title: "주문 내역을 불러오지 못했습니다",
    description: "주문을 다시 접수하기 전에 다시 확인하거나 내 주문 내역을 확인해 주세요.",
  },
} as const;

type OrderCompleteState =
  | { status: "loading" }
  | { status: "error"; reason: keyof typeof orderLookupErrors }
  | { status: "success"; order: Order };

const loadingState: OrderCompleteState = { status: "loading" };
const orderHistoryAction = { label: "내 주문 내역", href: "/mypage/order-list" };

function getStoredOrderId(): string | null {
  try {
    const savedOrderResult = sessionStorage.getItem("orderResult");
    const parsed = savedOrderResult ? JSON.parse(savedOrderResult) as { orderId?: unknown } : null;
    return typeof parsed?.orderId === "string" && parsed.orderId.trim() ? parsed.orderId : null;
  } catch {
    return null;
  }
}

function OrderLoadingState() {
  return (
    <div className={styles.container}>
      <div className={styles.content}>
        <AsyncStatePanel kind="loading" title="주문 정보를 불러오는 중입니다." headingLevel="h1" />
      </div>
    </div>
  );
}

function formatCurrency(value: number) {
  return `${Number(value || 0).toLocaleString()}원`;
}

function formatDate(value: Date) {
  return value?.toLocaleString("ko-KR");
}

function getPaymentMethodText(method: string | undefined) {
  switch (method) {
    case "card":
      return "카드";
    case "bank":
      return "계좌";
    case "virtual":
      return "가상계좌";
    case "phone":
      return "휴대폰";
    default:
      return method || "미지정";
  }
}

function OrderCompleteContent() {
  const router = useRouter();
  const params = useSearchParams();
  const { user, loading: authLoading } = useAuth();
  const userId = user?.uid;
  const orderId = params.get("orderId");
  const [state, setState] = useState<OrderCompleteState>(loadingState);
  const [lookupAttempt, setLookupAttempt] = useState(0);

  useEffect(() => {
    setState(loadingState);
    if (authLoading) {
      return;
    }

    if (!userId) {
      router.push("/auth/login");
      return;
    }

    const targetOrderId = orderId || getStoredOrderId();
    if (!targetOrderId) {
      setState({ status: "error", reason: "missingId" });
      return;
    }

    let active = true;
    const loadOrder = async () => {
      let order: Order | null;

      try {
        order = await OrderService.getOrder(targetOrderId);
      } catch {
        if (active) {
          setState({ status: "error", reason: "requestFailed" });
        }
        return;
      }

      if (!active) return;
      if (!order) {
        setState({ status: "error", reason: "notFound" });
        return;
      }

      setState({ status: "success", order });
      if (getStoredOrderId() === targetOrderId) {
        try {
          sessionStorage.removeItem("orderResult");
        } catch {
          // 주문 조회는 세션 저장소 접근과 별개로 완료된다.
        }
      }
    };

    void loadOrder();
    return () => { active = false; };
  }, [authLoading, lookupAttempt, orderId, userId, router]);

  const order = state.status === "success" ? state.order : null;
  const hasVerifiedCouponDiscount = Boolean(order?.userCouponId && order.discountAmount && order.discountAmount > 0);

  const itemsSubTotal = useMemo(() => {
    if (!order) return "0원";
    return formatCurrency(
      (order.products || []).reduce((sum: number, item: OrderItem) => {
        return sum + Number(item.price || 0) * Number(item.quantity || 0);
      }, 0)
    );
  }, [order]);

  if (state.status === "loading" || authLoading || !userId) {
    return <OrderLoadingState />;
  }

  if (state.status === "error") {
    const canRetry = state.reason !== "missingId";
    return (
      <div className={styles.container}>
        <div className={styles.content}>
          <AsyncStatePanel
            kind="error"
            {...orderLookupErrors[state.reason]}
            headingLevel="h1"
            primaryAction={canRetry
              ? { label: "다시 확인", onClick: () => setLookupAttempt((attempt) => attempt + 1) }
              : orderHistoryAction}
            secondaryAction={canRetry ? orderHistoryAction : undefined}
          />
        </div>
      </div>
    );
  }

  if (!order) {
    return null;
  }

  return (
    <div className={styles.container}>
      <PageHeader
        title="데모 주문 완료"
        breadcrumb={[
          { label: "홈", href: "/" },
          { label: "데모 주문 완료" },
        ]}
      />

      <div className={styles.content}>
        <div className={styles.completeCard}>
          <div className={styles.successSection}>
            <h2 className={styles.successTitle}>주문이 기록되었습니다</h2>
            <p className={styles.successMessage}>주문번호: <strong>{order.orderNumber}</strong></p>
            <p className={styles.successDescription}>
              실제 결제·배송 없이 데모 주문이 기록되었습니다.
            </p>
          </div>

          <div className={styles.orderInfo}>
            <h3 className={styles.sectionTitle}>주문 요약</h3>
            <div className={styles.infoGrid}>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>주문번호</span>
                <span className={styles.infoValue}>{order.orderNumber}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>주문일</span>
                <span className={styles.infoValue}>{formatDate(order.createdAt)}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>상품가 합계</span>
                <span className={styles.infoValue}>{itemsSubTotal}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>배송비</span>
                <span className={styles.infoValue}>{formatCurrency(order.deliveryFee || 0)}</span>
              </div>
              {hasVerifiedCouponDiscount && (
                <div className={styles.infoItem}>
                  <span className={styles.infoLabel}>쿠폰 할인</span>
                  <span className={styles.infoValue}>-{formatCurrency(order.discountAmount || 0)}</span>
                </div>
              )}
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>포인트 사용</span>
                <span className={styles.infoValue}>-{formatCurrency(order.pointUsed || 0)}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>결제 방식 (데모)</span>
                <span className={styles.infoValue}>{getPaymentMethodText(order.paymentMethod)}</span>
              </div>
              <div className={styles.infoItem}>
                <span className={styles.infoLabel}>데모 주문 금액</span>
                <span className={styles.infoValue}>{formatCurrency(order.finalAmount || 0)}</span>
              </div>
            </div>
          </div>

          <div className={styles.orderProducts}>
            <h3 className={styles.sectionTitle}>주문 상품</h3>
            <div className={styles.productsList}>
              {(order.products || []).map((item) => (
                <div key={`${item.productId}-${item.size}-${item.color}`} className={styles.productItem}>
                  <div className={styles.productImage}>
                    <Image
                      src={item.productImage}
                      alt={item.productName}
                      fill
                      sizes="96px"
                    />
                  </div>
                  <div className={styles.productInfo}>
                    <div className={styles.productBrand}>{item.brand}</div>
                    <div className={styles.productName}>{item.productName}</div>
                    <div className={styles.productOptions}>
                      {item.color} / {item.size} / 수량 {item.quantity}
                    </div>
                  </div>
                  <div className={styles.productPrice}>
                    {formatCurrency(item.price * item.quantity)}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className={styles.deliveryInfo}>
            <h3 className={styles.sectionTitle}>배송지 정보</h3>
            <div className={styles.addressCard}>
              <div className={styles.addressHeader}>
                <span className={styles.addressName}>{order.shippingAddress?.name || order.deliveryAddress?.name}</span>
              </div>
              <div className={styles.addressRecipient}>
                {(order.shippingAddress?.recipient || order.deliveryAddress?.recipient) || "-"} |{" "}
                {(order.shippingAddress?.phone || order.deliveryAddress?.phone) || "-"}
              </div>
              <div className={styles.addressLocation}>
                ({order.shippingAddress?.zipCode || order.deliveryAddress?.zipCode || "-"}){" "}
                {order.shippingAddress?.address || order.deliveryAddress?.address || "-"}{" "}
                {order.shippingAddress?.detailAddress || order.deliveryAddress?.detailAddress || ""}
              </div>
            </div>
          </div>

          <div className={styles.actionButtons}>
            <div className={styles.buttonGroup}>
              <Link href={orderHistoryAction.href} className={styles.primaryButton}>
                {orderHistoryAction.label}
              </Link>
              <Link href="/" className={styles.secondaryButton}>
                쇼핑 계속하기
              </Link>
            </div>
            <p className={styles.actionNote}>
              데모 주문 상세와 배송 상태는 내 주문 내역에서 확인할 수 있습니다.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderCompletePage() {
  return (
    <Suspense fallback={<OrderLoadingState />}>
      <OrderCompleteContent />
    </Suspense>
  );
}
