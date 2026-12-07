import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render as renderComponent, screen, waitFor } from '@testing-library/react';
import { EventService } from '@/shared/services/eventService';
import type { Event } from '@/shared/types/event';
import MainBanner from './MainBanner';

jest.mock('@/shared/libs/firebase/firebase', () => ({ db: {}, storage: {} }));

jest.mock('./MainBanner.module.css', () => ({
  __esModule: true,
  default: new Proxy({}, {
    get: (_target, prop) => String(prop),
  }),
}));

jest.mock('next/image', () => ({
  __esModule: true,
  default: (props: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    const { alt, priority, ...imageProps } = props;
    delete (imageProps as React.ImgHTMLAttributes<HTMLImageElement> & { fill?: boolean }).fill;

    return React.createElement('img', { alt, 'data-priority': String(Boolean(priority)), ...imageProps });
  },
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

const storageUrl = (path: string) =>
  `https://firebasestorage.googleapis.com/v0/b/hebimall.firebasestorage.app/o/${encodeURIComponent(path)}?alt=media`;

const getPublicEvents = jest.spyOn(EventService, 'getPublicEvents');

const render = (component: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return renderComponent(component, {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
};

const eventAt = (id: string, overrides: Partial<Event> = {}): Event => {
  const now = Date.now();
  return {
    id,
    title: '겨울 레이어링 기획전',
    description: '겨울 상품을 둘러보세요.',
    bannerImage: '/main/winter-event-banner.webp',
    thumbnailImage: '/main/winter-event-portrait.webp',
    eventType: 'special',
    eligibilityType: 'none',
    rewardType: 'none',
    publicPolicyVerified: true,
    isActive: true,
    startDate: new Date(now - 60_000),
    endDate: new Date(now + 60_000),
    createdAt: new Date(now - 60_000),
    updatedAt: new Date(now - 60_000),
    participantCount: 0,
    ...overrides,
  };
};

const finishTrackTransition = (track: HTMLElement) => {
  const transitionEnd = new Event('transitionend', { bubbles: true });
  Object.defineProperty(transitionEnd, 'propertyName', { value: 'transform' });
  fireEvent(track, transitionEnd);
};

const setMediaPreferences = ({
  reducedMotion = false,
  mobile = false,
}: {
  reducedMotion?: boolean;
  mobile?: boolean;
} = {}) => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: jest.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)'
        ? reducedMotion
        : query === '(max-width: 767px)'
          ? mobile
          : false,
      media: query,
      onchange: null,
      addEventListener: jest.fn(),
      removeEventListener: jest.fn(),
      addListener: jest.fn(),
      removeListener: jest.fn(),
      dispatchEvent: jest.fn(),
    })),
  });
};

const expectedCards = [
  {
    href: '/products/cool-touch-oversized-shirt',
    image: storageUrl('images/main-banner/cool-touch-oversized-shirt/banner.webp'),
    alt: '쿨터치 오버핏 반팔 셔츠 상품 배너',
  },
  {
    href: '/products/cool-touch-wide-banding-pants',
    image: storageUrl('images/main-banner/cool-touch-wide-banding-pants/banner.webp'),
    alt: '쿨터치 와이드 밴딩 팬츠 착용 배너',
  },
  {
    href: '/products/linen-like-half-shirt',
    image: storageUrl('images/main-banner/linen-like-half-shirt/banner.webp'),
    alt: '린넨 라이크 반팔 셔츠 상품 배너',
  },
  {
    href: '/products/linen-like-bermuda-shorts',
    image: storageUrl('images/main-banner/linen-like-bermuda-shorts/banner.webp'),
    alt: '린넨 라이크 버뮤다 쇼츠 착용 배너',
  },
  {
    href: '/products/mesh-low-profile-sneakers',
    image: storageUrl('images/main-banner/mesh-low-profile-sneakers/banner.webp'),
    alt: '메쉬 로우프로파일 스니커즈 상품 배너',
  },
  {
    href: '/products/nylon-string-crossbody-bag',
    image: storageUrl('images/main-banner/nylon-string-crossbody-bag/banner.webp'),
    alt: '나일론 스트링 크로스백 착용 배너',
  },
  {
    href: '/products/seersucker-half-jacket',
    image: storageUrl('images/main-banner/seersucker-half-jacket/banner.webp'),
    alt: '시어서커 반팔 재킷 상품 배너',
  },
  {
    href: '/products/utility-big-tote-bag',
    image: storageUrl('images/main-banner/utility-big-tote-bag/banner.webp'),
    alt: '유틸리티 빅 토트백 착용 배너',
  },
  {
    href: '/products/light-zip-up-jacket',
    image: storageUrl('images/main-banner/light-zip-up-jacket/banner.webp'),
    alt: '라이트 집업 재킷 상품 배너',
  },
  {
    href: '/products/washed-wide-denim-pants',
    image: storageUrl('images/main-banner/washed-wide-denim-pants/banner.webp'),
    alt: '워시드 와이드 데님 팬츠 착용 배너',
  },
];

describe('MainBanner', () => {
  beforeEach(() => {
    setMediaPreferences();
    getPublicEvents.mockReset().mockResolvedValue([]);
  });

  afterEach(() => {
    jest.useRealTimers();
    window.sessionStorage.clear();
  });

  test('renders five two-up product banner sets with Firebase Storage links', () => {
    const { container } = render(<MainBanner />);
    const links = Array.from(container.querySelectorAll<HTMLAnchorElement>('a.bannerCard'));
    const uniqueHrefs = new Set(links.map((link) => link.getAttribute('href')));

    expect(screen.getByLabelText('메인 상품 배너')).toBeInTheDocument();
    expect(container.querySelectorAll('.bannerPair')).toHaveLength(7);
    expect(container.querySelectorAll('.bannerCard')).toHaveLength(14);
    expect(container.querySelectorAll('.bannerCopy')).toHaveLength(0);
    expect(screen.getAllByRole('button', { name: /번 배너 보기/ })).toHaveLength(5);

    expectedCards.forEach((card) => {
      expect(uniqueHrefs.has(card.href)).toBe(true);
    });

    expect(links.some((link) => link.getAttribute('href')?.startsWith('/events/'))).toBe(false);
    expect(links.some((link) => link.getAttribute('href')?.startsWith('/categories/'))).toBe(false);
    expect(getPublicEvents).not.toHaveBeenCalled();
  });

  test('uses seasonal and shopping destinations on mobile while events load or fail', async () => {
    setMediaPreferences({ mobile: true });
    let rejectEvents!: (reason: Error) => void;
    getPublicEvents.mockReturnValue(new Promise((_resolve, reject) => { rejectEvents = reject; }));
    const { container } = render(<MainBanner />);

    expect(container.querySelectorAll('.mobileBannerCard')).toHaveLength(7);
    const seasonalLink = screen.getByRole('link', { name: /시즌 화보와 상품 보기/ });
    expect(seasonalLink.getAttribute('href')).toMatch(/^\/style-now\//);
    expect(seasonalLink.querySelector('img')).toHaveAttribute('data-priority', 'true');
    expect(container.querySelector('a[href="/products"]')).toBeInTheDocument();
    expect(container.querySelector('a[href^="/events/"]')).not.toBeInTheDocument();

    await act(async () => rejectEvents(new Error('temporary failure')));
    expect(seasonalLink).toBeInTheDocument();
    expect(container.querySelector('a[href^="/events/"]')).not.toBeInTheDocument();
  });

  test('links only to verified and currently running events, keeping the first slide stable', async () => {
    setMediaPreferences({ mobile: true, reducedMotion: true });
    getPublicEvents.mockResolvedValue([
      eventAt('ongoing'),
      eventAt('ended', { endDate: new Date(Date.now() - 1_000) }),
      eventAt('upcoming', { startDate: new Date(Date.now() + 1_000) }),
      eventAt('unverified', { publicPolicyVerified: false }),
      eventAt('disabled', { isActive: false }),
    ]);
    const { container } = render(<MainBanner />);
    const seasonalLink = screen.getByRole('link', { name: /시즌 화보와 상품 보기/ });

    await waitFor(() => expect(container.querySelector('a[href="/events/ongoing"]')).toBeInTheDocument());
    expect(getPublicEvents).toHaveBeenCalledWith({ isActive: true });
    expect(seasonalLink).toHaveAttribute('tabindex', '0');
    expect(new Set(Array.from(container.querySelectorAll<HTMLAnchorElement>('a[href^="/events/"]'), link => link.getAttribute('href'))))
      .toEqual(new Set(['/events/ongoing']));

    fireEvent.click(screen.getByRole('button', { name: '2번 배너 보기' }));
    const eventLink = screen.getByRole('link', { name: '겨울 레이어링 기획전 이벤트 보기' });
    expect(eventLink.querySelector('img')).toHaveAttribute('src', '/main/winter-event-portrait.webp');
  });

  test.each(['05', '11'])('uses the smaller winter event image %s on mobile', async (productNumber) => {
    setMediaPreferences({ mobile: true, reducedMotion: true });
    const imagePath = `/style-now/winter/style-now-winter-product-${productNumber}`;
    getPublicEvents.mockResolvedValue([eventAt('winter', { thumbnailImage: `${imagePath}.webp` })]);

    const { container } = render(<MainBanner />);
    const eventImage = () => container.querySelector('a[href="/events/winter"] img');

    await waitFor(() => expect(eventImage()).toHaveAttribute('src', `${imagePath}-mobile.webp`));
    expect(eventImage()).toHaveAttribute('data-priority', 'false');
    expect(container.querySelector(`img[src="${imagePath}.webp"]`)).not.toBeInTheDocument();
  });

  test('replaces an event when it ends even while the carousel is paused', async () => {
    jest.useFakeTimers();
    setMediaPreferences({ mobile: true, reducedMotion: true });
    getPublicEvents.mockResolvedValue([
      eventAt('ending', { endDate: new Date(Date.now() + 5_000) }),
    ]);
    const { container } = render(<MainBanner />);
    await waitFor(() => expect(container.querySelector('a[href="/events/ending"]')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: '2번 배너 보기' }));
    expect(screen.getByRole('link', { name: '겨울 레이어링 기획전 이벤트 보기' })).toBeInTheDocument();

    act(() => jest.advanceTimersByTime(5_001));

    expect(container.querySelector('a[href="/events/ending"]')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /전체 상품 보기/ })).toHaveAttribute('href', '/products');
  });

  test('renders five segment buttons instead of visual pagination dots', () => {
    const { container } = render(<MainBanner />);

    expect(container.querySelectorAll('.paginationSegment')).toHaveLength(5);
    expect(container.querySelectorAll('.paginationDot')).toHaveLength(0);
    expect(screen.getByRole('button', { name: '1번 배너 보기' })).toHaveAttribute('aria-current', 'true');
  });

  test('preloads only the first LCP candidate while keeping adjacent slide images non-priority', () => {
    const { container } = render(<MainBanner />);
    const images = Array.from(container.querySelectorAll<HTMLImageElement>('img'));
    const priorityImages = images.filter((image) => image.dataset.priority === 'true');

    expect(images).toHaveLength(6);
    expect(priorityImages).toHaveLength(1);
    expect(priorityImages[0]).toHaveAttribute('src', expectedCards[0].image);
    expect(images.every((image) => image.src.startsWith('https://firebasestorage.googleapis.com/'))).toBe(true);
    expect(images.some((image) => image.src.includes('mesh-low-profile-sneakers'))).toBe(false);
  });

  test('moves the horizontal track by one two-up set on next navigation', () => {
    const { container } = render(<MainBanner />);
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    expect(track?.style.getPropertyValue('--track-index')).toBe('1');
    expect(screen.getByRole('button', { name: '1번 배너 보기' })).toHaveAttribute('aria-current', 'true');

    fireEvent.click(screen.getByRole('button', { name: '다음 배너' }));

    expect(track?.style.getPropertyValue('--track-index')).toBe('2');
    expect(screen.getByRole('button', { name: '2번 배너 보기' })).toHaveAttribute('aria-current', 'true');
    expect(
      Array.from(container.querySelectorAll<HTMLImageElement>('img'))
        .filter((image) => image.dataset.priority === 'true')
        .map((image) => image.getAttribute('src')),
    ).toEqual([expectedCards[0].image]);
  });

  test('ignores repeated navigation until the current transition finishes', () => {
    const { container } = render(<MainBanner />);
    const track = container.querySelector<HTMLElement>('.bannerTrack');
    const nextButton = screen.getByRole('button', { name: '다음 배너' });

    fireEvent.click(screen.getByRole('button', { name: '5번 배너 보기' }));
    finishTrackTransition(track!);
    fireEvent.click(nextButton);
    fireEvent.click(nextButton);

    expect(track?.style.getPropertyValue('--track-index')).toBe('6');

    finishTrackTransition(track!);

    expect(track?.style.getPropertyValue('--track-index')).toBe('1');
  });

  test('restarts auto rotation after manual navigation', () => {
    jest.useFakeTimers();
    const { container } = render(<MainBanner />);
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    act(() => {
      jest.advanceTimersByTime(4400);
    });
    fireEvent.click(screen.getByRole('button', { name: '다음 배너' }));
    finishTrackTransition(track!);

    expect(track?.style.getPropertyValue('--track-index')).toBe('2');

    act(() => {
      jest.advanceTimersByTime(100);
    });

    expect(track?.style.getPropertyValue('--track-index')).toBe('2');

    act(() => {
      jest.advanceTimersByTime(4400);
    });

    expect(track?.style.getPropertyValue('--track-index')).toBe('3');
  });

  test('lets the user pause and resume automatic rotation', () => {
    jest.useFakeTimers();
    const { container } = render(<MainBanner />);
    const track = container.querySelector<HTMLElement>('.bannerTrack');
    const pauseButton = screen.getByRole('button', { name: '배너 자동 재생 정지' });

    expect(pauseButton).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(pauseButton);

    act(() => {
      jest.advanceTimersByTime(4500);
    });
    expect(track?.style.getPropertyValue('--track-index')).toBe('1');

    const playButton = screen.getByRole('button', { name: '배너 자동 재생 시작' });
    expect(playButton).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(playButton);

    act(() => {
      jest.advanceTimersByTime(4500);
    });
    expect(track?.style.getPropertyValue('--track-index')).toBe('2');
    expect(
      Array.from(container.querySelectorAll<HTMLImageElement>('img'))
        .filter((image) => image.dataset.priority === 'true')
        .map((image) => image.getAttribute('src')),
    ).toEqual([expectedCards[0].image]);
  });

  test('pauses automatic rotation while the carousel is hovered or focused', () => {
    jest.useFakeTimers();
    const { container } = render(<MainBanner />);
    const region = screen.getByLabelText('메인 상품 배너');
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    fireEvent.mouseEnter(region);
    act(() => {
      jest.advanceTimersByTime(4500);
    });
    expect(track?.style.getPropertyValue('--track-index')).toBe('1');

    fireEvent.mouseLeave(region);
    fireEvent.focusIn(region);
    act(() => {
      jest.advanceTimersByTime(4500);
    });
    expect(track?.style.getPropertyValue('--track-index')).toBe('1');

    fireEvent.focusOut(region, { relatedTarget: document.body });
    act(() => {
      jest.advanceTimersByTime(4500);
    });
    expect(track?.style.getPropertyValue('--track-index')).toBe('2');
  });

  test('starts paused and navigates without transition lock for reduced motion', () => {
    setMediaPreferences({ reducedMotion: true });
    jest.useFakeTimers();
    const { container } = render(<MainBanner />);
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    const autoPlayButton = screen.getByRole('button', { name: '배너 자동 재생 시작' });
    expect(autoPlayButton).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(autoPlayButton).toBeDisabled();
    expect(track).toHaveClass('bannerTrackReducedMotion');

    fireEvent.click(autoPlayButton);
    act(() => {
      jest.advanceTimersByTime(4500);
    });
    expect(track?.style.getPropertyValue('--track-index')).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: '다음 배너' }));
    fireEvent.click(screen.getByRole('button', { name: '다음 배너' }));
    expect(track?.style.getPropertyValue('--track-index')).toBe('3');
  });

  test('releases an active transition when reduced motion is enabled at runtime', () => {
    let motionChangeListener: ((event: MediaQueryListEvent) => void) | undefined;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: (
          _type: string,
          listener: (event: MediaQueryListEvent) => void,
        ) => {
          if (query === '(prefers-reduced-motion: reduce)') {
            motionChangeListener = listener;
          }
        },
        removeEventListener: jest.fn(),
        addListener: jest.fn(),
        removeListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    });
    const { container } = render(<MainBanner />);
    const nextButton = screen.getByRole('button', { name: '다음 배너' });
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    fireEvent.click(nextButton);
    expect(nextButton).toBeDisabled();

    act(() => {
      motionChangeListener?.({ matches: true } as MediaQueryListEvent);
    });

    expect(nextButton).not.toBeDisabled();
    expect(screen.getByRole('button', { name: '배너 자동 재생 시작' })).toBeDisabled();
    fireEvent.click(nextButton);
    expect(track?.style.getPropertyValue('--track-index')).toBe('3');
  });

  test('normalizes a boundary clone when reduced motion changes during wraparound', () => {
    let motionChangeListener: ((event: MediaQueryListEvent) => void) | undefined;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: (
          _type: string,
          listener: (event: MediaQueryListEvent) => void,
        ) => {
          if (query === '(prefers-reduced-motion: reduce)') {
            motionChangeListener = listener;
          }
        },
        removeEventListener: jest.fn(),
        addListener: jest.fn(),
        removeListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    });
    const { container } = render(<MainBanner />);
    const track = container.querySelector<HTMLElement>('.bannerTrack');
    const nextButton = screen.getByRole('button', { name: '다음 배너' });

    fireEvent.click(screen.getByRole('button', { name: '5번 배너 보기' }));
    finishTrackTransition(track!);
    fireEvent.click(nextButton);
    expect(track?.style.getPropertyValue('--track-index')).toBe('6');

    act(() => {
      motionChangeListener?.({ matches: true } as MediaQueryListEvent);
    });
    expect(track?.style.getPropertyValue('--track-index')).toBe('1');

    act(() => {
      motionChangeListener?.({ matches: false } as MediaQueryListEvent);
    });
    fireEvent.click(nextButton);
    expect(track?.style.getPropertyValue('--track-index')).toBe('2');
    finishTrackTransition(track!);
    expect(nextButton).not.toBeDisabled();
  });

  test('moves one slide when the banner is dragged left', () => {
    const { container } = render(<MainBanner />);
    const viewport = container.querySelector<HTMLElement>('.bannerViewport');
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    fireEvent(viewport!, new MouseEvent('pointerdown', {
      bubbles: true,
      button: 0,
      clientX: 320,
    }));
    fireEvent(viewport!, new MouseEvent('pointerup', {
      bubbles: true,
      button: 0,
      clientX: 180,
    }));

    expect(track?.style.getPropertyValue('--track-index')).toBe('2');
  });

  test('moves the track by the pointer x distance while dragging', () => {
    const { container } = render(<MainBanner />);
    const viewport = container.querySelector<HTMLElement>('.bannerViewport');
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    fireEvent(viewport!, new MouseEvent('pointerdown', {
      bubbles: true,
      button: 0,
      clientX: 320,
    }));
    fireEvent(viewport!, new MouseEvent('pointermove', {
      bubbles: true,
      button: 0,
      clientX: 250,
    }));

    expect(track?.style.getPropertyValue('--drag-offset')).toBe('-70px');
    expect(track).toHaveClass('bannerTrackDragging');
  });

  test('returns to the current slide when released near the starting point', () => {
    const { container } = render(<MainBanner />);
    const viewport = container.querySelector<HTMLElement>('.bannerViewport');
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    fireEvent(viewport!, new MouseEvent('pointerdown', {
      bubbles: true,
      button: 0,
      clientX: 320,
    }));
    fireEvent(viewport!, new MouseEvent('pointermove', {
      bubbles: true,
      button: 0,
      clientX: 300,
    }));
    fireEvent(viewport!, new MouseEvent('pointerup', {
      bubbles: true,
      button: 0,
      clientX: 300,
    }));

    expect(track?.style.getPropertyValue('--track-index')).toBe('1');
    expect(track?.style.getPropertyValue('--drag-offset')).toBe('0px');
  });

  test('leaves a mobile banner tap targeted at its link', () => {
    setMediaPreferences({ mobile: true });
    const { container } = render(<MainBanner />);
    const viewport = container.querySelector<HTMLElement>('.bannerViewport')!;
    const capturePointer = jest.fn();
    const releasePointer = jest.fn();
    viewport.setPointerCapture = capturePointer;
    viewport.releasePointerCapture = releasePointer;
    viewport.hasPointerCapture = () => false;
    const link = screen.getByRole('link', { name: /시즌 화보와 상품 보기/ });
    const onClick = jest.fn((event: MouseEvent) => event.preventDefault());
    link.addEventListener('click', onClick);

    fireEvent(link, new MouseEvent('pointerdown', { bubbles: true, clientX: 200 }));
    fireEvent(link, new MouseEvent('pointermove', { bubbles: true, clientX: 202 }));
    fireEvent(link, new MouseEvent('pointerup', { bubbles: true, clientX: 202 }));
    fireEvent.click(link);

    expect(capturePointer).not.toHaveBeenCalled();
    expect(releasePointer).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: '다음 배너' })).toBeEnabled();
  });

  test('captures an actual drag and prevents the link from opening when it snaps back', () => {
    const { container } = render(<MainBanner />);
    const viewport = container.querySelector<HTMLElement>('.bannerViewport');
    const capturePointer = jest.fn();
    const releasePointer = jest.fn();
    viewport!.setPointerCapture = capturePointer;
    viewport!.releasePointerCapture = releasePointer;
    viewport!.hasPointerCapture = () => capturePointer.mock.calls.length > 0;
    const productLink = container.querySelector<HTMLAnchorElement>(
      'a[tabindex="0"][aria-label="쿨터치 오버핏 반팔 셔츠 상품 배너"]',
    );

    fireEvent(viewport!, new MouseEvent('pointerdown', {
      bubbles: true,
      button: 0,
      clientX: 320,
    }));
    expect(capturePointer).not.toHaveBeenCalled();
    fireEvent(viewport!, new MouseEvent('pointermove', {
      bubbles: true,
      button: 0,
      clientX: 300,
    }));
    expect(capturePointer).toHaveBeenCalledTimes(1);
    fireEvent(viewport!, new MouseEvent('pointerup', {
      bubbles: true,
      button: 0,
      clientX: 300,
    }));
    expect(releasePointer).toHaveBeenCalledTimes(1);

    const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true });
    productLink?.dispatchEvent(clickEvent);

    expect(clickEvent.defaultPrevented).toBe(true);
  });

  test('prevents the browser native image/link drag from canceling slide gestures', () => {
    const { container } = render(<MainBanner />);
    const viewport = container.querySelector<HTMLElement>('.bannerViewport');
    const nativeDragStart = new Event('dragstart', { bubbles: true, cancelable: true });

    viewport?.dispatchEvent(nativeDragStart);

    expect(nativeDragStart.defaultPrevented).toBe(true);
  });

  test('restores the last viewed slide from session storage', async () => {
    window.sessionStorage.setItem('hebimall.main-banner.active-index', '2');
    const { container } = render(<MainBanner />);
    const track = container.querySelector<HTMLElement>('.bannerTrack');

    await waitFor(() => {
      expect(track?.style.getPropertyValue('--track-index')).toBe('3');
      expect(container.querySelectorAll('.paginationSegment')[2]).toHaveAttribute('aria-current', 'true');
      expect(
        Array.from(container.querySelectorAll<HTMLImageElement>('img'))
          .filter((image) => image.dataset.priority === 'true'),
      ).toHaveLength(0);
    });
  });
});
