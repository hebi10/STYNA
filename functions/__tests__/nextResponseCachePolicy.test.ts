import { IncomingMessage, ServerResponse } from "http";
import { applyNextResponseCachePolicy } from "../src/utils/nextResponseCachePolicy";

function response() {
  return new ServerResponse({ method: "GET" } as IncomingMessage);
}

describe("Next.js 응답 캐시 정책", () => {
  it("문서 경로의 기존 장기 캐시 헤더를 no-store로 바꾼다", () => {
    const res = response();
    res.setHeader("Cache-Control", "s-maxage=31536000");

    applyNextResponseCachePolicy("/auth/login/?redirect=%2F", res);

    expect(res.getHeader("Cache-Control")).toBe(
      "private, no-cache, no-store, max-age=0, must-revalidate",
    );
  });

  it("해시된 Next 정적 파일의 장기 캐시는 유지한다", () => {
    const res = response();
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");

    applyNextResponseCachePolicy("/_next/static/css/example.css?v=1", res);

    expect(res.getHeader("Cache-Control")).toBe(
      "public, max-age=31536000, immutable",
    );
  });
});
