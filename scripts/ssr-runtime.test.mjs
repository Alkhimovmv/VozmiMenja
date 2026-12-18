import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const ROOT = new URL('../', import.meta.url)

test('runtime starts when PM2 loads it through a process container', async (t) => {
  const portProbe = createServer()
  portProbe.listen(0, '127.0.0.1')
  await once(portProbe, 'listening')
  const address = portProbe.address()
  assert.ok(address && typeof address === 'object')
  const port = address.port
  portProbe.close()
  await once(portProbe, 'close')

  const runtimeUrl = new URL('client/ssr-server.mjs', ROOT)
  const runtimePath = fileURLToPath(runtimeUrl)
  const child = spawn(
    process.execPath,
    ['--input-type=module', '--eval', `import(${JSON.stringify(runtimeUrl.href)})`],
    {
      cwd: fileURLToPath(new URL('client/', ROOT)),
      env: {
        ...process.env,
        PM2_HOME: '/tmp/vozmimenya-pm2-test',
        pm_id: '1',
        pm_exec_path: runtimePath,
        SSR_HOST: '127.0.0.1',
        SSR_PORT: String(port),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    },
  )
  t.after(() => {
    if (child.exitCode === null) child.kill('SIGTERM')
  })

  let stdout = ''
  let stderr = ''
  child.stdout.on('data', (chunk) => { stdout += chunk })
  child.stderr.on('data', (chunk) => { stderr += chunk })

  let health
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (child.exitCode !== null) break
    try {
      health = await fetch(`http://127.0.0.1:${port}/health`)
      if (health.ok) break
    } catch {
      await delay(100)
    }
  }

  assert.equal(
    health?.status,
    200,
    `PM2-style import did not start SSR (exit=${child.exitCode}, stdout=${stdout}, stderr=${stderr})`,
  )
})

test('SSR build and runtime are wired for loopback production use', async () => {
  const [clientPackageText, rootPackageText, runtime] = await Promise.all([
    readFile(new URL('client/package.json', ROOT), 'utf8'),
    readFile(new URL('package.json', ROOT), 'utf8'),
    readFile(new URL('client/ssr-server.mjs', ROOT), 'utf8'),
  ])
  const clientPackage = JSON.parse(clientPackageText)
  const rootPackage = JSON.parse(rootPackageText)

  assert.match(clientPackage.scripts['build:ssr'], /entry-server\.tsx/)
  assert.match(clientPackage.scripts['build:ssr'], /prepare-ssr-template\.mjs/)
  assert.match(clientPackage.scripts.build, /generate-static-route-entrypoints\.js/)
  assert.match(rootPackage.scripts['test:ssr-runtime'], /build:ssr/)
  assert.match(runtime, /SSR_HOST\s*\|\|\s*'127\.0\.0\.1'/)
  assert.match(runtime, /SSR_PORT\s*\|\|\s*'3004'/)
  assert.match(runtime, /\/health/)
  assert.match(runtime, /X-VozmiMenja-Render/)
})

test('built runtime returns SEO-complete HTML, safe state and failure status', async (t) => {
  const equipment = {
    id: 'karcher-puzzi-8-1',
    slug: 'karcher-puzzi-8-1',
    name: 'Karcher Puzzi 8/1',
    category: 'Пылесосы, уборка и клининг',
    pricePerDay: 1900,
    pricing: {
      day1_10to20: 1500,
      day1: 1800,
      weekendDay: 2200,
      days2: 3000,
      days3: 4200,
      days4: 1300,
      days7: 8000,
      days14: 14000,
      days30: 24000,
    },
    quantity: 2,
    availableQuantity: 2,
    images: ['/uploads/test-equipment.webp'],
    description: 'Моющий пылесос для мебели, ковров и салона автомобиля.',
    specifications: { Мощность: '1200 Вт', Бак: '8 л' },
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
  }
  const categories = [
    { path: '/arenda-pylesosov-moskva', name: equipment.category, heading: 'Аренда моющих пылесосов Karcher Puzzi', models: [
      [equipment.slug, equipment.name], ['karcher-puzzi-10-1', 'Karcher Puzzi 10/1'],
      ['karcher-wd5', 'Karcher WD5'], ['karcher-sc4', 'Karcher SC4'],
      ['okami-q75', 'Okami Q75'], ['sushilka-vacmaster', 'Сушилка Vacmaster'],
    ] },
    { path: '/arenda-audiooborudovaniya-moskva', name: 'Аудиооборудование', heading: 'Аренда колонок JBL PartyBox', models: [
      ['jbl-partybox-320', 'JBL PartyBox 320'], ['jbl-partybox-710', 'JBL PartyBox 710'],
      ['mikrofony-jbl', 'Микрофоны JBL'], ['dji-mic-2', 'DJI Mic 2'],
    ] },
    { path: '/arenda-gopro-moskva', name: 'Камеры', heading: 'Аренда GoPro 13, Insta360 X5 и DJI Osmo Pocket 3', models: [
      ['gopro-13', 'GoPro 13'], ['insta360-x5', 'Insta360 X5'],
      ['dji-osmo-pocket-3-creator-combo', 'DJI Osmo Pocket 3 Creator Combo'],
    ] },
  ]
  const catalog = categories.flatMap(({ name: category, models }) => models.map(([slug, name]) => ({
    ...equipment, slug, name, category, id: slug === equipment.slug ? 'legacy-puzzi-81' : slug,
  })))
  const article = {
    id: 1,
    title: 'Как выбрать технику в аренду',
    slug: 'test-article',
    excerpt: 'Практический гид по выбору оборудования для уборки и мероприятий.',
    content: '## Выбор техники\n\nСначала определите задачу и срок аренды.',
    image_url: null,
    category: 'Общее',
    tags: 'аренда,техника',
    author: 'ВозьмиМеня',
    published: true,
    views: 10,
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z',
  }
  const api = createServer((request, response) => {
    const url = new URL(request.url || '/', 'http://127.0.0.1')
    const json = (payload, status = 200) => {
      response.writeHead(status, { 'Content-Type': 'application/json' })
      response.end(JSON.stringify(payload))
    }

    if (url.pathname === '/api/equipment/stats') return json({ success: true, data: { totalEquipment: 1, totalCategories: 1 } })
    if (url.pathname === '/api/equipment/categories/counts') return json({ success: true, data: { [equipment.category]: 1 } })
    const model = catalog.find((item) => [item.id, item.slug].some((id) => url.pathname === `/api/equipment/${id}`))
    if (model) return json({ success: true, data: model })
    if (url.pathname === '/api/equipment') {
      const category = url.searchParams.get('category')
      const limit = Number(url.searchParams.get('limit') || 12)
      const items = category ? catalog.filter((item) => item.category === category) : catalog
      return json({ data: items.slice(0, limit), total: items.length, page: 1, limit, totalPages: Math.ceil(items.length / limit) })
    }
    if (url.pathname === '/api/offices') return json({ success: true, data: [
      { id: 1, name: 'Волжская', address: 'Москва, Волжский бульвар, 51с15' },
      { id: 2, name: 'Динамо', address: 'Москва, улица Расковой, 1' },
    ] })
    if (url.pathname === `/api/articles/slug/${article.slug}`) return json(article)
    if (url.pathname === '/api/articles/slug/kak-ubrat-stroitelnuyu-pyl-posle-remonta') {
      return json({ ...article, slug: 'kak-ubrat-stroitelnuyu-pyl-posle-remonta' })
    }
    if (url.pathname === '/api/articles' || url.pathname.startsWith('/api/articles/popular') || url.pathname.startsWith('/api/articles/recent')) return json([article])

    response.writeHead(404, { 'Content-Type': 'application/json' })
    response.end(JSON.stringify({ message: 'not found' }))
  })
  api.listen(0, '127.0.0.1')
  await once(api, 'listening')
  t.after(() => {
    if (api.listening) api.close()
  })
  const apiAddress = api.address()
  assert.ok(apiAddress && typeof apiAddress === 'object')
  process.env.SSR_API_URL = `http://127.0.0.1:${apiAddress.port}/api`
  t.after(() => delete process.env.SSR_API_URL)

  const { createSsrServer } = await import(new URL('../client/ssr-server.mjs', import.meta.url))
  const ssr = await createSsrServer()
  ssr.listen(0, '127.0.0.1')
  await once(ssr, 'listening')
  t.after(() => ssr.close())
  const ssrAddress = ssr.address()
  assert.ok(ssrAddress && typeof ssrAddress === 'object')
  const origin = `http://127.0.0.1:${ssrAddress.port}`

  const health = await fetch(`${origin}/health`)
  assert.equal(health.status, 200)
  assert.deepEqual(await health.json(), { status: 'ok', renderer: 'ready' })

  const indexableRoutes = [
    '/',
    '/arenda-pylesosov-moskva',
    '/arenda-karaoke-komplekta-moskva',
    '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva',
    '/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva',
    '/equipment/karcher-puzzi-8-1',
    '/blog',
    '/blog/test-article',
    '/arenda-tehniki-u-metro-volzhskaya-kuzminki',
    '/booking',
    '/rental-agreement',
  ]

  for (const route of indexableRoutes) {
    const page = await fetch(`${origin}${route}`)
    const html = await page.text()
    assert.ok(!html.includes('\0'), `${route} must not contain zero bytes in server-rendered HTML`)
    assert.equal(page.status, 200, route)
    assert.equal(page.headers.get('x-vozmimenja-render'), 'ssr', route)
    assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, `${route} must contain one h1`)
    assert.match(html, /<meta[^>]*name="description"[^>]*content="[^"]+"[^>]*>/, route)
    assert.match(html, /<meta[^>]*name="robots"[^>]*content="index, follow"[^>]*>/, route)
    assert.match(html, /<link[^>]*rel="canonical"[^>]*href="https:\/\/vozmimenya\.ru\/[^"]*"[^>]*>/, route)
    assert.match(html, /<script>window\.__VOZMIMENYA_SSR__=/, route)

    const stateMatch = html.match(/<script>window\.__VOZMIMENYA_SSR__=([\s\S]*?)<\/script>/)
    assert.ok(stateMatch, `${route} must include dehydrated state`)
    const state = JSON.parse(stateMatch[1])
    const serializedState = JSON.stringify(state).toLowerCase()
    for (const secretMarker of ['authorization', 'cookie', 'bearer ', 'ssr_api_url', '127.0.0.1']) {
      assert.doesNotMatch(serializedState, new RegExp(secretMarker.replaceAll('.', '\\.')), `${route} leaked ${secretMarker}`)
    }
  }

  const htmlHead = (html) => html.split('</head>')[0]
  const schemaItems = (html) => [...htmlHead(html).matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>(.*?)<\/script>/gs)]
    .map(([, json]) => JSON.parse(json)).flat()

  for (const route of [
    '/arenda-pylesosov-moskva',
    '/arenda-gopro-moskva',
    '/arenda-audiooborudovaniya-moskva',
  ]) {
    const page = await fetch(`${origin}${route}`)
    const html = await page.text()
    assert.match(html, /"@type":"ItemList"/, `${route} must include an ItemList`)
    assert.match(html, /"@type":"Product"/, `${route} must include Product items`)
    const products = schemaItems(html).find((item) => item.mainEntity?.['@type'] === 'ItemList').mainEntity.itemListElement
    assert.ok(products.length > 0)
    for (const { item } of products) {
      assert.equal(item['@id'], `${item.url}#product`)
      assert.equal(item.offers.url, item.url)
      assert.equal(item.offers.price, 1800, `${item.name} uses day1 instead of the fallback price`)
    }
    assert.match(html, /https:\/\/api\.vozmimenya\.ru\/uploads\/test-equipment\.webp/, `${route} must use the public product image URL`)
    assert.doesNotMatch(html, /vozmimenya\.ruhttps?:\/\//, `${route} must not concatenate URL origins`)
    assert.doesNotMatch(html, /"image":"https?:\/\/(?:localhost|127\.0\.0\.1)/, `${route} must not expose loopback images in schema`)
  }

  for (const route of ['/booking/success', '/missing-page']) {
    const page = await fetch(`${origin}${route}`)
    const html = await page.text()
    assert.equal(page.status, route === '/missing-page' ? 404 : 200, route)
    assert.match(html, /<meta[^>]*name="robots"[^>]*content="noindex, nofollow"[^>]*>/, route)
    assert.equal((html.match(/<h1(?:\s|>)/g) || []).length, 1, route)
  }

  const legacyModel = await fetch(`${origin}/equipment/legacy-puzzi-81?utm_source=yandex`, { redirect: 'manual' })
  assert.equal(legacyModel.status, 301)
  assert.equal(legacyModel.headers.get('location'), '/equipment/karcher-puzzi-8-1?utm_source=yandex')
  const legacyPuzziArticle = await fetch(
    `${origin}/blog/puzzi-8-1-ili-10-1-kakoj-moyushchij-pylesos-vzyat?utm_source=google`,
    { redirect: 'manual' },
  )
  assert.equal(legacyPuzziArticle.status, 301)
  assert.equal(legacyPuzziArticle.headers.get('location'),
    '/blog/puzzi-8-1-ili-puzzi-10-1-kakoj-moyushchij-pylesos-vzyat?utm_source=google')
  const expiredModel = await fetch(`${origin}/equipment/removed-model`, { redirect: 'manual' })
  assert.equal(expiredModel.status, 404)
  assert.equal(expiredModel.headers.get('location'), null)

  const productPage = await fetch(`${origin}/equipment/karcher-puzzi-8-1`)
  const productHtml = await productPage.text()
  assert.match(productHtml, /<script[^>]*type="application\/ld\+json"[^>]*>/)
  assert.doesNotMatch(productHtml, /127\.0\.0\.1/, 'public HTML must not expose the loopback API origin')
  assert.match(productHtml, /https:\/\/api\.vozmimenya\.ru\/uploads\/test-equipment\.webp/)
  assert.doesNotMatch(productHtml, /(?:src|srcset)="\/uploads\//)
  assert.doesNotMatch(productHtml, /vozmimenya\.ruhttps:/)

  const homePage = await fetch(`${origin}/`)
  const homeHtml = await homePage.text()
  assert.match(homeHtml, /https:\/\/api\.vozmimenya\.ru\/uploads\/test-equipment\.webp/)
  assert.doesNotMatch(homeHtml, /(?:src|srcset)="\/uploads\//)
  assert.doesNotMatch(homeHtml, /Коротко о сервисе/)
  assert.doesNotMatch(homeHtml, /Цены на аренду техники/)

  const textContent = (html) => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  const puzziPath = '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva'
  assert.ok(homeHtml.includes(`href="${puzziPath}"`))
  assert.match(textContent(homeHtml), /Аренда моющего пылесоса Karcher Puzzi/)
  const cleaningCatalog = await fetch(`${origin}/arenda-pylesosov-moskva`)
  assert.equal(cleaningCatalog.status, 200)
  const cleaningHtml = await cleaningCatalog.text()
  assert.ok(cleaningHtml.includes(`href="${puzziPath}"`))
  assert.match(textContent(cleaningHtml), /Выбрать моющий пылесос Karcher Puzzi/)

  const construction = await fetch(`${origin}/arenda-stroitelnogo-pylesosa-posle-remonta-moskva`)
  const constructionHtml = await construction.text()
  assert.equal(construction.status, 200)
  const estimate = constructionHtml.match(/<section[^>]*id="wd5-price-estimate"[^>]*>[\s\S]*?<\/section>/)?.[0]
  assert.ok(estimate, 'construction landing renders the WD5 estimator before JavaScript')
  assert.match(estimate, /Калькулятор аренды Karcher WD5/)
  assert.match(estimate, /type="date"/)
  assert.match(estimate, /<option value="30">30 суток<\/option>/)
  assert.match(estimate, /href="\/booking\?equipment=karcher-wd5"/)
  assert.doesNotMatch(estimate, /0 ₽/)

  const dustGuide = await fetch(`${origin}/blog/kak-ubrat-stroitelnuyu-pyl-posle-remonta`)
  assert.equal(dustGuide.status, 200)
  assert.match(await dustGuide.text(), /href="\/arenda-stroitelnogo-pylesosa-posle-remonta-moskva#wd5-price-estimate"/)

  const kitPage = await fetch(`${origin}/arenda-karaoke-komplekta-moskva`)
  const kitHtml = await kitPage.text()
  assert.match(htmlHead(kitHtml), /Аренда колонки JBL с микрофонами в Москве/)
  assert.match(textContent(kitHtml), /3 600 ₽ за комплект на 1 сутки \(пн–чт\)/)
  assert.match(textContent(kitHtml), /4 400 ₽ за комплект на 1 сутки \(пт–вс\)/)
  const karaokeOptions = kitHtml.match(/<section[^>]*id="karaoke-options"[^>]*>[\s\S]*?<\/section>/)?.[0]
  assert.ok(karaokeOptions, 'both JBL choices render in the opening section')
  assert.match(karaokeOptions, /booking_from=karaoke-kit/)
  const linkedKaraoke = await fetch(`${origin}/arenda-karaoke-komplekta-moskva?booking_from=party-speaker-karaoke`)
  assert.match(await linkedKaraoke.text(), /booking_from=party-speaker-karaoke/)
  assert.equal(linkedKaraoke.headers.get('cache-control'), 'private, no-store')

  const audioPage = await fetch(`${origin}/arenda-audiooborudovaniya-moskva`)
  assert.equal(audioPage.status, 200)
  const audioHtml = await audioPage.text()
  assert.match(htmlHead(audioHtml), /name="description" content="Аренда колонок JBL PartyBox 320 и 710 на сутки и выходные\./)
  const audioKits = audioHtml.match(/<section[^>]*id="jbl-s-mikrofonami"[^>]*>[\s\S]*?<\/section>/)?.[0]
  assert.ok(audioKits, 'audio category renders the two JBL kits before JavaScript')
  assert.match(textContent(audioKits), /3 600 ₽ за комплект на 1 сутки \(пн–чт\)/)
  assert.match(textContent(audioKits), /4 400 ₽ за комплект на 1 сутки \(пт–вс\)/)
  const partySpeaker = await fetch(`${origin}/arenda-kolonki-dlya-vecherinki-moskva`)
  assert.equal(partySpeaker.status, 200)
  const partySpeakerHtml = await partySpeaker.text()
  assert.match(partySpeakerHtml, /href="\/arenda-karaoke-komplekta-moskva\?booking_from=party-speaker-karaoke#karaoke-options"/)
  assert.match(partySpeakerHtml, /href="(?:\/arenda-kolonki-dlya-vecherinki-moskva)?#party-speaker-options"/)
  for (const slug of ['jbl-partybox-320', 'jbl-partybox-710']) {
    const kitHref = new RegExp(`href="/booking\\?equipment=${slug}%2Cjbl-partybox-wireless-microphones&amp;utm_source=site&amp;utm_medium=landing&amp;utm_campaign=karaoke-kit"`)
    assert.match(audioKits, kitHref)
    const taggedKitHref = new RegExp(kitHref.source.replace(/"$/, '&amp;booking_from=karaoke-kit"'))
    assert.match(karaokeOptions, taggedKitHref)
    assert.match(partySpeakerHtml, new RegExp(`href="/booking\\?equipment=${slug}&amp;utm_source=site&amp;utm_medium=landing&amp;utm_campaign=party-speaker"`))
  }
  assert.match(audioKits, /href="\/arenda-karaoke-komplekta-moskva"/)

  const monthlyPage = await fetch(`${origin}/arenda-tehniki-na-mesyac-moskva`)
  const monthlyHtml = await monthlyPage.text()
  const monthlyPuzziRow = monthlyHtml.match(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*?href="\/equipment\/karcher-puzzi-8-1"[\s\S]*?<\/tr>/)?.[0]
  assert.ok(monthlyPuzziRow, 'long-term rates must link to the model')
  assert.match(textContent(monthlyPuzziRow), /1 800 ₽ за 1 сутки \(пн–чт\)/)
  assert.match(textContent(monthlyPuzziRow), /800 ₽ за сутки при аренде от 30 суток \(пн–чт\)/)
  assert.match(textContent(monthlyPuzziRow), /2 200 ₽ за сутки \(пт–вс\)/)
  assert.match(textContent(monthlyPuzziRow), /По датам брони/)
  assert.doesNotMatch(textContent(monthlyPuzziRow), /24 000 ₽/)
  assert.match(monthlyPuzziRow, /href="\/booking\?equipment=karcher-puzzi-8-1&amp;utm_source=site&amp;utm_medium=landing&amp;utm_campaign=monthly-rental"/)
  assert.match(textContent(monthlyPuzziRow), /Выбрать даты/)
  assert.match(textContent(productHtml), /С пятницы по воскресенье действует отдельная ставка/)
  assert.doesNotMatch(textContent(productHtml), /7 суток — 8 000 ₽/)
  for (const { path, heading, models } of categories) {
    const categoryPage = await fetch(`${origin}${path}`)
    const html = await categoryPage.text()
    const selection = html.match(/<section[^>]*id="vybor-modeli"[^>]*>[\s\S]*?<\/section>/)?.[0]
    assert.ok(selection?.includes(heading), `${path} should offer a choice of models in its initial HTML`)
    assert.doesNotMatch(selection, /\/arenda-kamery-dlya-puteshestviya-vloga-moskva/)
    for (const [slug, name] of models) {
      assert.ok(selection.includes(`href="/equipment/${slug}"`), name)
      assert.ok(selection.includes(`href="/booking?equipment=${slug}"`), `${name} preselected booking`)
      const product = await fetch(`${origin}/equipment/${slug}`)
      const productPageHtml = await product.text()
      assert.ok(!productPageHtml.includes('\0'), `${name} must not contain zero bytes`)
      assert.match(productPageHtml, /data-equipment-selection-links/, `${name} recommendations`)
      const canonical = `https://vozmimenya.ru/equipment/${slug}`
      const schema = schemaItems(productPageHtml).find((item) => item['@type'] === 'Product')
      assert.equal(schema?.url, canonical, `${name} product URL`)
      assert.equal(schema['@id'], `${canonical}#product`)
      assert.equal(schema.offers.url, canonical)
      assert.equal(schema.offers.price, 1800)
      assert.equal(schema.offers.priceSpecification.price, 1800)
      assert.equal(schema.offers.priceSpecification.referenceQuantity.value, 1)
      const daily = productPageHtml.match(/<p[^>]*data-rental-one-day[^>]*>[\s\S]*?<\/p>/)?.[0]
      const longTerm = productPageHtml.match(/<p[^>]*data-rental-long-term[^>]*>[\s\S]*?<\/p>/)?.[0]
      assert.equal(textContent(daily || ''), 'Аренда на 1 сутки (пн–чт) — 1 800 ₽')
      assert.equal(textContent(longTerm || ''), '800 ₽ за сутки (пн–чт) при аренде от 30 суток')
      assert.ok(productPageHtml.indexOf(daily) < productPageHtml.indexOf(longTerm), `${name} daily rate appears first`)
      assert.doesNotMatch(longTerm, /<a\b/)
      assert.match(textContent(productPageHtml), /1 сутки \(пт–вс\) 2 200 ₽/)
      assert.ok(htmlHead(productPageHtml).includes('за 1 сутки (пн–чт).'), `${name} daily rate in metadata`)
    }
  }

  const steamGuide = await fetch(`${origin}/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva`)
  const steamGuideHtml = await steamGuide.text()
  assert.match(steamGuideHtml, /Какую насадку взять к SC4/)
  assert.match(steamGuideHtml, /href="\/booking\?equipment=karcher-sc4"/)
  assert.match(steamGuideHtml, /alt="Пароочиститель Karcher SC4 из каталога ВозьмиМеня"/)
  assert.match(productHtml, /data-equipment-selection-links[\s\S]*?href="\/equipment\/karcher-puzzi-10-1"/)

  const puzziTitle = htmlHead(productHtml).match(/<title[^>]*>([^<]+)<\/title>/)?.[1] || ''
  assert.match(textContent(puzziTitle), /^Аренда Karcher Puzzi 8\/1 в Москве — 1 800 ₽\/сутки \(пн–чт\)(?: \| ВозьмиМеня)?$/)
  const puzziTen = await fetch(`${origin}/equipment/karcher-puzzi-10-1`)
  assert.match(htmlHead(await puzziTen.text()), /<title[^>]*>Аренда моющего пылесоса Karcher Puzzi 10\/1 в Москве/)
  const insta360 = await fetch(`${origin}/equipment/insta360-x5`)
  assert.match(htmlHead(await insta360.text()), /<title[^>]*>Аренда 360°-камеры Insta360 X5 в Москве/)
  const cameras = await fetch(`${origin}/arenda-gopro-moskva`)
  assert.match(await cameras.text(), /href="\/booking\?equipment=insta360-x5&amp;utm_source=site&amp;utm_medium=landing&amp;utm_campaign=travel-camera"/)

  const washingPage = await fetch(`${origin}/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva`)
  const washingHtml = await washingPage.text()
  for (const slug of ['karcher-puzzi-8-1', 'karcher-puzzi-10-1']) {
    assert.match(washingHtml, new RegExp(`href="/booking\\?equipment=${slug}%2Csushilka-vacmaster&amp;utm_source=site&amp;utm_medium=landing&amp;utm_campaign=puzzi-cleaning"`))
  }
  assert.ok(washingHtml.includes('href="/blog/puzzi-8-1-ili-puzzi-10-1-kakoj-moyushchij-pylesos-vzyat"'),
    'the sofa cleaning page should link to the canonical Puzzi comparison')
  assert.ok(washingHtml.includes('href="/blog/kak-pochistit-divan-i-kover-moyushchim-pylesosom"'))
  const carSection = washingHtml.match(/<section[^>]*id="himchistka-avto"[^>]*>[\s\S]*?<\/section>/)?.[0]
  assert.ok(carSection?.includes('Аренда моющего пылесоса для химчистки салона автомобиля'))
  for (const slug of ['karcher-puzzi-8-1', 'karcher-puzzi-10-1']) {
    assert.ok(carSection.includes(`href="/equipment/${slug}"`), slug)
    assert.ok(carSection.includes(`href="/booking?equipment=${slug}`), slug)
  }
  assert.ok(carSection.includes('href="/blog/himchistka-salona-avtomobilya-svoimi-rukami-karcher-puzzi"'))
  const interview = await fetch(`${origin}/arenda-mikrofona-dlya-intervyu-moskva`)
  assert.ok((await interview.text()).includes('href="/blog/kakuyu-kameru-vzyat-v-puteshestvie-gopro-dji-insta360"'))

  const homeTitle = htmlHead(homeHtml).match(/<title[^>]*>([^<]+)<\/title>/)?.[1]
  assert.match(homeTitle, /^Техника напрокат в Москве/)
  const utmHome = await fetch(`${origin}/?utm_source=yandex`)
  assert.ok(htmlHead(await utmHome.text()).includes(`>${homeTitle}</title>`))

  const oldCameraFilter = await fetch(`${origin}/?category=${encodeURIComponent('Камеры')}&utm_source=yandex`, {
    redirect: 'manual',
  })
  assert.equal(oldCameraFilter.status, 301)
  assert.equal(oldCameraFilter.headers.get('location'), '/arenda-gopro-moskva?utm_source=yandex')
  const cameraSearchFilter = await fetch(`${origin}/?category=${encodeURIComponent('Камеры')}&search=GoPro`, { redirect: 'manual' })
  assert.equal(cameraSearchFilter.status, 200)

  for (const [category, canonical, title, description] of [
    ['Пылесосы, уборка и клининг', '/arenda-pylesosov-moskva', 'Аренда пылесосов и клининговой техники', 'Каталог клининговой техники'],
    ['Аудиооборудование', '/arenda-audiooborudovaniya-moskva', 'Аренда аудиооборудования в Москве', 'Каталог аудиооборудования'],
  ]) {
    const filtered = await fetch(`${origin}/?category=${encodeURIComponent(category)}&utm_source=yandex`)
    const head = htmlHead(await filtered.text())
    assert.equal(filtered.status, 200, category)
    assert.ok(head.includes(`rel="canonical" href="https://vozmimenya.ru${canonical}"`), category)
    assert.match(head, new RegExp(`<title[^>]*>${title}`), category)
    assert.ok(head.includes(`name="description" content="${description}`), category)
  }

  api.close()
  await once(api, 'close')
  const unavailable = await fetch(`${origin}/equipment/karcher-puzzi-8-1`)
  assert.equal(unavailable.status, 503)
  const unavailableHome = await fetch(`${origin}/`)
  assert.equal(unavailableHome.status, 503)
})
