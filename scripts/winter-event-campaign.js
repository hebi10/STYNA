const fs = require('node:fs');
const path = require('node:path');
const campaign = require('./winter-event-campaign.json');
const productManifest = require('./style-now-image-manifest.json');
const { UNSUPPORTED_PUBLIC_COPY } = require('./event-publication-manifest');

const publicDir = path.resolve(__dirname, '../public');
const productionProject = 'hebimall';
const winterProducts = productManifest.seasons.find(season => season.key === 'winter').products;
const productIds = new Set(winterProducts.map((_, index) => (
  `style-now-winter-${String(index + 1).padStart(2, '0')}`
)));

function validateCampaign() {
  const eventIds = new Set();

  for (const event of campaign.events) {
    if (!/^event-2026-12-[a-z-]+$/.test(event.id) || eventIds.has(event.id)) {
      throw new Error(`기획전 ID가 올바르지 않거나 중복되었습니다: ${event.id}`);
    }
    eventIds.add(event.id);

    const copy = [event.title, event.description, event.editorial];
    if (copy.some(text => !text?.trim()) || UNSUPPORTED_PUBLIC_COPY.test(copy.join(' '))) {
      throw new Error(`기획전 문구를 확인해 주세요: ${event.id}`);
    }
    if (!(new Date(event.startDate) < new Date(event.endDate))) {
      throw new Error(`기획전 기간이 올바르지 않습니다: ${event.id}`);
    }
    if (!event.featuredProductIds?.length || event.featuredProductIds.some(id => !productIds.has(id))) {
      throw new Error(`겨울 시즌 상품 연결을 확인해 주세요: ${event.id}`);
    }
    for (const image of [event.bannerImage, event.thumbnailImage]) {
      if (!/^\/style-now\/winter\/[a-z0-9-]+\.webp$/.test(image) || !fs.existsSync(path.join(publicDir, image))) {
        throw new Error(`기획전 이미지가 없습니다: ${image}`);
      }
    }
  }
}

async function seedEmulator() {
  const emulatorHost = process.env.FIRESTORE_EMULATOR_HOST;
  const projectId = process.env.WINTER_EVENT_EMULATOR_PROJECT_ID;
  if (!/^(127\.0\.0\.1|localhost):\d+$/.test(emulatorHost || '') || !/^demo-[a-z0-9-]+$/.test(projectId || '')) {
    throw new Error('로컬 Firestore Emulator와 demo- 프로젝트에서만 기획전을 추가할 수 있습니다.');
  }

  const { initializeApp, deleteApp } = require('firebase-admin/app');
  const { getFirestore } = require('firebase-admin/firestore');
  const app = initializeApp({ projectId });

  try {
    await writeCampaign(getFirestore(app));
  } finally {
    await deleteApp(app);
  }
}

function getCampaignRefs(db) {
  const productIds = [...new Set(campaign.events.flatMap(event => event.featuredProductIds))];
  return {
    products: productIds.map(id => db.collection('products').doc(id)),
    events: campaign.events.map(event => db.collection('events').doc(event.id)),
  };
}

function toEventFields(event) {
  const { Timestamp } = require('firebase-admin/firestore');
  return {
    title: event.title,
    description: event.description,
    content: `${event.editorial}\n\n가격과 재고는 연결된 상품 화면에서 확인할 수 있습니다.`,
    bannerImage: event.bannerImage,
    thumbnailImage: event.thumbnailImage,
    detailImage: event.bannerImage,
    featuredProductIds: event.featuredProductIds,
    eventType: 'special',
    eligibilityType: 'none',
    rewardType: 'none',
    isActive: true,
    publicPolicyVerified: true,
    publicationVersion: campaign.version,
    startDate: Timestamp.fromDate(new Date(event.startDate)),
    endDate: Timestamp.fromDate(new Date(event.endDate)),
    hasMaxParticipants: false,
  };
}

function getPendingEvents(products, snapshots) {
  const unavailable = products.filter(product => product.get('status') !== 'active');
  if (unavailable.length) {
    throw new Error(`활성 겨울 상품을 먼저 준비해 주세요: ${unavailable.map(product => product.id).join(', ')}`);
  }

  return snapshots.flatMap((snapshot, index) => {
    const fields = toEventFields(campaign.events[index]);
    if (!snapshot.exists) return [{ ref: snapshot.ref, fields }];

    const matches = Object.entries(fields).every(([key, expected]) => {
      const actual = snapshot.get(key);
      return typeof expected?.isEqual === 'function'
        ? actual !== undefined && expected.isEqual(actual)
        : JSON.stringify(actual) === JSON.stringify(expected);
    });
    if (!matches) throw new Error(`기존 이벤트를 덮어쓸 수 없습니다: ${snapshot.id}`);
    return [];
  });
}

async function writeCampaign(db) {
  const { FieldValue } = require('firebase-admin/firestore');
  const refs = getCampaignRefs(db);
  return db.runTransaction(async transaction => {
    const products = await transaction.getAll(...refs.products);
    const snapshots = await transaction.getAll(...refs.events);
    const pending = getPendingEvents(products, snapshots);
    for (const { ref, fields } of pending) {
      transaction.create(ref, {
        ...fields,
        participantCount: 0,
        createdAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
    return pending.length;
  });
}

async function runProduction(command, confirmedProject) {
  if (confirmedProject !== `--project=${productionProject}` || process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error(`운영 기획전 명령에 --project=${productionProject}가 필요합니다.`);
  }

  const { db, projectId } = require('./util-firestore-admin');
  if (projectId !== productionProject || process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error('운영 Firestore 프로젝트가 일치하지 않습니다.');
  }

  const images = [...new Set(campaign.events.flatMap(event => [event.bannerImage, event.thumbnailImage]))];
  await Promise.all(images.map(async image => {
    const response = await fetch(`https://${productionProject}.web.app${image}`, { method: 'HEAD' });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) {
      throw new Error(`운영에서 이미지를 열 수 없습니다: ${image}`);
    }
  }));

  if (command === 'publish') {
    const created = await writeCampaign(db);
    console.log(`운영 겨울 기획전 ${created}개 공개, 기존 일치 ${campaign.events.length - created}개`);
    return;
  }

  const refs = getCampaignRefs(db);
  const [products, snapshots] = await Promise.all([db.getAll(...refs.products), db.getAll(...refs.events)]);
  const pending = getPendingEvents(products, snapshots);
  console.log(`운영 확인 완료: 신규 ${pending.length}개, 기존 일치 ${campaign.events.length - pending.length}개, 상품 ${products.length}개, 이미지 ${images.length}개`);
}

async function main() {
  const command = process.argv[2];
  validateCampaign();

  if (command === 'seed-emulator') {
    await seedEmulator();
    console.log(`로컬 Firestore 겨울 기획전 ${campaign.events.length}개 준비 완료`);
  } else if (command === 'validate') {
    console.log(`겨울 기획전 ${campaign.events.length}개 콘텐츠 검증 완료`);
  } else if (command === 'preflight' || command === 'publish') {
    await runProduction(command, process.argv[3]);
  } else {
    throw new Error('validate, seed-emulator, preflight 또는 publish를 지정해 주세요.');
  }
}

void main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
