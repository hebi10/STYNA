import type { ServerResponse } from "http";

const NON_STATIC_CACHE_CONTROL =
  "private, no-cache, no-store, max-age=0, must-revalidate";

export function applyNextResponseCachePolicy(
  requestUrl: string,
  response: Pick<ServerResponse, "setHeader">,
): void {
  const pathname = new URL(requestUrl, "http://localhost").pathname;

  // 해시가 포함된 Next 정적 파일만 기존 immutable 캐시를 유지한다.
  if (pathname.startsWith("/_next/static/")) {
    return;
  }

  response.setHeader("Cache-Control", NON_STATIC_CACHE_CONTROL);
}
