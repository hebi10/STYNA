const fs = require('fs');
const path = require('path');

describe('Firebase Hosting 공개 파일 경계', () => {
  it('게시 전 raw 이미지와 배너 초안을 배포 대상에서 제외한다', () => {
    const firebaseConfig = JSON.parse(
      fs.readFileSync(path.join(__dirname, '..', 'firebase.json'), 'utf8'),
    );

    expect(firebaseConfig.hosting.ignore).toEqual(
      expect.arrayContaining([
        'events/2026-publication/raw/**',
        'main/banner-drafts/**',
      ]),
    );
  });
});
