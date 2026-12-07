import { isOngoingEvent } from '@/shared/services/eventService';
import type { Event } from '@/shared/types/event';
import { getEventDisplayImages } from '@/shared/utils/eventImages';
import { isPublicEventReady } from '@/shared/utils/eventPublicPolicy';
import { toKstDayKey } from '@/shared/utils/kstDate';
import { STYLE_NOW_SEASONS } from './style-now/styleNowData';

const SEASON_BY_QUARTER = ['winter', 'spring', 'summer', 'autumn'] as const;

const mobileEventThumbnails = new Map([
  [
    '/style-now/winter/style-now-winter-product-05.webp',
    '/style-now/winter/style-now-winter-product-05-mobile.webp',
  ],
  [
    '/style-now/winter/style-now-winter-product-11.webp',
    '/style-now/winter/style-now-winter-product-11-mobile.webp',
  ],
]);

const seasonalBanners = STYLE_NOW_SEASONS.map((season) => ({
  id: season.key,
  href: `/style-now/${season.key}`,
  image: season.categoryImage.localPath,
  title: season.title,
  action: '시즌 화보와 상품 보기',
}));

const catalogBanner = {
  id: 'catalog',
  href: '/products',
  image: '/category/main_category01_q75.webp',
  title: '매일 입는 옷',
  action: '전체 상품 보기',
};

export function getMobileBannerContent(events: Event[], count: number, now = new Date()) {
  const month = Number(toKstDayKey(now).slice(5, 7));
  const season = SEASON_BY_QUARTER[Math.floor((month % 12) / 3)];
  const seasonIndex = seasonalBanners.findIndex((banner) => banner.id === season);
  const ongoing = events
    .filter((event) => isPublicEventReady(event) && isOngoingEvent(event, now))
    .slice(0, count - 1);
  const eventBanners = ongoing.map((event) => {
    const { thumbnailImage } = getEventDisplayImages(event);
    return {
      id: `event-${event.id}`,
      href: `/events/${encodeURIComponent(event.id)}`,
      image: mobileEventThumbnails.get(thumbnailImage) ?? thumbnailImage,
      title: event.title,
      action: '이벤트 보기',
    };
  });

  return {
    banners: [
      seasonalBanners[seasonIndex],
      ...eventBanners,
      catalogBanner,
      ...seasonalBanners.slice(seasonIndex + 1),
      ...seasonalBanners.slice(0, seasonIndex),
    ].slice(0, count),
    nextExpiry: Math.min(...ongoing.map((event) => event.endDate.getTime())) + 1,
  };
}
