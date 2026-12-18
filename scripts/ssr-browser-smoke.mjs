import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import path from 'node:path'
import { tmpdir } from 'node:os'

const DIST = new URL('../client/dist/', import.meta.url)
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean)
const chromePath = CHROME_CANDIDATES.find((candidate) => existsSync(candidate))

const equipment = {
  id: 'karcher-puzzi-8-1', slug: 'karcher-puzzi-8-1', name: 'Karcher Puzzi 8/1',
  category: 'Пылесосы, уборка и клининг', pricePerDay: 1800,
  pricing: { day1_10to20: 1500, day1: 1800, days2: 3000, days3: 4200, days7: 8000, days14: 14000, days30: 24000 },
  quantity: 2, availableQuantity: 2, images: ['/logo.png'],
  description: 'Моющий пылесос для мебели и ковров.', specifications: { Мощность: '1200 Вт' },
  createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
}
const article = {
  id: 1, title: 'Как выбрать технику в аренду', slug: 'test-article',
  excerpt: 'Практический гид по выбору оборудования.',
  content: '## Выбор техники\n\n[Забронировать Puzzi](/booking?equipment=karcher-puzzi-8-1)',
  image_url: null, category: 'Общее', tags: 'аренда,техника', author: 'ВозьмиМеня',
  published: true, views: 10, created_at: '2026-11-01T00:00:00.000Z', updated_at: '2026-11-01T00:00:00.000Z',
}
const mattressSlug = 'kak-pochistit-matras-doma-moyushchim-pylesosom'
const karaoke = {
  ...article,
  id: 2,
  slug: 'test-karaoke',
  title: 'Караоке дома',
  content: '[Забронировать PartyBox 320 с микрофонами](/booking?equipment=jbl-partybox-320,jbl-partybox-wireless-microphones)',
}
const bookingEquipment = [
  equipment,
  { ...equipment, id: 'test-puzzi-10-1', slug: 'karcher-puzzi-10-1', name: 'Karcher Puzzi 10/1' },
  { ...equipment, id: 'test-karcher-wd5', slug: 'karcher-wd5', name: 'Karcher WD5', pricing: { ...equipment.pricing, weekendDay: 2200 } },
  { ...equipment, id: 'test-jbl-partybox-320', slug: 'jbl-partybox-320', name: 'JBL Partybox 320', category: 'Аудиооборудование' },
  { ...equipment, id: 'jbl-partybox-wireless-microphones', slug: 'mikrofony-jbl', name: 'Микрофоны JBL', category: 'Аудиооборудование' },
]

const json = (response, payload, status = 200) => {
  response.writeHead(status, { 'Content-Type': 'application/json' })
  response.end(JSON.stringify(payload))
}

function createMockApi(bookings) {
  return createServer((request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1')
    if (url.pathname === '/api/equipment/stats') return json(response, { success: true, data: { totalEquipment: 1, totalCategories: 1 } })
    if (url.pathname === '/api/equipment/categories/counts') return json(response, { success: true, data: { [equipment.category]: 1 } })
    if (url.pathname === `/api/equipment/${equipment.id}`) return json(response, { success: true, data: equipment })
    if (url.pathname === '/api/equipment') return json(response, { data: bookingEquipment, total: bookingEquipment.length, page: 1, limit: Number(url.searchParams.get('limit') || 12), totalPages: 1 })
    if (url.pathname === '/api/offices') return json(response, { success: true, data: [
      { id: 1, name: 'Волжская', address: 'Москва, Волжский бульвар, 51с15' },
      { id: 2, name: 'Динамо', address: 'Москва, улица Расковой, 1' },
    ] })
    if (['/api/analytics/booking-funnel', '/api/analytics/booking-journey'].includes(url.pathname) && request.method === 'POST') {
      response.writeHead(204)
      response.end()
      return
    }
    if (url.pathname === '/api/bookings' && request.method === 'POST') {
      let body = ''
      request.setEncoding('utf8')
      request.on('data', (chunk) => { body += chunk })
      request.on('end', () => {
        bookings.push(JSON.parse(body))
        json(response, { success: true, data: { id: 'local-booking-journey' } })
      })
      return
    }
    if (url.pathname === `/api/articles/slug/${article.slug}`) return json(response, article)
    if (url.pathname === `/api/articles/slug/${mattressSlug}`) return json(response, { ...article, slug: mattressSlug })
    if (url.pathname === '/api/articles/slug/kak-ubrat-stroitelnuyu-pyl-posle-remonta') {
      return json(response, { ...article, slug: 'kak-ubrat-stroitelnuyu-pyl-posle-remonta' })
    }
    if (url.pathname === `/api/articles/slug/${karaoke.slug}`) return json(response, karaoke)
    if (url.pathname === '/api/articles' || url.pathname.startsWith('/api/articles/popular') || url.pathname.startsWith('/api/articles/recent')) return json(response, [article])
    return json(response, { message: 'not found' }, 404)
  })
}

const instrumentation = `<script>
(() => {
  const errors = [];
  const record = (value) => errors.push(String(value && value.message ? value.message : value));
  const originalError = console.error.bind(console);
  console.error = (...args) => { record(args.join(' ')); originalError(...args); };
  addEventListener('error', (event) => { if (event.error) record(event.error); });
  addEventListener('unhandledrejection', (event) => record(event.reason));
  const originalFetch = fetch.bind(window);
  const journeyStages = [];
  window.fetch = async (...args) => {
    const url = new URL(args[0] instanceof Request ? args[0].url : args[0], location.href);
    const isLocalApi = url.origin === location.origin && url.pathname.startsWith('/api/');
    try {
      const response = await originalFetch(...args);
      if (isLocalApi && !response.ok) record('API ' + response.status + ' ' + url.pathname);
      if (isLocalApi && url.pathname === '/api/analytics/booking-journey' && response.ok) {
        const { source, stage } = JSON.parse(args[1].body);
        journeyStages.push(source + ':' + stage);
      }
      return response;
    } catch (error) {
      if (isLocalApi) record(error);
      throw error;
    }
  };
  if (location.pathname === '/') {
    setTimeout(() => document.querySelector('a[href="/blog"]')?.click(), 1000);
  }
  const articleSlug = location.pathname.split('/')[2];
  if (['test-article', 'test-karaoke', '${mattressSlug}'].includes(articleSlug)) {
    window.dataLayer ||= [];
    setTimeout(() => document.querySelector('a[href^="/booking?equipment="]')?.click(), 1000);
  }
  if (articleSlug === '${mattressSlug}') {
    const setInput = (name, value) => {
      const field = document.querySelector('input[name="' + name + '"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
      field.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const form = () => document.querySelector('form');
    const next = () => form().requestSubmit();
    const stage = () => document.querySelector('ol[aria-label="Шаги бронирования"] [aria-current="step"]')?.textContent?.trim().charAt(0);
    const selectOffice = (value) => {
      const field = form().querySelector('[name=officeId]');
      field.value = value;
      field.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const delivery = new URLSearchParams(location.search).has('delivery');
    const steps = [];
    setTimeout(() => {
      setInput('endDate', '2099-12-05');
      next();
    }, 1750);
    setTimeout(() => {
      document.documentElement.dataset.bookingRejectedIso = String(stage() === '1' && Boolean(document.querySelector('form [role="alert"]')));
      setInput('endDate', '05.12.2099');
      steps.push(stage());
      next();
    }, 1900);
    setTimeout(() => {
      steps.push(stage());
      if (delivery) {
        form().querySelector('[name=deliveryMethod][value=delivery]').click();
      } else {
        selectOffice('2');
      }
    }, 2200);
    setTimeout(() => {
      if (delivery) {
        next();
      } else {
        Array.from(form().querySelectorAll('button')).find(button => button.textContent.trim() === 'Назад').click();
      }
    }, 2400);
    setTimeout(() => {
      steps.push(stage());
      if (delivery) {
        const address = form().querySelector('[name=deliveryAddress]');
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(address, 'Тестовый адрес');
        address.dispatchEvent(new Event('input', { bubbles: true }));
      }
      next();
    }, 2600);
    setTimeout(() => {
      steps.push(stage());
      if (!delivery && form().querySelector('[name=officeId]').value !== '2') throw new Error('Потерян выбранный постамат');
      if (!delivery) next();
    }, 2850);
    setTimeout(() => {
      steps.push(stage());
      document.documentElement.dataset.bookingSteps = steps.join(',');
      setInput('customerName', 'Тестовый Клиент');
      setInput('customerPhone', '89990000000');
      for (const name of ['offerAccepted', 'agreementAccepted', 'privacyAccepted']) {
        document.querySelector('input[name="' + name + '"]').click();
      }
    }, 3150);
    setTimeout(next, 3450);
  }
  if (location.pathname === '/arenda-pylesosov-moskva' && new URLSearchParams(location.search).has('choose')) {
    window.dataLayer ||= [];
    setTimeout(() => {
      document.documentElement.dataset.catalogFitsViewport = String(document.documentElement.scrollWidth <= innerWidth);
      document.querySelector('#vybor-modeli a[href="/booking?equipment=karcher-puzzi-10-1"]')?.click();
    }, 1000);
  }
  if (location.pathname === '/arenda-audiooborudovaniya-moskva') {
    window.dataLayer ||= [];
    setTimeout(() => {
      document.documentElement.dataset.audioFitsViewport = String(document.documentElement.scrollWidth <= innerWidth);
      document.querySelector('#jbl-s-mikrofonami a[href^="/booking?equipment=jbl-partybox-320"]')?.click();
      document.documentElement.dataset.audioBookingTracked = String(window.dataLayer.some(
        item => item?.event === 'booking_click' && item.source === 'category_audio_kit'
      ));
      document.documentElement.dataset.audioBookingCampaign = new URLSearchParams(location.search).get('utm_campaign') || '';
    }, 1000);
  }
  if (location.pathname === '/blog/kak-ubrat-stroitelnuyu-pyl-posle-remonta') {
    setTimeout(() => document.querySelector('a[href$="#wd5-price-estimate"]')?.click(), 1000);
  }
  if (new URLSearchParams(location.search).has('wd5-estimate-test')) {
    window.dataLayer ||= [];
    const data = document.documentElement.dataset;
    const setDate = (value) => {
      const field = document.querySelector('#wd5-estimate-start');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, value);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const total = () => document.querySelector('#wd5-estimate-total').textContent.replace(/[^0-9]/g, '');
    setTimeout(() => setDate('2099-12-03'), 900);
    setTimeout(() => { data.wd5Weekday = total(); setDate('2099-12-04'); }, 1200);
    setTimeout(() => {
      data.wd5Weekend = total();
      const days = document.querySelector('#wd5-estimate-days');
      days.value = '7';
      days.dispatchEvent(new Event('change', { bubbles: true }));
    }, 1500);
    setTimeout(() => {
      data.wd5Week = total();
      data.wd5FitsViewport = String(document.documentElement.scrollWidth <= innerWidth);
      document.querySelector('#wd5-price-estimate a[href^="/booking?equipment=karcher-wd5"]').click();
    }, 1800);
  }
  setTimeout(() => {
    document.documentElement.dataset.hydrationErrors = JSON.stringify(errors);
    document.documentElement.dataset.hydrationReady = String(Boolean(document.querySelector('#root h1')));
    document.documentElement.dataset.spaPath = location.pathname;
    document.documentElement.dataset.cookieBanner = String(document.body.textContent.includes('Мы используем cookie'));
    document.documentElement.dataset.whatsapp = String(Boolean(document.querySelector('a[href^="https://wa.me/"]')));
    document.documentElement.dataset.bookingForm = String(Boolean(document.querySelector('form')));
    document.documentElement.dataset.viewportWidth = String(innerWidth);
    document.documentElement.dataset.fitsViewport = String(document.documentElement.scrollWidth <= innerWidth);
    if (location.hash === '#wd5-price-estimate') {
      const target = document.querySelector(location.hash)?.getBoundingClientRect();
      document.documentElement.dataset.wd5AnchorVisible = String(Boolean(target && target.top >= 0 && target.top < innerHeight));
    }
    if (document.documentElement.dataset.wd5Week) {
      document.documentElement.dataset.wd5BookingStart = document.querySelector('input[name="startDate"]')?.value || '';
      document.documentElement.dataset.wd5BookingEnd = document.querySelector('input[name="endDate"]')?.value || '';
    }
    document.documentElement.dataset.bookingSelected = Array.from(document.querySelectorAll('#booking-equipment option:disabled')).map(option => option.value).join(',');
    const click = (window.dataLayer || []).find(item => item?.event === 'booking_cta_click');
    document.documentElement.dataset.bookingArticleSlug = click?.article_slug || '';
    document.documentElement.dataset.bookingEquipment = click?.equipment || '';
    document.documentElement.dataset.bookingSource = click?.source || '';
    document.documentElement.dataset.journeyStages = journeyStages.sort().join(',');
  }, 4200);
})();
</script>`

const contentTypes = new Map([
  ['.js', 'text/javascript; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.png', 'image/png'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
  ['.svg', 'image/svg+xml'], ['.woff2', 'font/woff2'], ['.ico', 'image/x-icon'],
])

function createGateway({ apiOrigin, ssrOrigin }) {
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url || '/', 'http://127.0.0.1')
      if (url.pathname === '/__mobile-smoke') {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        let scenarioPath = '/blog/test-karaoke'
        if (url.searchParams.has('delivery')) scenarioPath = `/blog/${mattressSlug}?delivery=1`
        if (url.searchParams.has('catalog')) scenarioPath = '/arenda-pylesosov-moskva?choose'
        if (url.searchParams.has('audio')) scenarioPath = '/arenda-audiooborudovaniya-moskva?utm_source=yandex_maps&amp;utm_medium=profile&amp;utm_campaign=volzhskaya'
        if (url.searchParams.has('wd5')) scenarioPath = '/arenda-stroitelnogo-pylesosa-posle-remonta-moskva?wd5-estimate-test'
        response.end(`<!doctype html><iframe width="390" height="844" src="${scenarioPath}"></iframe><script>
          const frame = document.querySelector('iframe');
          let interval = setInterval(() => {
            const data = frame.contentDocument?.documentElement?.dataset;
            if (data?.viewportWidth) {
              Object.assign(document.documentElement.dataset, data);
              clearInterval(interval);
            }
          }, 100);
        </script>`)
        return
      }
      if (url.pathname.startsWith('/api/')) {
        const chunks = []
        for await (const chunk of request) chunks.push(chunk)
        const body = chunks.length ? Buffer.concat(chunks) : undefined
        const upstream = await fetch(`${apiOrigin}${url.pathname}${url.search}`, {
          method: request.method,
          headers: request.headers['content-type'] ? { 'Content-Type': request.headers['content-type'] } : undefined,
          body,
        })
        response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'application/json' })
        response.end(Buffer.from(await upstream.arrayBuffer()))
        return
      }

      if (url.pathname.startsWith('/assets/') || /\.(?:png|jpe?g|svg|ico|woff2|css|js|json|webmanifest|txt)$/.test(url.pathname)) {
        const relativePath = url.pathname.replace(/^\/+/, '')
        const fileUrl = new URL(relativePath, DIST)
        if (!fileUrl.href.startsWith(DIST.href)) throw new Error('invalid static path')
        const body = await readFile(fileUrl)
        response.writeHead(200, { 'Content-Type': contentTypes.get(path.extname(relativePath)) || 'application/octet-stream' })
        response.end(body)
        return
      }

      const upstream = await fetch(`${ssrOrigin}${url.pathname}${url.search}`)
      let body = await upstream.text()
      if ((upstream.headers.get('content-type') || '').includes('text/html')) {
        body = body.replace('</body>', `${instrumentation}</body>`)
      }
      response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'text/html; charset=utf-8' })
      response.end(body)
    } catch (error) {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' })
      response.end(error instanceof Error ? error.message : String(error))
    }
  })
}

async function listen(server) {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  return `http://127.0.0.1:${address.port}`
}

async function close(server) {
  if (!server.listening) return
  server.close()
  await once(server, 'close')
}

async function dumpDom(url) {
  const userDataDir = await mkdtemp(path.join(tmpdir(), 'vozmimenya-ssr-smoke-'))
  try {
    return await new Promise((resolve, reject) => {
      const child = spawn(chromePath, [
        '--headless=new', '--disable-gpu', '--no-sandbox', '--disable-dev-shm-usage',
        '--disable-background-networking', '--disable-extensions', '--hide-scrollbars',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        `--user-data-dir=${userDataDir}`, '--virtual-time-budget=5000', '--dump-dom', url,
      ], { stdio: ['ignore', 'pipe', 'pipe'] })
      let stdout = ''
      let stderr = ''
      child.stdout.on('data', (chunk) => { stdout += chunk.toString('utf8') })
      child.stderr.on('data', (chunk) => { stderr += chunk.toString('utf8') })
      child.once('error', reject)
      child.once('close', (code) => code === 0 ? resolve(stdout) : reject(new Error(`Chrome exited ${code}: ${stderr.slice(-2000)}`)))
    })
  } finally {
    await rm(userDataDir, { recursive: true, force: true })
  }
}

function attribute(html, name) {
  return html.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1]
}

async function main() {
  assert.ok(chromePath, 'Chrome/Chromium not found; set CHROME_PATH')
  assert.ok(existsSync(new URL('../client/dist/index.html', import.meta.url)), 'Run the client build before browser smoke')

  const bookings = []
  const api = createMockApi(bookings)
  const apiOrigin = await listen(api)
  process.env.SSR_API_URL = `${apiOrigin}/api`
  const { createSsrServer } = await import(new URL('../client/ssr-server.mjs', import.meta.url))
  const ssr = await createSsrServer()
  const ssrOrigin = await listen(ssr)
  const gateway = createGateway({ apiOrigin, ssrOrigin })
  const origin = await listen(gateway)

  try {
    const canaryRoutes = [
      '/',
      '/arenda-pylesosov-moskva',
      '/arenda-karaoke-komplekta-moskva',
      '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva',
      '/equipment/karcher-puzzi-8-1',
      '/blog/test-article',
      '/rental-agreement',
    ]
    const timings = []
    for (const route of canaryRoutes) {
      const startedAt = performance.now()
      const response = await fetch(`${origin}${route}`)
      await response.arrayBuffer()
      const elapsedMs = performance.now() - startedAt
      assert.equal(response.status, 200, route)
      assert.ok(elapsedMs < 500, `${route} exceeded 500ms (${elapsedMs.toFixed(1)}ms)`)
      timings.push(elapsedMs)
    }
    for (let iteration = 0; iteration < 5; iteration += 1) {
      await Promise.all(canaryRoutes.map(async (route) => {
        const response = await fetch(`${origin}${route}`)
        await response.arrayBuffer()
        assert.equal(response.status, 200, route)
      }))
    }

    const home = await dumpDom(`${origin}/`)
    assert.equal(attribute(home, 'data-hydration-errors'), '[]')
    assert.equal(attribute(home, 'data-hydration-ready'), 'true')
    assert.equal(attribute(home, 'data-spa-path'), '/blog')
    assert.equal(attribute(home, 'data-cookie-banner'), 'true')
    assert.equal(attribute(home, 'data-whatsapp'), 'true')

    const booking = await dumpDom(`${origin}/booking`)
    assert.equal(attribute(booking, 'data-hydration-errors'), '[]')
    assert.equal(attribute(booking, 'data-hydration-ready'), 'true')
    assert.equal(attribute(booking, 'data-booking-form'), 'true')

    for (const [url, slug, ids, selected, width] of [
      ['/blog/test-article', 'test-article', 'karcher-puzzi-8-1', 'karcher-puzzi-8-1', undefined],
      ['/__mobile-smoke?kit=1', 'test-karaoke', 'jbl-partybox-320,jbl-partybox-wireless-microphones', 'jbl-partybox-wireless-microphones,test-jbl-partybox-320', '390'],
    ]) {
      const page = await dumpDom(`${origin}${url}`)
      assert.equal(attribute(page, 'data-hydration-errors'), '[]', url)
      assert.equal(attribute(page, 'data-spa-path'), '/booking', url)
      assert.equal(attribute(page, 'data-booking-form'), 'true', url)
      assert.equal(attribute(page, 'data-booking-article-slug'), slug, url)
      assert.equal(attribute(page, 'data-booking-equipment'), ids, url)
      assert.deepEqual(attribute(page, 'data-booking-selected')?.split(',').sort(), selected.split(',').sort(), url)
      if (width) assert.equal(attribute(page, 'data-viewport-width'), width, url)
    }

    const trackedArticleBooking = await dumpDom(`${origin}/blog/${mattressSlug}`)
    assert.equal(attribute(trackedArticleBooking, 'data-hydration-errors'), '[]')
    assert.equal(attribute(trackedArticleBooking, 'data-spa-path'), '/booking/success')
    assert.equal(attribute(trackedArticleBooking, 'data-booking-steps'), '1,2,1,2,3')
    assert.equal(attribute(trackedArticleBooking, 'data-booking-rejected-iso'), 'true')
    assert.equal(bookings.length, 1)
    assert.equal(bookings[0].officeId, 2)
    assert.equal(bookings[0].deliveryMethod, 'pickup')
    assert.equal(bookings[0].equipmentId, 'karcher-puzzi-8-1')
    assert.equal(bookings[0].endDate, '2099-12-05')
    assert.equal(bookings[0].legal.privacyAccepted, true)
    assert.equal(attribute(trackedArticleBooking, 'data-journey-stages'),
      'puzzi-mattress:dates_selected,puzzi-mattress:opened,puzzi-mattress:submitted')

    const deliveryBooking = await dumpDom(`${origin}/__mobile-smoke?delivery=1`)
    assert.equal(attribute(deliveryBooking, 'data-hydration-errors'), '[]')
    assert.equal(attribute(deliveryBooking, 'data-spa-path'), '/booking/success')
    assert.equal(attribute(deliveryBooking, 'data-viewport-width'), '390')
    assert.equal(attribute(deliveryBooking, 'data-fits-viewport'), 'true')
    assert.equal(attribute(deliveryBooking, 'data-booking-steps'), '1,2,2,3,3')
    assert.equal(bookings.length, 2)
    assert.equal(bookings[1].deliveryMethod, 'delivery')
    assert.equal(bookings[1].deliveryAddress, 'Тестовый адрес')
    assert.equal(bookings[1].officeId, undefined)

    const audioBooking = await dumpDom(`${origin}/__mobile-smoke?audio=1`)
    assert.equal(attribute(audioBooking, 'data-hydration-errors'), '[]')
    assert.equal(attribute(audioBooking, 'data-audio-fits-viewport'), 'true')
    assert.equal(attribute(audioBooking, 'data-audio-booking-tracked'), 'true')
    assert.equal(attribute(audioBooking, 'data-audio-booking-campaign'), 'volzhskaya')
    assert.equal(attribute(audioBooking, 'data-spa-path'), '/booking')
    assert.equal(attribute(audioBooking, 'data-viewport-width'), '390')
    assert.deepEqual(attribute(audioBooking, 'data-booking-selected')?.split(',').sort(), [
      'jbl-partybox-wireless-microphones', 'test-jbl-partybox-320',
    ])

    const catalogBooking = await dumpDom(`${origin}/__mobile-smoke?catalog=1`)
    assert.equal(attribute(catalogBooking, 'data-hydration-errors'), '[]')
    assert.equal(attribute(catalogBooking, 'data-catalog-fits-viewport'), 'true')
    assert.equal(attribute(catalogBooking, 'data-spa-path'), '/booking')
    assert.equal(attribute(catalogBooking, 'data-viewport-width'), '390')
    assert.equal(attribute(catalogBooking, 'data-booking-source'), 'catalog_selection')
    assert.equal(attribute(catalogBooking, 'data-booking-equipment'), 'karcher-puzzi-10-1')
    assert.equal(attribute(catalogBooking, 'data-booking-selected'), 'test-puzzi-10-1')

    for (const route of [
      '/arenda-karaoke-komplekta-moskva',
      '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva',
      '/rental-agreement',
    ]) {
      const page = await dumpDom(`${origin}${route}`)
      assert.equal(attribute(page, 'data-hydration-errors'), '[]', route)
      assert.equal(attribute(page, 'data-hydration-ready'), 'true', route)
    }

    const estimate = await dumpDom(`${origin}/__mobile-smoke?wd5=1`)
    assert.equal(attribute(estimate, 'data-hydration-errors'), '[]')
    assert.equal(attribute(estimate, 'data-viewport-width'), '390')
    assert.equal(attribute(estimate, 'data-wd5-fits-viewport'), 'true')
    assert.equal(attribute(estimate, 'data-wd5-weekday'), '1800')
    assert.equal(attribute(estimate, 'data-wd5-weekend'), '2200')
    assert.equal(attribute(estimate, 'data-wd5-week'), '11171')
    assert.equal(attribute(estimate, 'data-spa-path'), '/booking')
    assert.equal(attribute(estimate, 'data-booking-selected'), 'test-karcher-wd5')
    assert.equal(attribute(estimate, 'data-booking-source'), 'wd5_rental_estimate')
    assert.equal(attribute(estimate, 'data-wd5-booking-start'), '04.12.2099')
    assert.equal(attribute(estimate, 'data-wd5-booking-end'), '11.12.2099')

    const fromGuide = await dumpDom(`${origin}/blog/kak-ubrat-stroitelnuyu-pyl-posle-remonta`)
    assert.equal(attribute(fromGuide, 'data-hydration-errors'), '[]')
    assert.equal(attribute(fromGuide, 'data-spa-path'), '/arenda-stroitelnogo-pylesosa-posle-remonta-moskva')
    assert.equal(attribute(fromGuide, 'data-wd5-anchor-visible'), 'true')

    const rssMb = process.memoryUsage().rss / 1024 / 1024
    assert.ok(rssMb < 256, `SSR smoke process exceeded 256MB RSS (${rssMb.toFixed(1)}MB)`)
    process.stdout.write(`SSR hydration and booking passed (Puzzi article desktop, karaoke, JBL and Puzzi catalog and WD5 estimate at 390px, booking_cta_click); max local TTFB ${Math.max(...timings).toFixed(1)}ms; RSS ${rssMb.toFixed(1)}MB\n`)
  } finally {
    await Promise.all([close(gateway), close(ssr), close(api)])
    delete process.env.SSR_API_URL
  }
}

await main()
