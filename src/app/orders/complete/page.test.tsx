import { fireEvent, render, screen } from '@testing-library/react';
import OrderCompletePage from './page';
import { useAuth } from '@/context/authProvider';
import { OrderService } from '@/shared/services/orderService';
import type { Order } from '@/shared/types/order';

const mockPush = jest.fn();
const mockRouter = { push: mockPush };
let mockSearchParams: URLSearchParams;

jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => mockSearchParams,
}));

jest.mock('@/context/authProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('@/shared/services/orderService', () => ({
  OrderService: {
    getOrder: jest.fn(),
  },
}));

jest.mock('../../_components/PageHeader', () => ({
  __esModule: true,
  default: ({ title }: { title: string }) => <h1>{title}</h1>,
}));

jest.mock('./page.module.css', () => ({
  __esModule: true,
  default: new Proxy({}, {
    get: (_target, property) => String(property),
  }),
}));

const completedOrder: Order = {
  id: 'order-1',
  userId: 'user-1',
  orderNumber: 'ORDER-1',
  products: [],
  finalAmount: 12000,
  status: 'confirmed',
  createdAt: new Date('2026-08-01T00:00:00.000Z'),
  updatedAt: new Date('2026-08-01T00:00:00.000Z'),
};

describe('OrderCompletePage authentication recovery', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.clear();
    mockSearchParams = new URLSearchParams('orderId=order-1');
  });

  test('does not leave the completion page while authentication is loading', () => {
    (useAuth as jest.Mock).mockReturnValue({
      user: null,
      loading: true,
    });

    render(<OrderCompletePage />);

    expect(mockPush).not.toHaveBeenCalled();
    expect(OrderService.getOrder).not.toHaveBeenCalled();
  });

  test('retries a failed lookup using the session order ID and preserves the result until lookup succeeds', async () => {
    jest.mocked(useAuth).mockReturnValue({ user: { uid: 'user-1' }, loading: false } as ReturnType<typeof useAuth>);
    mockSearchParams = new URLSearchParams();
    sessionStorage.setItem('orderResult', JSON.stringify({ orderId: 'order-1' }));
    jest.mocked(OrderService.getOrder)
      .mockRejectedValueOnce(new Error('network detail'))
      .mockResolvedValueOnce(completedOrder);

    render(<OrderCompletePage />);

    expect(await screen.findByRole('heading', { name: '주문 내역을 불러오지 못했습니다' })).toBeInTheDocument();
    expect(screen.queryByText('network detail')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: '내 주문 내역' })).toHaveAttribute('href', '/mypage/order-list');
    expect(sessionStorage.getItem('orderResult')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '다시 확인' }));

    expect(await screen.findByRole('heading', { name: '데모 주문 완료' })).toBeInTheDocument();
    expect(jest.mocked(OrderService.getOrder).mock.calls).toEqual([['order-1'], ['order-1']]);
    expect(sessionStorage.getItem('orderResult')).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  test('explains an unknown order separately and keeps the order history available', async () => {
    jest.mocked(useAuth).mockReturnValue({ user: { uid: 'user-1' }, loading: false } as ReturnType<typeof useAuth>);
    jest.mocked(OrderService.getOrder).mockResolvedValueOnce(null);

    render(<OrderCompletePage />);

    expect(await screen.findByRole('heading', { name: '주문 내역을 찾을 수 없습니다' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '내 주문 내역' })).toHaveAttribute('href', '/mypage/order-list');
    expect(OrderService.getOrder).toHaveBeenCalledWith('order-1');
  });

  test('offers the order history without making a lookup when no order ID is available', async () => {
    jest.mocked(useAuth).mockReturnValue({ user: { uid: 'user-1' }, loading: false } as ReturnType<typeof useAuth>);
    mockSearchParams = new URLSearchParams();
    sessionStorage.setItem('orderResult', '{malformed');

    render(<OrderCompletePage />);

    expect(await screen.findByRole('heading', { name: '확인할 주문번호가 없습니다' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '내 주문 내역' })).toHaveAttribute('href', '/mypage/order-list');
    expect(OrderService.getOrder).not.toHaveBeenCalled();
  });
});
