import type { Product } from '@/shared/types/product';
import type { Review, ReviewSummary } from '@/shared/types/review';

export interface DemoProductReviews {
  reviews: Review[];
  summary: ReviewSummary;
}

type Focus = {
  shape: string;
  outfit: string;
  finish: string;
  proportions: string;
  surface: string;
};

const tops: Focus = {
  shape: '어깨부터 밑단까지 떨어지는 핏',
  outfit: '평소 입는 데님',
  finish: '소매 끝 봉제',
  proportions: '어깨선과 밑단 길이',
  surface: '옷감 표면',
};

const clothing: Focus = {
  shape: '입었을 때 옆에서 보는 핏',
  outfit: '평소 드는 가방',
  finish: '목둘레와 가장자리 박음질',
  proportions: '느낌을 좌우하는 전체 길이',
  surface: '겉감 결',
};

const bottoms: Focus = {
  shape: '허리부터 밑단까지 떨어지는 라인',
  outfit: '흰 티와 운동화',
  finish: '허리단과 밑단 마감',
  proportions: '허리 위치와 밑단 길이',
  surface: '원단 표면',
};

const shoes: Focus = {
  shape: '앞코에서 뒤꿈치까지 이어지는 라인',
  outfit: '발목이 드러나는 기장의 바지',
  finish: '겉감과 밑창이 만나는 부분',
  proportions: '발볼이 들어가는 앞쪽 폭',
  surface: '겉감 표면',
};

const bags: Focus = {
  shape: '들었을 때 가방 몸통 모양',
  outfit: '검은색 위주의 출근복',
  finish: '손잡이 쪽 연결부 마감',
  proportions: '가방 폭과 몸 옆에 닿는 위치',
  surface: '가방 겉면',
};

const accessories: Focus = {
  shape: '착용했을 때 전체 모양',
  outfit: '장식 없는 기본 옷',
  finish: '끝부분과 가장자리의 마감',
  proportions: '전체 크기와 착용 위치',
  surface: '겉면에 빛이 닿는 부분',
};

const focusByCategory = new Map<string, Focus>([
  ['clothing', clothing], ['tops', tops], ['상의', tops],
  ['bottoms', bottoms], ['하의', bottoms],
  ['shoes', shoes], ['신발', shoes],
  ['bags', bags], ['가방', bags],
  ['accessories', accessories], ['액세서리', accessories],
]);

const generalFocus: Focus = {
  shape: '전체 모양과 비율',
  outfit: '평소 옷차림',
  finish: '표면과 가장자리가 만나는 부분',
  proportions: '전체 크기와 비율',
  surface: '표면 결',
};

type ReviewTopic = keyof Focus | 'comparison';

const titlesByFocus = new Map<Focus, Record<ReviewTopic, string>>([
  [tops, {
    shape: '어깨 핏이 예뻐요', outfit: '청바지에 잘 어울려요', finish: '소매 마감은 대체로 괜찮아요',
    proportions: '밑단 길이 확인해 보세요', surface: '가까이 보니 옷감이 예뻐요', comparison: '비슷한 상의 중에 골랐어요',
  }],
  [clothing, {
    shape: '전체 실루엣이 취향이에요', outfit: '있는 가방으로 충분해요', finish: '박음질도 살펴봤어요',
    proportions: '생각했던 기장과는 조금 달라요', surface: '겉감이 사진보다 마음에 들어요', comparison: '비슷한 옷 여러 벌 봤어요',
  }],
  [bottoms, {
    shape: '옆에서 봤을 때 핏이 좋아요', outfit: '흰 티 하나에 잘 어울려요', finish: '허리단이랑 밑단도 봤어요',
    proportions: '기장 한 번 확인하세요', surface: '원단 결이 마음에 들어요', comparison: '비슷한 기장 몇 개랑 비교했어요',
  }],
  [shoes, {
    shape: '신었을 때 옆라인이 예뻐요', outfit: '발목 보이는 바지랑 잘 맞아요', finish: '밑창 옆 마감은 괜찮아요',
    proportions: '발볼 넓으면 참고하세요', surface: '겉감 느낌이 제 취향이에요', comparison: '신발 두세 개 놓고 고민했어요',
  }],
  [bags, {
    shape: '들었을 때 모양이 예뻐요', outfit: '출근할 때 들기 무난해요', finish: '손잡이 쪽은 자세히 봤어요',
    proportions: '가방 폭 확인해 보세요', surface: '가방 겉면이 마음에 들어요', comparison: '고민한 가방 중 이게 제일 무난했어요',
  }],
  [accessories, {
    shape: '착용했을 때 모양이 더 예뻐요', outfit: '기본 옷에 같이 쓰기 좋아요', finish: '끝부분 마감은 무난해요',
    proportions: '크기는 눈대중으로 고르기 어려워요', surface: '빛 받았을 때 더 예뻐요', comparison: '비슷한 디자인 중에 골랐어요',
  }],
]);

type ReviewPrompt = {
  title: string;
  topic?: ReviewTopic;
  rating: 2 | 3 | 4 | 5;
  content: (focus: Focus, productName: string) => string;
};

const prompts: readonly ReviewPrompt[] = [
  {
    title: '막상 같이 보니 더 예쁘네요', rating: 5,
    content: ({ outfit }, name) => `${name} 사진 보고 생각했던 대로 ${outfit}에도 잘 어울려요. 옷 따로 챙길 필요 없이 있는 걸로 맞출 수 있어서 좋네요.`,
  },
  {
    title: '깔끔해서 좋아요', rating: 5,
    content: ({ finish }) => `${finish}도 깔끔해요. 마음에 들어요!`,
  },
  {
    title: '정면보다 옆모습이 취향', topic: 'shape', rating: 4,
    content: ({ shape }) => `정면만 봤을 때는 그냥 무난하다 싶었는데 ${shape} 쪽이 더 예쁘네요. 저는 옆에서 본 느낌이 좋았어요.`,
  },
  {
    title: '크기 잘 보고 고르세요', topic: 'proportions', rating: 3,
    content: ({ proportions }) => `${proportions} 쪽은 제가 생각한 느낌이랑 조금 달랐어요. 모양은 마음에 드는데 저처럼 눈대중으로 고르면 애매할 수도 있겠네요.`,
  },
  {
    title: '매치하기 쉬워요', topic: 'outfit', rating: 5,
    content: ({ outfit }) => `${outfit}에 대충 맞춰도 괜찮네요. 이런 게 결국 자주 손이 가요.`,
  },
  {
    title: '무난하게 잘 쓰고 있어요', rating: 4,
    content: () => '처음엔 너무 평범할까 했는데 오히려 그래서 편해요. 신경 써서 꾸미고 싶지 않은 날에도 잘 맞습니다.',
  },
  {
    title: '색감은 조금 다르게 느꼈어요', rating: 4,
    content: ({ surface }) => `${surface} 쪽은 화면에서 봤을 때랑 좀 달라 보였어요. 창가에서 보니 색이 또 다르게 보이네요. 전체적으로는 마음에 들어요.`,
  },
  {
    title: '딱 제가 찾던 느낌', rating: 5,
    content: ({ shape }) => `${shape}도 과한 느낌 없고 딱 좋아요.`,
  },
  {
    title: '가까이서 보니 더 마음에 들어요', topic: 'surface', rating: 5,
    content: ({ surface }) => `${surface} 쪽에 자잘하게 보이는 결이 제 취향이에요. 첫 사진에서는 잘 모르겠던 부분인데 저는 이게 제일 좋았어요.`,
  },
  {
    title: '비슷한 것 중에 이게 나았어요', topic: 'comparison', rating: 4,
    content: ({ shape }, name) => `${name} 포함해서 비슷한 것들 비교했는데 결국 이걸 골랐어요. ${shape} 쪽에 장식이 덜해서 제가 가지고 있는 옷이랑 잘 맞더라고요.`,
  },
  {
    title: '마감은 대체로 괜찮아요', topic: 'finish', rating: 4,
    content: ({ finish }) => `${finish} 쪽은 아주 가까이서 보면 조금 신경 쓰이는 곳이 있어요. 평소에는 잘 안 보여서 그냥 쓰려고요.`,
  },
  {
    title: '추천해요', rating: 5,
    content: () => '군더더기 없고 깔끔합니다. 생각보다 더 맘에 들어요.',
  },
  {
    title: '저한테는 좀 애매했어요', rating: 2,
    content: ({ proportions }) => `${proportions} 쪽에서 기대한 것과 차이가 났어요. 디자인 자체는 괜찮은데 저는 기존에 쓰던 쪽에 더 손이 가네요.`,
  },
  {
    title: '톤 맞춰서 같이 써봤어요', rating: 4,
    content: ({ outfit }) => `${outfit}에 맞춰 보니 훨씬 예뻐요. 처음에는 조금 밋밋하다 싶었는데 비슷한 톤으로 맞추니 괜찮네요.`,
  },
  {
    title: '사진 찍었을 때도 괜찮네요', rating: 5,
    content: ({ shape }) => `거울로 볼 때랑 사진으로 남겼을 때 느낌이 다른 경우가 있는데, ${shape} 쪽은 사진에서도 마음에 들었어요.`,
  },
  {
    title: '은근 이런 데서 차이가 나네요', rating: 5,
    content: ({ finish }) => `${finish} 부분이 정돈돼 있어서 좋아요. 저는 장식보다 이런 쪽을 많이 보는 편이라 만족합니다.`,
  },
  {
    title: '고민하다 골랐어요', rating: 4,
    content: () => '며칠 고민했는데 이제 보니 괜한 고민이었네요. 기본으로 두기 괜찮아요.',
  },
  {
    title: '첫인상보다 잘 어울려요', rating: 5,
    content: ({ outfit }) => `따로 봤을 때보다 ${outfit}에 같이 맞췄을 때 예쁘네요. 꾸민 느낌이 너무 세지 않아서 평일에도 쓸 수 있겠어요.`,
  },
  {
    title: '실내랑 밖에서 느낌이 달라요', rating: 3,
    content: ({ surface }) => `실내에서 볼 땐 괜찮았는데 밖에서는 ${surface} 쪽이 더 눈에 띄더라고요. 저는 조금 더 무난한 느낌을 기대했어요.`,
  },
  {
    title: '다른 조합도 해보려고요', rating: 5,
    content: ({ outfit }, name) => `${name} 사진 보고 처음에는 한 가지 조합만 생각했는데, ${outfit}에도 잘 맞네요. 주말엔 좀 더 편한 옷에 같이 써보려고요.`,
  },
  {
    title: '기본으로 두기 좋은 편', rating: 4,
    content: () => '튀는 부분이 없어서 아무 데나 잘 섞여요. 적당히 깔끔합니다.',
  },
  {
    title: '제 기준에는 무난했어요', rating: 3,
    content: ({ proportions }) => `${proportions} 쪽은 괜찮았는데 제가 원했던 분위기랑은 조금 다르네요. 깔끔한 걸 좋아하시면 더 마음에 드실 듯해요.`,
  },
  {
    title: '짧게 남겨요', rating: 5,
    content: () => '좋아요 :) 제가 기대한 느낌 그대로예요.',
  },
  {
    title: '한 번 쓰고 끝날 느낌은 아니에요', rating: 5,
    content: ({ outfit }) => `좀 특별한 날만 쓸까 했는데 ${outfit}에도 생각보다 잘 맞아요. 지난번 약속 때도 이 조합으로 나갔고 다음에도 그대로 할 것 같아요.`,
  },
];

const reviewerNicknames = [
  '모노산책', '오후네시', 'linenpark', '밤기차', '무채색수집가', '서랍정리중', 'min._zip', '초록메모',
  '노을일기', 'dailydot', '우유한잔', '온점하나', '벚꽃없는길', 'cloudroom', '밤산책러', '단추둘',
  '조용한옷장', '골목사진', 'haze.note', '잔물결', '주말느긋', '그레이오트', '파랑소다', 'mood_17',
  '페이퍼문', '산책후커피', '오늘도편하게', 'daily_ovo', '만년연필', '모래시계', 'neul.same', '달옆구름',
];

export function buildDemoProductReviews(product: Pick<Product, 'id' | 'name' | 'category'>): DemoProductReviews {
  let seed = 0;
  for (const character of product.id) {
    seed = (Math.imul(seed, 31) + character.charCodeAt(0)) >>> 0;
  }

  const count = 15 + seed % 6;
  const start = Math.floor(seed / 6) % prompts.length;
  const nicknameStart = Math.floor(seed / 24) % reviewerNicknames.length;
  const focus = focusByCategory.get(product.category.trim().toLowerCase()) ?? generalFocus;
  const titles = titlesByFocus.get(focus);
  const productName = product.name.trim() || '이 상품';
  const hour = 60 * 60 * 1000;
  const latest = Date.UTC(2026, 11, 6, 12) - seed % 24 * hour;

  const reviews = Array.from({ length: count }, (_, index) => {
    const prompt = prompts[(start + index) % prompts.length];
    const title = prompt.topic ? titles?.[prompt.topic] ?? prompt.title : prompt.title;
    const number = index + 1;
    const timestamp = latest - (index * 36 + (seed >>> (index % 24)) % 23) * hour;

    return {
      id: `demo-review:${product.id}:${number}`,
      productId: product.id,
      userId: `demo-reviewer:${product.id}:${number}`,
      userName: reviewerNicknames[(nicknameStart + index * 5) % reviewerNicknames.length],
      rating: prompt.rating,
      title,
      content: prompt.content(focus, productName),
      images: [],
      size: '',
      color: '',
      isRecommended: prompt.rating >= 4,
      verifiedPurchase: false,
      createdAt: new Date(timestamp),
      updatedAt: new Date(timestamp),
    };
  });

  const ratingDistribution: ReviewSummary['ratingDistribution'] = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let points = 0;
  let recommendations = 0;
  for (const review of reviews) {
    ratingDistribution[review.rating] += 1;
    points += review.rating;
    recommendations += Number(review.isRecommended);
  }

  return {
    reviews,
    summary: {
      totalReviews: reviews.length,
      averageRating: Math.round(points / reviews.length * 10) / 10,
      ratingDistribution,
      recommendationRate: Math.round(recommendations / reviews.length * 100),
    },
  };
}
