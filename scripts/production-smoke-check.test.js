const { spawn } = require('child_process');
const http = require('http');
const path = require('path');

const smokeScript = path.join(__dirname, 'production-smoke-check.js');

function runSmoke(baseUrl) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [smokeScript], {
      env: {
        ...process.env,
        STYNA_SMOKE_BASE_URL: baseUrl,
        STYNA_SMOKE_DEMO_LOGIN: 'false',
      },
    });
    let stderr = '';
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => resolve({ code, stderr }));
  });
}

async function withFixtureServer(options, test) {
  const server = http.createServer((req, res) => {
    if (req.url === '/') {
      res.setHeader('Cache-Control', options.cacheControl || 'no-store, max-age=0');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<html><head><link rel="stylesheet" href="/_next/static/css/home.css"></head><body>포트폴리오용 데모 사이트입니다 스타일나우<script src="/_next/static/chunks/home.js"></script></body></html>');
      return;
    }
    if (req.url === '/auth/login') {
      res.setHeader('Cache-Control', 'no-store, max-age=0');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<html><head></head><body>체험 모드로 바로 둘러보기 일반 사용자 체험 관리자 페이지 체험</body></html>');
      return;
    }
    if (req.url === '/_next/static/css/home.css' && options.missingCss) {
      res.statusCode = 404;
      res.end('Not Found');
      return;
    }
    if (req.url.startsWith('/_next/static/')) {
      res.statusCode = 200;
      res.end('asset');
      return;
    }
    res.statusCode = 404;
    res.end('Not Found');
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address();
    await test(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe('production smoke 정적 파일·HTML 캐시 계약', () => {
  it('현재 로그인 문구와 필요한 정적 파일을 갖춘 배포는 통과한다', async () => {
    await withFixtureServer({}, async (baseUrl) => {
      const result = await runSmoke(baseUrl);

      expect(result.stderr).toBe('');
      expect(result.code).toBe(0);
    });
  });

  it('페이지에 필요한 CSS가 404이면 실패한다', async () => {
    await withFixtureServer({ missingCss: true }, async (baseUrl) => {
      const result = await runSmoke(baseUrl);

      expect(result.code).toBe(1);
      expect(result.stderr).toContain('/_next/static/css/home.css');
    });
  });

  it('HTML이 1년 동안 CDN에 남는 설정이면 실패한다', async () => {
    await withFixtureServer({ cacheControl: 's-maxage=31536000' }, async (baseUrl) => {
      const result = await runSmoke(baseUrl);

      expect(result.code).toBe(1);
      expect(result.stderr).toContain('Cache-Control');
    });
  });
});
