import 'server-only';

import winterEditorialBatchA from '../_editorial/pilot-winter-a.json';
import winterEditorialBatchB from '../_editorial/pilot-winter-b.json';
import generalEditorialBatch from '../_editorial/pilot-general.json';
import winterNextA from '../_editorial/winter-next-a.json';
import winterNextB from '../_editorial/winter-next-b.json';
import winterNextC from '../_editorial/winter-next-c.json';
import springEditorialBatchA from '../_editorial/spring-a.json';
import springEditorialBatchB from '../_editorial/spring-b.json';
import summerEditorialBatchA from '../_editorial/summer-a.json';
import summerEditorialBatchB from '../_editorial/summer-b.json';
import autumnEditorialBatchA from '../_editorial/autumn-a.json';
import autumnEditorialBatchB from '../_editorial/autumn-b.json';
import regularEditorialBatchA from '../_editorial/regular-a.json';
import regularEditorialBatchB from '../_editorial/regular-b.json';
import regularEditorialBatchC from '../_editorial/regular-c.json';
import regularEditorialBatchD from '../_editorial/regular-d.json';
import type { ProductEditorialStory } from './productEditorialTypes';

const approvedStories = new Map<string, ProductEditorialStory>([
  ['style-now-winter-01', {
    basePath: '/products/editorial/winter-2026/style-now-winter-01',
    hero: {
      title: '겨울 도심의 롱 구스다운',
      alt: '겨울 도심에서 후드를 올려 쓴 전신 착용 모습',
    },
    chapters: {
      wear: {
        title: '종아리까지 내려오는 길이',
        description: '어깨에서 밑단까지 곧게 이어지는 실루엣을 전신 착용컷에서 확인해 보세요.',
        alt: '종아리까지 내려오는 착용 모습',
      },
      angle: {
        title: '큰 후드와 세로 퀼팅',
        alt: '큰 후드와 세로 퀼팅이 보이는 옆모습',
        details: [
          { label: '후드', description: '머리를 둥글게 감싸는 볼륨' },
          { label: '퀼팅', description: '몸판을 따라 길게 내려오는 봉제선' },
        ],
      },
      construction: {
        title: '앞섶 아래 감춰진 지퍼',
        description: '넓은 앞섶이 지퍼를 덮어 잠갔을 때 겉에서 지퍼가 드러나지 않습니다.',
        alt: '앞섶을 젖혀 안쪽 지퍼를 보여주는 모습',
      },
      texture: {
        title: '미드나이트 네이비 나일론',
        description: '잔잔한 나일론 표면과 세로 봉제선을 가까이에서 볼 수 있습니다. 충전재는 구스다운입니다.',
        alt: '네이비 나일론 겉감과 세로 봉제선 확대',
      },
    },
  }],
  ['style-now-winter-03', {
    basePath: '/products/editorial/winter-2026/style-now-winter-03',
    hero: {
      title: '길게 떨어지는 차콜 더블 코트',
      alt: '차콜 롱 코트의 전체 실루엣',
    },
    chapters: {
      wear: {
        title: '종아리까지 이어지는 코트 길이',
        description: '전신 착용컷에서 어깨부터 밑단까지 이어지는 코트의 비율을 볼 수 있습니다.',
        alt: '종아리까지 내려오는 전신 착용 모습',
      },
      angle: {
        title: '비스듬히 본 코트의 실루엣',
        description: '비스듬한 각도에서 옆선과 앞여밈이 어떻게 이어지는지 볼 수 있습니다.',
        alt: '옆선과 앞여밈이 드러나는 사선 각도',
      },
      construction: {
        title: '두 줄 단추와 피크드 라펠',
        description: '겹쳐지는 앞섶에 단추가 두 줄로 놓이고, 뾰족한 라펠 끝은 어깨 쪽을 향합니다.',
        alt: '두 줄 단추와 위로 뾰족한 라펠 확대',
      },
      texture: {
        title: '차콜 울·캐시미어 혼방',
        description: '이중직 울·캐시미어 혼방 원단의 표면과 차콜색 실의 결을 가까이에서 볼 수 있습니다.',
        alt: '차콜 울·캐시미어 혼방 원단의 결 확대',
      },
    },
  }],
  ['style-now-winter-05', {
    basePath: '/products/editorial/winter-2026/style-now-winter-05',
    hero: {
      title: '굵게 짠 크림 케이블 니트',
      alt: '크림색 케이블 니트의 몸판과 소매가 드러나는 모습',
    },
    chapters: {
      wear: {
        title: '여유 있게 떨어지는 실루엣',
        description: '착용했을 때 몸판과 소매에 생기는 여유를 볼 수 있습니다.',
        alt: '크림 니트의 여유 있는 몸판과 소매 착용 모습',
      },
      angle: {
        title: '옆에서 드러나는 소매 볼륨',
        description: '비스듬한 각도에서 도톰한 소매와 몸판의 두께가 드러납니다.',
        alt: '옆에서 본 크림 니트 소매와 몸판',
      },
      construction: {
        title: '높은 리브 넥과 드롭 숄더',
        description: '골지로 짠 목 부분이 높게 올라오고, 소매를 연결한 선은 어깨 아래에 놓입니다.',
        alt: '높은 골지 넥과 어깨 아래 소매 연결선 확대',
      },
      texture: {
        title: '굵은 울 실과 케이블 짜임',
        description: '교차하는 실이 도드라지며 크림색 울 원단에 도톰한 케이블 무늬를 만듭니다.',
        alt: '굵은 크림색 울 실과 케이블 조직 확대',
      },
    },
  }],
  ['style-now-winter-07', {
    basePath: '/products/editorial/winter-2026/style-now-winter-07',
    hero: {
      title: '미드나이트 블루 메리노 터틀넥',
      alt: '미드나이트 블루 터틀넥의 목과 몸판 실루엣',
    },
    chapters: {
      wear: {
        title: '몸에 가깝게 떨어지는 핏',
        description: '몸판이 몸선을 따라 내려와 재킷이나 코트 안에 겹쳐 입기 좋은 실루엣입니다.',
        alt: '메리노 터틀넥의 슬림한 실루엣을 보여주는 착용컷',
      },
      angle: {
        title: '옆에서 본 목과 어깨선',
        description: '목을 감싸는 높이와 어깨로 이어지는 선을 옆 각도에서 볼 수 있습니다.',
        alt: '목과 어깨선이 보이는 터틀넥 옆모습',
      },
      construction: {
        title: '접힌 터틀넥과 목둘레 연결부',
        description: '접어 입는 목 끝과 골지 넥이 몸판에 이어지는 부분을 가까이에서 볼 수 있습니다.',
        alt: '접힌 골지 넥과 몸판을 연결한 목둘레 확대',
      },
      texture: {
        title: '메리노 울의 가는 골지',
        description: '미드나이트 블루 메리노 울에 촘촘하게 반복된 세로 골지가 보입니다.',
        alt: '미드나이트 블루 메리노 울의 가는 세로 골지 확대',
      },
    },
  }],
  ['style-now-winter-12', {
    basePath: '/products/editorial/winter-2026/style-now-winter-12',
    hero: {
      title: '블랙 레더 첼시부츠',
      alt: '블랙 첼시부츠의 가죽 몸체와 밑창이 드러나는 모습',
    },
    chapters: {
      wear: {
        title: '발목까지 올라오는 높이',
        description: '착용컷에서 바지 밑단과 부츠가 만나는 높이를 확인할 수 있습니다.',
        alt: '바지 밑단 아래 발목 높이의 첼시부츠를 신은 모습',
      },
      angle: {
        title: '옆에서 본 두꺼운 러그 솔',
        description: '옆모습에서 러버 솔의 두께와 밑창 가장자리의 굴곡이 드러납니다.',
        alt: '부츠의 옆선과 두꺼운 러그 솔',
      },
      construction: {
        title: '신축 패널과 가죽 접합선',
        description: '발목 옆 신축 패널을 둘러싼 봉제선이 가죽 몸체와 맞닿습니다.',
        alt: '측면 신축 패널과 가죽 접합선 확대',
      },
      texture: {
        title: '블랙 코팅 소가죽의 표면',
        description: '코팅 소가죽의 잔잔한 결을 가장자리 봉제 마감과 함께 볼 수 있습니다.',
        alt: '블랙 코팅 소가죽의 표면과 봉제 마감 확대',
      },
    },
  }],
  ['style-now-winter-16', {
    basePath: '/products/editorial/winter-2026/style-now-winter-16',
    hero: {
      title: '아이스 실버 패딩 토트백',
      alt: '아이스 실버 토트백의 넓은 몸체와 손잡이',
    },
    chapters: {
      wear: {
        title: '손에 들었을 때의 비율',
        description: '몸 옆에 들었을 때 가방의 폭과 손잡이 길이를 볼 수 있습니다.',
        alt: '넓은 손잡이로 실버 토트백을 들어 올린 모습',
      },
      angle: {
        title: '가로로 넓은 가방의 볼륨',
        description: '비스듬한 각도에서 몸체의 폭과 패딩 층이 만드는 볼륨이 드러납니다.',
        alt: '가로로 넓고 도톰한 패딩 토트백의 사선 모습',
      },
      construction: {
        title: '손잡이를 고정하는 봉제선',
        description: '넓은 손잡이 끝이 가방 몸체에 이어지는 부분을 가까이에서 볼 수 있습니다.',
        alt: '넓은 손잡이 끝과 가방 몸체를 잇는 봉제부 확대',
      },
      texture: {
        title: '아이스 실버 퀼팅 나일론',
        description: '나일론 표면의 은은한 광택과 면을 나누는 퀼팅 봉제선이 보입니다.',
        alt: '아이스 실버 나일론 표면과 퀼팅 봉제선 확대',
      },
    },
  }],
  ...Object.entries(winterEditorialBatchA),
  ...Object.entries(winterEditorialBatchB),
  ...Object.entries(generalEditorialBatch),
  ...Object.entries(winterNextA),
  ...Object.entries(winterNextB),
  ...Object.entries(winterNextC),
  ...Object.entries(springEditorialBatchA),
  ...Object.entries(springEditorialBatchB),
  ...Object.entries(summerEditorialBatchA),
  ...Object.entries(summerEditorialBatchB),
  ...Object.entries(autumnEditorialBatchA),
  ...Object.entries(autumnEditorialBatchB),
  ...Object.entries(regularEditorialBatchA),
  ...Object.entries(regularEditorialBatchB),
  ...Object.entries(regularEditorialBatchC),
  ...Object.entries(regularEditorialBatchD),
]);

export function getProductEditorialStory(productId: string) {
  return approvedStories.get(productId);
}
