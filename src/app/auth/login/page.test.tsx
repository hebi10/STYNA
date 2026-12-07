import { readFileSync } from 'fs';
import { resolve } from 'path';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LoginPage from './page';
import { useAuth } from '@/context/authProvider';
import { PRODUCT_INTENT_STORAGE_KEY } from '@/shared/utils/productIntent';

const replace = jest.fn();
const login = jest.fn();
const loginDemo = jest.fn();
const clearError = jest.fn();
const initialDemoLoginFlag = process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN;

jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
}));

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({
    href,
    children,
    ...props
  }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

jest.mock('@/context/authProvider', () => ({
  useAuth: jest.fn(),
}));

jest.mock('../../_components/Button', () => ({
  __esModule: true,
  default: ({
    children,
    disabled,
    ...props
  }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button disabled={disabled} {...props}>
      {children}
    </button>
  ),
}));

jest.mock('../../_components/Input', () => ({
  __esModule: true,
  default: ({
    label,
    id,
    ...props
  }: React.InputHTMLAttributes<HTMLInputElement> & { label?: string }) => {
    const inputId = id || String(props.name);
    return (
      <label>
        {label}
        <input id={inputId} {...props} />
      </label>
    );
  },
}));

jest.mock('./page.module.css', () => ({
  __esModule: true,
  default: new Proxy({}, {
    get: (_target, property) => String(property),
  }),
}));

describe('LoginPage transition feedback', () => {
  afterEach(() => {
    if (initialDemoLoginFlag === undefined) {
      delete process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN;
      return;
    }

    process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN = initialDemoLoginFlag;
  });

  beforeEach(() => {
    jest.clearAllMocks();
    sessionStorage.removeItem(PRODUCT_INTENT_STORAGE_KEY);
    window.scrollTo = jest.fn();
    window.history.pushState({}, '', '/auth/login');
    (useAuth as jest.Mock).mockReturnValue({
      login,
      loginDemo,
      error: null,
      clearError,
      user: null,
      loading: false,
    });
  });

  test('shows an account transition overlay while login is being verified', () => {
    login.mockReturnValue(new Promise(() => undefined));

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'test01@test.com' },
    });
    fireEvent.change(screen.getByLabelText('비밀번호'), {
      target: { value: 'test01test01' },
    });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    expect(screen.getByRole('status')).toHaveTextContent('로그인 확인 중');
    expect(screen.getByRole('status')).toHaveTextContent('계정 정보를 확인하고 있습니다');
  });

  test('uses redirect query after successful login before the default mypage route', async () => {
    window.history.pushState({}, '', '/auth/login?redirect=/orders/checkout');
    login.mockResolvedValue(undefined);

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'buyer@example.com' },
    });
    fireEvent.change(screen.getByLabelText('비밀번호'), {
      target: { value: 'password1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/orders/checkout'));
  });

  test('owns the redirect for an already authenticated session', async () => {
    window.history.pushState({}, '', '/auth/login?redirect=/products/product-1%3FresumeIntent%3D1');
    (useAuth as jest.Mock).mockReturnValue({
      login,
      loginDemo,
      error: null,
      clearError,
      user: { uid: 'user-1' },
      loading: false,
    });

    render(<LoginPage />);

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/products/product-1?resumeIntent=1');
    });
  });

  test.each([
    ['buy', '로그인 후 선택한 옵션으로 데모 주문을 계속합니다.'],
    ['cart', '로그인 후 선택한 옵션을 장바구니에 담습니다.'],
  ] as const)('shows the saved product and destination for %s without consuming it', (action, message) => {
    const pathname = '/products/product-1/';
    const target = `${pathname}?resumeIntent=1`;
    const payload = JSON.stringify({
      action,
      productId: 'product-1',
      productName: '테리 폴로 셔츠',
      pathname,
      size: 'M',
      color: 'blue',
      quantity: 1,
      version: 1,
      createdAt: Date.now(),
    });
    sessionStorage.setItem(PRODUCT_INTENT_STORAGE_KEY, payload);
    window.history.pushState({}, '', `/auth/login?redirect=${encodeURIComponent(target)}`);

    render(<LoginPage />);

    expect(screen.getByText('테리 폴로 셔츠')).toBeInTheDocument();
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(sessionStorage.getItem(PRODUCT_INTENT_STORAGE_KEY)).toBe(payload);
  });

  test.each([
    '/products/different-product/?resumeIntent=1',
    '/products/product-1/',
    'https://evil.example/products/product-1/?resumeIntent=1',
  ])('does not apply a saved product context to %s', (target) => {
    const payload = JSON.stringify({
      action: 'buy',
      productId: 'product-1',
      productName: '테리 폴로 셔츠',
      pathname: '/products/product-1/',
      size: 'M',
      color: 'blue',
      quantity: 1,
      version: 1,
      createdAt: Date.now(),
    });
    sessionStorage.setItem(PRODUCT_INTENT_STORAGE_KEY, payload);
    window.history.pushState({}, '', `/auth/login?redirect=${encodeURIComponent(target)}`);

    render(<LoginPage />);

    expect(screen.queryByText('테리 폴로 셔츠')).not.toBeInTheDocument();
    expect(sessionStorage.getItem(PRODUCT_INTENT_STORAGE_KEY)).toBe(payload);
  });

  test.each([
    'https://evil.example/path',
    '//evil.example/path',
    '/\\evil.example/path',
    'javascript:alert(1)',
  ])('falls back to mypage for an unsafe redirect: %s', async (redirect) => {
    window.history.pushState(
      {},
      '',
      '/auth/login?redirect=' + encodeURIComponent(redirect),
    );
    login.mockResolvedValue(undefined);

    render(<LoginPage />);

    fireEvent.change(screen.getByLabelText('이메일'), {
      target: { value: 'buyer@example.com' },
    });
    fireEvent.change(screen.getByLabelText('비밀번호'), {
      target: { value: 'password1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: '로그인' }));

    await waitFor(() => expect(replace).toHaveBeenCalledWith('/mypage'));
  });

  test('renders explicit portfolio experience controls only when the public flag is true', () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN = 'true';

    render(<LoginPage />);

    expect(screen.getByRole('heading', { name: '체험 모드로 바로 둘러보기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '일반 사용자 체험' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '관리자 페이지 체험' })).toBeInTheDocument();
    expect(screen.getByText(/관리자 체험은 조회 전용입니다/)).toBeInTheDocument();
    expect(screen.getByText(/실제 결제 및 운영 데이터 변경은 진행되지 않습니다/)).toBeInTheDocument();
  });

  test('uses the server-issued member demo session without client credentials', async () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN = 'true';
    loginDemo.mockResolvedValue(undefined);

    render(<LoginPage />);

    fireEvent.click(screen.getByRole('button', { name: '일반 사용자 체험' }));

    await waitFor(() => expect(loginDemo).toHaveBeenCalledWith('user'));
    expect(login).not.toHaveBeenCalled();
    expect(replace).toHaveBeenCalledWith('/mypage');
  });

  test('uses the server-issued administrator demo session and preserves the admin target', async () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN = 'true';
    loginDemo.mockResolvedValue(undefined);

    const authState = {
      login,
      loginDemo,
      error: null,
      clearError,
      user: null as { uid: string } | null,
      loading: false,
    };
    (useAuth as jest.Mock).mockImplementation(() => authState);

    const { rerender } = render(<LoginPage />);

    fireEvent.click(screen.getByRole('button', { name: '관리자 페이지 체험' }));

    await waitFor(() => expect(loginDemo).toHaveBeenCalledWith('admin'));
    expect(replace).toHaveBeenCalledWith('/admin');

    authState.user = { uid: 'demo-admin' };
    rerender(<LoginPage />);

    await waitFor(() => {
      expect(replace).toHaveBeenLastCalledWith('/admin');
    });
    expect(login).not.toHaveBeenCalled();
  });

  test('shows role-specific busy feedback and blocks duplicate demo clicks', () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN = 'true';
    loginDemo.mockReturnValue(new Promise(() => undefined));

    render(<LoginPage />);

    const adminButton = screen.getByRole('button', { name: '관리자 페이지 체험' });
    const userButton = screen.getByRole('button', { name: '일반 사용자 체험' });

    fireEvent.click(adminButton);

    expect(adminButton).toBeDisabled();
    expect(userButton).toBeDisabled();
    expect(adminButton).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByRole('status')).toHaveTextContent('관리자 체험 준비 중');
    expect(screen.getByRole('status')).toHaveTextContent('조회 전용 관리자 화면');
  });

  test.each([
    ['missing', undefined],
    ['false', 'false'],
  ])('does not render portfolio demo login controls when the flag is %s', (_case, flag) => {
    if (flag === undefined) {
      delete process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN;
    } else {
      process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN = flag;
    }

    render(<LoginPage />);

    expect(screen.queryByRole('heading', { name: '체험 모드로 바로 둘러보기' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '일반 사용자 체험' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '관리자 페이지 체험' })).not.toBeInTheDocument();
  });

  test('places the mobile account and demo actions before the project introduction in document order', () => {
    process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN = 'true';

    render(<LoginPage />);

    const demoButton = screen.getByRole('button', { name: '관리자 페이지 체험' });
    const introduction = screen.getByText(/포트폴리오용 패션 커머스 프로젝트/);

    expect(screen.getByRole('heading', { name: '계정으로 로그인', level: 1 })).toBeInTheDocument();
    expect(demoButton.compareDocumentPosition(introduction) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  test('announces authentication errors', () => {
    (useAuth as jest.Mock).mockReturnValue({
      login,
      loginDemo,
      error: '이메일 또는 비밀번호를 확인해 주세요.',
      clearError,
      user: null,
      loading: false,
    });

    render(<LoginPage />);

    expect(screen.getByRole('alert')).toHaveTextContent('이메일 또는 비밀번호를 확인해 주세요.');
  });

  test('keeps portfolio demo controls at or above the 44px touch target', () => {
    const css = readFileSync(
      resolve(process.cwd(), 'src/app/auth/login/page.module.css'),
      'utf8',
    );

    expect(css).toMatch(
      /\.demoButton\s*\{[\s\S]*?min-height:\s*56px;/,
    );
    expect(css).not.toMatch(/\.demoButton\s*\{[^}]*border-radius:/);
  });
});
