# 품질 게이트/CI 스크립트 정리

## 목적
- Next 15 프로젝트의 lint는 `next lint` 대신 ESLint CLI와 `eslint.config.mjs`를 기준으로 실행한다.
- CI는 타입체크, lint, Jest, Firestore·Storage Rules Emulator, Functions 빌드를 분리된 스크립트로 검증한다.

## 현재 검증 스냅샷 (2026-08-07)

- `npm run typecheck`: 통과
- `npm run lint -- --max-warnings=0`: 통과
- `npm run functions:build`: 통과. 채팅 응답 생성물 비교 검사와 Functions TypeScript 빌드를 함께 실행한다.
- `npm run test:rules`: 이전 독립 실행에서 Firestore·Storage Rules 테스트 170개 통과. 최신 재실행은 다른 프로젝트 `sitePing`의 Firebase Emulator가 Hub 기본 포트 4400을 사용 중인 상태에서 포트 대체 기동 후 Rules Emulator 초기화 오류가 발생해 중단되었다. 이번 작업은 문서만 변경했으므로 문서 변경과 무관한 로컬 실행 환경 문제로 기록한다.
- `npm test`: 1,475개 중 1,474개 통과. `scripts/event-editorial-image-assets.test.js`의 이미지 시트 테스트가 전체 실행에서 기본 5초 타임아웃으로 한 번 실패했다.
- 위 테스트를 단독 실행했을 때는 12개 테스트가 통과했다. 따라서 현재 확인된 실패는 기능 assertion 실패가 아니라 전체 Jest 실행 환경의 시간 변동 가능성으로 기록한다.
- 이 스냅샷은 실행 당시의 상태를 기록한 것이며, 배포 전에는 반드시 현재 코드에서 `npm run verify`를 다시 실행한다.

## 스크립트
- `npm run typecheck`: 루트 `tsconfig.json` 기준 TypeScript 검증. `.next`/tsbuildinfo 캐시 흔들림을 피하기 위해 `--incremental false`를 사용한다.
- `npm run lint`: `eslint .` 실행.
- `npm run lint:fix`: `eslint . --fix` 실행.
- `npm test`: Jest 전체 테스트를 `--runInBand`로 실행해 Windows spawn 오류 가능성을 낮춘다.
- `npm run test:functions`: `functions/__tests__`만 실행.
- `npm run test:rules`: `scripts/run-rules-tests.js`를 통해 Firestore·Storage Rules Emulator 권한 테스트를 실행한다. Java 또는 Emulator 실행 환경이 없거나 테스트가 실패하면 품질 게이트도 실패한다.
- `npm run ci`: `typecheck -> lint -> test -> test:rules -> functions:build` 순서로 실행.
- `npm run verify`: `typecheck -> lint -- --max-warnings=0 -> test -> test:rules -> functions:build -> build` 순서로 배포 전 전체 검증을 실행한다.
- `npm run sync:chat-responses`: 공통 채팅 응답 생성물이 원본과 같은지만 확인하며 파일을 수정하지 않는다.
- `npm run sync:chat-responses:write`: 공통 채팅 응답 생성물을 명시적으로 갱신한다.
- `npm run functions:build`: 채팅 응답 compare-only 검사를 통과한 뒤 Functions TypeScript를 빌드한다.
- `npm run deploy:prep`: 최신 Next 빌드를 `functions/.next`에 복사한 뒤 생성된 서버 bundle에 직접 OpenAI 호출 경로가 없는지 검증한다.
- `npm run deploy:firebase`: `verify`를 먼저 통과한 뒤 Firebase 배포를 실행한다. Functions predeploy는 `deploy:prep -> functions:build`를 항상 다시 적용한다.
- `npm run deploy:functions`, `npm run functions:deploy`: Firebase Functions 배포를 시작하며 동일한 predeploy 계약을 사용한다.

## ESLint 구성
- `eslint.config.mjs`는 Next 15 문서의 flat config 예시를 따라 `FlatCompat`와 `next/core-web-vitals`, `next/typescript`를 사용한다.
- 빌드 산출물과 외부 산출물은 lint 대상에서 제외한다.
  - `.next/**`
  - `node_modules/**`
  - `functions/lib/**`
  - `functions/.next/**`
  - `tmp-edge-profile-single/**`
  - `public/**`

## 과거 로컬 제약 해소
- 2026-05월의 registry 캐시 제한, ESLint 실행 파일 부재, Next worker 오류는 현재 제약이 아니다. 2026-07-20 기준 양쪽 `npm ci`, warning 0 lint, 전체 Jest, Functions 빌드, Rules Emulator, Next production build가 모두 실행된다.
- Functions의 `engines.node`는 배포 런타임 Node 22를 고정한다. 로컬 Node 24에서 설치할 때 표시되는 `EBADENGINE`은 이 런타임 차이를 알리는 경고이며 lockfile 설치와 검증은 완료됐다.

## 배포 빌드와 lint 분리
- `next.config.ts`에서 `eslint.ignoreDuringBuilds`를 켜서 배포 빌드는 컴파일/타입 검사를 우선 통과시키고, lint 품질 게이트는 `npm run lint`와 `npm run ci`에서 별도로 확인한다.
- Jest 설정은 TSX 테스트와 `@/` alias를 처리하도록 `ts-jest` transform과 `moduleNameMapper`를 루트 `src` 기준으로 맞췄다.
- `functions/.next/**` 산출물을 ESLint 제외 대상에 추가해 Functions 빌드 부산물이 lint 입력으로 들어오지 않게 했다.
- `scripts/**`, `next-env.d.ts`처럼 운영 보조 스크립트와 생성 파일 성격의 파일은 기본 lint 대상에서 제외했다. 검색 백업 페이지와 Functions 시드 JS는 저장소 정리 과정에서 제거했다.

## Windows Rules Emulator 프로세스 정리

- Firebase CLI의 `emulators:exec`가 종료된 뒤에도 Windows에서 Firestore Java 프로세스가 남는 경우가 있어 `test:rules`를 전용 실행기로 감쌌다.
- 실행 전후에 `cloud-firestore-emulator`, 프로젝트 ID `demo-hebimall-rules-test`, 포트 `8081`, 현재 저장소의 `firestore.rules` 경로를 모두 만족하는 프로세스만 정리한다.
- 다른 프로젝트의 Emulator, 일반 Java 프로세스, 관련 없는 포트 점유 프로세스는 종료하지 않는다.
- Jest 또는 Firebase CLI의 종료 코드는 그대로 전달하며, 성공·실패·중단 경로 모두에서 후처리를 실행한다.
- Windows 외 환경에서는 Firebase CLI의 기본 종료 동작을 사용하고 별도 프로세스 정리를 수행하지 않는다.

## 2026-06-05 TypeScript 6 baseUrl 경고 정리
- TypeScript 6에서 `compilerOptions.baseUrl`이 deprecated 처리되어 루트 `tsconfig.json`에서 제거했다.
- `@/*` alias는 `paths`의 `["@/*": ["./src/*"]]`만으로 유지한다.
- 임시 억제용 `ignoreDeprecations: "6.0"`은 TypeScript 7 대비가 되지 않으므로 사용하지 않는다.

## 2026-06-05 구매 흐름 보정 검증
- `npm run typecheck`, 구매 흐름 관련 Jest 테스트, `npm run test:functions`, `npm run functions:build`를 통과했다.
- 당시 남아 있던 lint warning은 2026-06-22 warning 0 정리에서 해소됐다.
- `git diff --check`는 공백 오류 없이 통과했고, LF/CRLF 치환 경고만 출력됐다.

## 2026-06-22 ESLint warning 0개 정리
- `functions/src/**`, `src/shared/**`, `src/context/**`, `src/app/**` 전반의 기존 ESLint warning을 정리했다.
- 주요 정리 항목은 `any` 타입 구체화, unused 제거, Hook 의존성 보정, anonymous default export 이름 지정, unescaped entity 처리, `next/image`/`Link` 전환이다.
- 최종 검증에서 `npm run lint -- --max-warnings=0`, `npm run typecheck`, `npm test`, `npm run functions:build`가 모두 통과했다.

## 2026-06-24 중복 정리 검증
- 참조되지 않는 유틸/상수/API 래퍼/컴포넌트와 미사용 직접 의존성 5개를 제거했다.
- 검증은 `npm run typecheck`, `npm run lint -- --max-warnings=0`, `npm test`, `npm run functions:build` 기준으로 확인한다.

## 2026-06-29 배포 전 검증 강화
- `verify` 스크립트를 추가해 lint warning 0개, Jest, Functions 빌드, Next 빌드를 한 번에 확인한다.
- `deploy:firebase`는 `verify` 성공 후 Firebase 배포를 시작한다. Functions 산출물 복사와 경계 검사는 Firebase predeploy의 `deploy:prep`에서 수행한다.
- `functions/__tests__/httpHandlers.test.ts`, `src/shared/services/adminUserService.test.ts`로 민감 Function no-store, 회원가입 포인트 transaction, 쿠폰 발급 transaction, 관리자 포인트 API 경유를 검증한다.

## 2026-06-29 과설계 정리 검증

- 과설계 레이어 삭제 후 `npm run typecheck`, `npm run lint -- --max-warnings=0`, `npm test`, `npm run functions:build`, `npm run build`를 통과했다.
- 삭제된 route 타입 캐시 때문에 첫 typecheck가 `.next/types`에서 실패해 `.next/types`만 삭제 후 재실행했다.

## 2026-07-20 Functions 배포 산출물 경계

- Firebase Functions predeploy는 루트 `deploy:prep`과 `functions:build`를 순서대로 실행한다. 따라서 직접 `firebase deploy --only functions`를 사용해도 오래된 `functions/.next`를 그대로 배포하지 않는다.
- `deploy:prep`은 런타임에 불필요한 `.next/cache`를 제외해 Functions 소스 크기를 줄이고, 복사 후 `scripts/verify-functions-next-chat-boundary.js`로 생성된 서버 bundle 전체를 검사한다. `api.openai.com` 또는 `OPENAI_API_KEY` 직접 참조가 남으면 배포 전 실패한다.
- `scripts/functions-deploy-contract.test.js`가 package script와 Firebase predeploy 순서, 생성 bundle 검사기의 허용·거부 동작을 고정한다.

## 2026-07-20 생성물·Rules 품질 게이트

- Functions 빌드는 채팅 응답 생성물을 자동으로 덮어쓰지 않는다. 불일치나 파일 부재를 실패로 보고하며, 갱신은 `npm run sync:chat-responses:write`에서만 수행한다.
- `ci`와 `verify`는 `test:rules` 실패를 그대로 전파한다. Rules Emulator를 실행할 수 없는 환경도 보안 검증을 건너뛰지 않고 게이트 실패로 처리한다.
- `scripts/firestore-products-v2-migration.js` import는 dotenv, Firebase Admin, credential, Firestore를 초기화하지 않는다. 실제 CLI 진입점만 `loadFirestoreMigrationRuntime()`을 지연 호출하며 `analyzeStructure`, `migrateProducts`, `validateMigration`은 명시적으로 주입된 runtime만 사용한다.
- 일반 build/test는 tracked source를 수정하지 않는다. 채팅 생성물 쓰기는 명시적 `sync:chat-responses:write`만 수행하고, Next·Functions 산출물은 무시된 `.next`, `functions/.next`, `functions/lib`에 생성된다.

## 2026-07-20 의존성 보안 업데이트

- root는 `next`/`eslint-config-next` `15.5.20`, `firebase` `12.16.0`, 운영 스크립트용 dev `firebase-admin` `13.10.0`으로 고정했다.
- Functions는 `next` `15.5.20`, `firebase-admin` `13.10.0`, `firebase-functions` `6.6.0`으로 고정했다. 양쪽 `postcss` override는 `8.5.20`이다.
- production audit는 root 0건이다. Functions는 high/critical 0건이며, 동일 lockfile에서도 npm audit 서비스가 `firebase-functions`를 downstream synthetic effect로 포함하는지에 따라 moderate 8~9개로 집계됐다.
- 기반 리스크는 `uuid@9.0.1` advisory가 `gaxios`/`google-gax`/`teeny-request`/`retry-request`를 거쳐 Firestore·Storage·Admin으로 전파되는 한 경로다. 현재 major 안에서는 모두 최신이며 audit가 제안하는 Admin 14 major upgrade 또는 Admin 10 계열 downgrade는 승인 범위를 벗어나 적용하지 않았다.
- root의 production audit는 dev dependency인 Admin을 제외한다. 신뢰된 운영 스크립트가 사용하는 root Admin 경로도 향후 Admin 14 호환성 마이그레이션 검토 대상이다.

## 2026-07-20 전체 검증 결과

- 양쪽 `npm ci`와 `npm ls`, root typecheck, lint warning 0, Jest 99 suites/583 tests, Functions build, Firestore·Storage Rules 108 tests를 통과했다.
- Next 15.5.20 production build는 63개 페이지를 생성했고, `deploy:prep`의 Functions Next 산출물 복사와 직접 OpenAI 참조 경계 검사도 통과했다. 실제 배포는 수행하지 않았다.

## 2026-07-27 UI 변경 최종 품질 게이트

쇼핑 우선 하이브리드 UI는 다음 순서로 검증한다.

1. 변경 범위의 집중 Jest
2. `npm run typecheck`
3. `npm run lint -- --max-warnings=0`
4. `npm test -- --runInBand`
5. production build
6. `390×844`, `768×1024`, `1440×900` 브라우저 경로·상태 QA
7. Impeccable detector `src/app` 1회
8. detector를 보지 않은 디자인 Assessment A와 detector·브라우저 Assessment B의 독립 재평가
9. `git diff --check`

- worktree에 `.env.local`이 없을 때는 파일을 복사하지 않는다. 메인 저장소의 로컬 환경 파일을 `DOTENV_CONFIG_PATH`로 production build/start 프로세스에만 읽기 전용 주입하고 비밀값을 출력하지 않는다.
- `NEXT_PUBLIC_ENABLE_DEMO_LOGIN`은 client build-time 값이므로 `true`와 `false`를 각각 별도 build로 검증한다.
- 전체 detector는 마지막 Task 11에서 정확히 1회 실행했다. 23개 warning은 기능성 spinner, detector 계약 테스트 문자열, `stroke-width`, 테스트 이미지 mock, 최종 cascade에서 무효화된 FAQ gradient로 분류됐으며 검증된 production UI 기계적 결함은 0건이다.
- 최종 자동 검증은 집중 13 suites/156 tests, 전체 159 suites/1,305 tests, typecheck, lint warning 0, 65-page production build를 통과했다.
- 여러 lockfile로 인한 Next workspace-root 추론 warning은 남지만 compile, type, page data, 65개 static page 생성에는 영향을 주지 않았다. lockfile 삭제나 설정 변경은 이번 UI 범위에 포함하지 않았다.

## 2026-07-27 P2 폴리시 최종 검증

- 모바일 상품 상세 44px, SHOP 2단계와 경로 전환 초기화, 반복 메타 축소, 홈 빈 상태 복구, 보조 텍스트 대비, heading, 장바구니·이벤트 회복 CTA를 집중 검증했다.
- 후속 리뷰에서 확인한 모바일 modal의 `main`·`footer`·플로팅 UI 차단, 동적 카테고리 전용 CSS 연결, FAQ ARIA, ProductSection live region, 위시리스트 요청 실패 피드백까지 보완했다.
- 최종 자동 검증은 `npm run typecheck`, `npm run lint -- --max-warnings=0`, 전체 Jest **163 suites / 1,360 tests**, `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false` production build **65 pages**, `git diff --check`, UTF-8 replacement 문자 검사를 통과했다.
- 실제 브라우저에서는 `390×844`, `768×1024`, `1440×900`에서 주요 쇼핑 경로의 가로 overflow·깨진 이미지 없음, 모바일 주요 조작부 44px, SHOP disclosure와 Escape·focus·scroll 복원, FAQ 단일 H1과 단색 H2를 확인했다.
- 브라우저 세션 종료 뒤 정적 리뷰에서 추가로 발견한 동적 카테고리 CSS와 floating UI inert 보완은 컴포넌트·CSS 계약 테스트, 타입체크, lint, production build, 두 독립 리뷰로 검증했다.
- Next의 다중 lockfile workspace-root warning은 기존과 같으며, lockfile 삭제나 설정 변경은 승인 범위 밖이라 수행하지 않았다.

## 2026-09-18 포트폴리오 데모 최종 QA

- GitHub Actions production build는 이제 `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=false`와 `true` 두 변형을 matrix로 모두 빌드한다. 일반 운영 화면과 포트폴리오 체험 UI가 각각 production compile을 통과해야 한다.
- `scripts/portfolio-deployment-contract.test.js`는 Firebase Hosting의 `/api/demo-login -> demoLogin` rewrite, `deploy:firebase`의 전체 verify 선행 계약, production smoke 스크립트의 토큰 비노출 계약을 검증한다.
- `npm run smoke:production`은 기본적으로 `https://hebimall.web.app`의 홈과 로그인 페이지에서 최종 포트폴리오 문구를 확인한다.
- 실제 Custom Token 발급까지 확인하려면 배포 후 `STYNA_SMOKE_DEMO_LOGIN=true` 환경으로 `npm run smoke:production`을 실행한다. 토큰 값 자체는 출력하지 않는다.
- 배포 전 자동 품질 게이트는 `quality`, `rules`, demo-login false build, demo-login true build가 모두 성공해야 한다.
- 실제 Firebase 배포는 인증된 Firebase CLI 세션이 있는 환경에서 `firebase use hebimall` 확인 후 `npm run deploy:firebase`로 수행한다.

## 2026-09-21 HTML 캐시·정적 파일 일치 검증

- Firebase Hosting이 Next.js의 정적 생성 HTML에 붙은 `s-maxage=31536000`을 오래 캐시하면, 새 배포의 해시된 CSS·JS와 이전 HTML이 섞여 화면이 깨질 수 있다.
- `nextjsServer`는 `/_next/static/` 파일을 제외한 응답에 `private, no-cache, no-store, max-age=0, must-revalidate`를 먼저 설정한다. 해시 정적 파일의 immutable 캐시는 유지한다.
- `npm run smoke:production`은 홈·로그인 HTML의 `no-store`와 해당 HTML이 참조하는 Next CSS·JS의 HTTP 200을 확인한다. 화면 문구 확인만으로 배포 성공을 판정하지 않는다.
- 기존 CDN에 남은 장기 캐시 HTML은 코드 변경만으로 사라지지 않으므로, 운영 반영 시 Hosting·Functions를 같은 빌드로 배포한 뒤 기본 URL에서 smoke 검증을 다시 실행한다.
- Hosting 재배포 시 `events/2026-publication/raw/**`와 `main/banner-drafts/**`는 `hosting.ignore`로 제외해 게시 전 이미지를 공개하지 않는다.
