import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { articleCategoryHubs, articleRentalLinks, articleToolLinks, pickRelatedArticles, RELATED_ARTICLES_LIMIT } from '../src/lib/relatedArticles.js'
import { micromark } from 'micromark'
import { articleBookingSource, karaokePage, karaokeSource, partyKaraokeSource, withBookingJourney } from '../src/lib/bookingJourney.js'
import { gfm, gfmHtml } from 'micromark-extension-gfm'

const SITE_ORIGIN = 'https://vozmimenya.ru'
const API_ORIGIN = (process.env.STATIC_SEO_API_URL || process.env.VITE_API_URL || 'https://api.vozmimenya.ru/api').replace(/\/$/, '')
const UPLOADS_ORIGIN = API_ORIGIN.replace(/\/api$/, '')
const execFileAsync = promisify(execFile)
const LEGACY_EQUIPMENT_SLUGS = new Map([
  ['nabor-besprovodnyh-mikrofonov-jbl-partybox', 'jbl-partybox-wireless-microphones'],
])

const staticRoutes = [
  '/',
  '/arenda-pylesosov-moskva',
  '/arenda-stroitelnogo-pylesosa-posle-remonta-moskva',
  '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva',
  '/arenda-mikrofona-dlya-intervyu-moskva',
  '/arenda-kolonki-dlya-vecherinki-moskva',
  '/arenda-karaoke-komplekta-moskva',
  '/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva',
  '/arenda-gopro-moskva',
  '/arenda-audiooborudovaniya-moskva',
  '/blog',
  '/sitemap',
  '/about',
  '/contact',
  '/delivery',
  '/booking',
  '/booking/success',
  '/kak-prohodit-arenda-tehniki',
  '/samovyvoz-24-7-postamat',
  '/arenda-tehniki-na-mesyac-moskva',
  '/arenda-tehniki-u-metro-volzhskaya-kuzminki',
  '/arenda-tehniki-u-metro-dinamo',
  '/arenda-tehniki-dlya-meropriyatiya-moskva',
  '/faq',
  '/privacy',
  '/return-policy',
  '/cookies',
  '/terms',
  '/offer',
  '/rental-agreement',
  '/requisites',
]

const staticSeo = {
  '/': {
    title: 'Аренда оборудования в Москве — камеры, аудио, клининг | ВозьмиМеня',
    description: 'Аренда техники в Москве: колонки JBL, экшн-камеры, моющие и строительные пылесосы, пароочистители. Доставка, самовывоз и бронь онлайн.',
    canonicalPath: '/',
  },
  '/arenda-pylesosov-moskva': {
    title: 'Аренда моющих и строительных пылесосов Karcher в Москве',
    description: 'Karcher Puzzi, WD5 и SC4 в аренду в Москве: химчистка мебели, уборка после ремонта и паровая очистка. Постамат 24/7 и доставка.',
  },
  '/arenda-stroitelnogo-pylesosa-posle-remonta-moskva': {
    title: 'Аренда строительного пылесоса после ремонта в Москве',
    description: 'Возьмите строительный пылесос для уборки пыли, мусора и ремонта в Москве. Поможем выбрать модель, рассчитаем срок и доставку.',
  },
  '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva': {
    title: 'Аренда моющего пылесоса для дивана и ковра в Москве',
    description: 'Моющие пылесосы Karcher Puzzi для чистки диванов, ковров, матрасов и салона авто. Аренда в Москве с понятными тарифами.',
  },
  '/arenda-mikrofona-dlya-intervyu-moskva': {
    title: 'Аренда микрофона для интервью в Москве | DJI Mic 2',
    description: 'Аренда беспроводных микрофонов DJI Mic 2 для интервью, подкастов, влогов и съёмки видео. Подскажем комплект под задачу.',
  },
  '/arenda-kolonki-dlya-vecherinki-moskva': {
    title: 'Аренда колонки для вечеринки в Москве | JBL PartyBox',
    description: 'Колонки JBL PartyBox напрокат для квартиры, дачи, праздника и мероприятия. Поможем выбрать мощность и срок аренды.',
  },
  '/arenda-karaoke-komplekta-moskva': {
    title: 'Аренда караоке-комплекта в Москве — JBL и 2 микрофона',
    description: 'Аренда караоке-комплекта в Москве: JBL PartyBox 320 или 710 и два беспроводных микрофона. Выберите комплект и оформите одной заявкой.',
  },
  '/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva': {
    title: 'Аренда пароочистителя для кухни, плитки и ванной',
    description: 'Пароочиститель Karcher напрокат для кухни, плитки, швов, ванной и финальной уборки без покупки техники.',
  },
  '/arenda-gopro-moskva': {
    title: 'Аренда экшн-камер GoPro, Insta360 и DJI в Москве | ВозьмиМеня',
    description: 'GoPro 13, Insta360 X5 и DJI Osmo Pocket 3 в аренду в Москве. Комплект для съёмки, постамат 24/7, доставка и бронь онлайн.',
  },
  '/arenda-audiooborudovaniya-moskva': {
    title: 'Аренда колонок JBL и аудиооборудования в Москве | ВозьмиМеня',
    description: 'JBL PartyBox 320 и 710, микрофоны JBL и DJI Mic 2 в аренду в Москве. Постамат 24/7, доставка, подбор комплекта и бронь онлайн.',
  },
  '/blog': {
    title: 'Блог об аренде техники и оборудования | ВозьмиМеня',
    description: 'Гайды по выбору техники в аренду: пылесосы, пароочистители, камеры, колонки и микрофоны для бытовых и рабочих задач.',
  },
  '/sitemap': {
    title: 'Карта сайта ВозьмиМеня',
    description: 'Карта сайта VozmiMenja: категории оборудования, блог, условия аренды, доставка, контакты и юридические документы.',
  },
  '/about': {
    title: 'О компании ВозьмиМеня — аренда техники в Москве',
    description: 'ВозьмиМеня — сервис аренды техники в Москве: камеры, колонки JBL, пылесосы, Puzzi и пароочистители для разовых задач.',
  },
  '/contact': {
    title: 'Контакты ВозьмиМеня — аренда оборудования в Москве',
    description: 'Связаться с ВозьмиМеня: телефон, Telegram, адреса офисов и точки самовывоза для аренды оборудования в Москве.',
  },
  '/delivery': {
    title: 'Доставка оборудования в аренду по Москве | ВозьмиМеня',
    description: 'Условия доставки и самовывоза арендованной техники по Москве: колонки, камеры, пылесосы и пароочистители.',
  },
  '/booking': {
    title: 'Оформить бронь оборудования онлайн | ВозьмиМеня',
    description: 'Самостоятельно оформите бронь техники в аренду: выберите оборудование, даты, способ получения и подтвердите условия.',
  },
  '/booking/success': {
    title: 'Заявка на бронь принята | ВозьмиМеня',
    description: 'Мы получили вашу заявку на бронь оборудования. Менеджер проверит наличие, комплект и способ получения, затем свяжется для подтверждения.',
    robots: 'noindex, nofollow',
  },
  '/kak-prohodit-arenda-tehniki': {
    title: 'Как проходит аренда техники | ВозьмиМеня',
    description: 'Пошагово: как выбрать оборудование, оформить бронь, получить технику, пользоваться ей и вернуть после аренды.',
  },
  '/samovyvoz-24-7-postamat': {
    title: 'Самовывоз 24/7 через постамат | ВозьмиМеня',
    description: 'Аренда техники круглосуточно: заберите и верните оборудование через постамат 24/7 у м. Волжская и м. Динамо по коду, без ожидания менеджера.',
  },
  '/arenda-tehniki-u-metro-volzhskaya-kuzminki': {
    title: 'Аренда техники у м. Волжская и в Кузьминках — постамат 24/7 | ВозьмиМеня',
    description: 'Аренда колонок JBL, GoPro, Insta360, пылесосов Karcher и пароочистителей у м. Волжская: Волжский бульвар, 51с15. Постамат 24/7, доставка по Москве.',
  },
  '/arenda-tehniki-u-metro-dinamo': {
    title: 'Аренда техники у м. Динамо — постамат 24/7 на ул. Расковой | ВозьмиМеня',
    description: 'Аренда колонок JBL, GoPro, Insta360, пылесосов Karcher и пароочистителей у м. Динамо: ул. Расковой, 1. Постамат 24/7, доставка по Москве.',
  },
  '/arenda-tehniki-dlya-meropriyatiya-moskva': {
    title: 'Аренда техники для мероприятия в Москве',
    description: 'Подбор техники для мероприятий: колонки JBL, микрофоны, камеры и комплекты для праздника, выступления или съёмки.',
  },
  '/faq': {
    title: 'Вопросы об аренде оборудования | ВозьмиМеня',
    description: 'Ответы на частые вопросы об аренде техники: сроки, оплата, доставка, возврат, самовывоз и подбор оборудования.',
  },
  '/privacy': {
    title: 'Политика конфиденциальности | ВозьмиМеня',
    description: 'Политика обработки персональных данных сервиса аренды оборудования ВозьмиМеня.',
  },
  '/return-policy': {
    title: 'Условия возврата оборудования | ВозьмиМеня',
    description: 'Правила возврата техники после аренды, ответственность сторон и порядок завершения аренды.',
  },
  '/cookies': {
    title: 'Политика cookie | ВозьмиМеня',
    description: 'Как сайт ВозьмиМеня использует cookie и аналитические технологии для работы сервиса.',
  },
  '/terms': {
    title: 'Пользовательское соглашение | ВозьмиМеня',
    description: 'Пользовательское соглашение сайта ВозьмиМеня и условия использования онлайн-сервиса аренды техники.',
  },
  '/offer': {
    title: 'Оферта на аренду оборудования | ВозьмиМеня',
    description: 'Публичная оферта ВозьмиМеня: условия оформления заявки, аренды оборудования, оплаты и возврата техники.',
  },
  '/rental-agreement': {
    title: 'Договор аренды оборудования | ВозьмиМеня',
    description: 'Текст договора аренды оборудования ВозьмиМеня, права и обязанности арендатора и арендодателя.',
  },
  '/requisites': {
    title: 'Реквизиты ВозьмиМеня',
    description: 'Реквизиты сервиса ВозьмиМеня для документов, оплаты и юридической информации.',
  },
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
const clientDir = path.resolve(scriptDir, '..')
const distDir = path.resolve(clientDir, 'dist')
const distIndexPath = path.join(distDir, 'index.html')
const distSitemapPath = path.join(distDir, 'sitemap.xml')
const business = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/business.json'), 'utf8'))
const faqContent = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/faq.json'), 'utf8'))
// Реквизиты и текст оферты — общий источник с RequisitesPage.tsx и OfferPage.tsx.
const legal = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/legal.json'), 'utf8'))
// Бренды техники для Product.brand; тот же список читает EquipmentDetailsPage.tsx.
const equipmentBrands = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/equipmentBrands.json'), 'utf8'))
// Постоянные редиректы (старый путь -> новый). GitHub Pages не умеет серверный 301,
// поэтому для старых путей пишем страницу с мгновенным meta refresh и canonical на новый адрес.
const redirects = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/redirects.json'), 'utf8'))
// Единый источник title/description/h1 статических маршрутов (src/content/seoMeta.json): его же читает
// src/components/SEO.tsx, а h1 совпадает с заголовком страницы React, чтобы пререндер и рендер не расходились.
const seoMeta = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/seoMeta.json'), 'utf8'))
const catalogSelection = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/catalogSelection.json'), 'utf8'))
const steamCleanerRental = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/steamCleanerRental.json'), 'utf8'))
const carCleaning = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/washingVacuumCar.json'), 'utf8'))
const selectionBySlug = new Map(
  Object.values(catalogSelection).flatMap((groups) => groups.flatMap((group) => group.models.map((model) => [model.slug, model]))),
)
for (const [route, meta] of Object.entries(seoMeta)) {
  staticSeo[route] = { ...staticSeo[route], ...meta }
}
const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`
const WEBSITE_ID = `${SITE_ORIGIN}/#website`

const translit = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'j',
  к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f',
  х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
}

function equipmentSlug(name) {
  return String(name ?? '')
    .trim()
    .toLowerCase()
    .split('')
    .map((char) => translit[char] ?? char)
    .join('')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
}

function equipmentRoute(item) {
  return `/equipment/${equipmentSlug(item?.name || item?.id || 'equipment')}`
}

function normalizeRoute(rawPathname) {
  if (!rawPathname || rawPathname === '/') return null

  const withoutTrailingSlash = rawPathname.replace(/\/+$/, '')
  const decoded = decodeURIComponent(withoutTrailingSlash)
  const normalized = path.posix.normalize(decoded)

  if (!normalized.startsWith('/') || normalized.includes('\0') || normalized.includes('..')) {
    return null
  }

  return normalized
}

function assertInsideDist(outputPath, route) {
  const relativeOutput = path.relative(distDir, outputPath)

  if (relativeOutput.startsWith('..') || path.isAbsolute(relativeOutput)) {
    throw new Error(`Refusing to write outside dist for route: ${route}`)
  }
}

function routeIndexOutputPath(route) {
  const relativeRoute = route.replace(/^\/+/, '')
  const outputPath = path.resolve(distDir, relativeRoute, 'index.html')
  assertInsideDist(outputPath, route)

  return outputPath
}

function routeHtmlOutputPath(route) {
  const relativeRoute = route.replace(/^\/+/, '')
  const outputPath = path.resolve(distDir, `${relativeRoute}.html`)
  assertInsideDist(outputPath, route)

  return outputPath
}

function getRemoteRoutes(remoteData) {
  return [
    ...[...remoteData.equipmentBySlug.keys()].map((slug) => `/equipment/${slug}`),
    ...[...remoteData.articleBySlug.keys()].map((slug) => `/blog/${slug}`),
  ]
}

function getLegacyEquipmentRoutes(remoteData) {
  const idRoutes = [...remoteData.equipmentById.keys()]
    .filter((id) => !remoteData.equipmentBySlug.has(id))
    .map((id) => `/equipment/${id}`)

  const slugRoutes = [...LEGACY_EQUIPMENT_SLUGS.entries()]
    .filter(([, id]) => remoteData.equipmentById.has(id))
    .map(([slug]) => `/equipment/${slug}`)

  return [...new Set([...idRoutes, ...slugRoutes])]
}

function findEquipmentByIdentifier(remoteData, identifier) {
  return remoteData.equipmentBySlug.get(identifier)
    || remoteData.equipmentById.get(identifier)
    || remoteData.equipmentById.get(LEGACY_EQUIPMENT_SLUGS.get(identifier))
}

async function getRoutesFromSitemap(remoteData) {
  try {
    const sitemap = await fs.readFile(distSitemapPath, 'utf8')
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1])

    const routes = locs
      .map((loc) => {
        try {
          const url = new URL(loc)
          if (url.origin !== SITE_ORIGIN) return null
          return normalizeRoute(url.pathname)
        } catch {
          return normalizeRoute(loc)
        }
      })
      .filter(Boolean)

    const hasRemoteEquipment = remoteData.equipmentById.size > 0
    const hasRemoteArticles = remoteData.articleBySlug.size > 0
    const stableSitemapRoutes = routes.filter((route) => {
      if (route.startsWith('/equipment/')) return !hasRemoteEquipment
      if (route.startsWith('/blog/') && route !== '/blog') return !hasRemoteArticles
      return true
    })

    return [...new Set([...staticRoutes, ...stableSitemapRoutes, ...getRemoteRoutes(remoteData)])]
      .filter((route) => !redirects[route])
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error
    }

    return [...new Set([...staticRoutes, ...getRemoteRoutes(remoteData)])]
  }
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function stripHtml(value) {
  return String(value ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
}

function truncate(value, maxLength) {
  const clean = stripHtml(value)
  if (clean.length <= maxLength) return clean
  return `${clean.slice(0, maxLength - 1).replace(/\s+\S*$/, '')}…`
}

function absoluteUrl(raw) {
  if (!raw) return `${SITE_ORIGIN}/og-image.jpg`
  const value = String(raw)
  const withoutLocalhost = value.replace(/^https?:\/\/localhost:\d+/i, '')
  if (/^https?:\/\//i.test(withoutLocalhost)) return withoutLocalhost
  // Загрузки отдаёт API-сервер, а не GitHub Pages (как getImageUrl в src/lib/utils.ts).
  if (withoutLocalhost.startsWith('/uploads/')) return `${UPLOADS_ORIGIN}${withoutLocalhost}`
  return `${SITE_ORIGIN}${withoutLocalhost.startsWith('/') ? '' : '/'}${withoutLocalhost}`
}

function routeCanonical(meta, route) {
  const canonicalPath = meta.canonicalPath ?? route
  return new URL(canonicalPath, `${SITE_ORIGIN}/`).toString()
}

async function fetchJson(url) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 18000)

  try {
    const response = await fetch(url, { signal: controller.signal })
    if (!response.ok) throw new Error(`${url} returned ${response.status}`)
    return await response.json()
  } catch (error) {
    try {
      const { stdout } = await execFileAsync('curl', ['-fsSL', '--max-time', '25', url], {
        maxBuffer: 20 * 1024 * 1024,
      })
      return JSON.parse(stdout)
    } catch {
      throw error
    }
  } finally {
    clearTimeout(timeout)
  }
}

async function loadRemoteSeoData() {
  const equipmentById = new Map()
  const equipmentBySlug = new Map()
  const articleBySlug = new Map()

  try {
    const equipmentResponse = await fetchJson(`${API_ORIGIN}/equipment?limit=200`)
    const equipmentItems = Array.isArray(equipmentResponse) ? equipmentResponse : equipmentResponse.data
    for (const item of equipmentItems || []) {
      if (item?.id) {
        const slug = equipmentSlug(item.name || item.id)
        item.slug = slug
        equipmentById.set(String(item.id), item)
        equipmentBySlug.set(slug, item)
      }
    }
  } catch (error) {
    console.warn(`Static SEO: equipment API unavailable, using fallbacks (${error.message})`)
  }

  try {
    let articleItems = []
    try {
      articleItems = await fetchJson(`${API_ORIGIN}/articles/recent?limit=100`)
    } catch {
      articleItems = await fetchJson(`${API_ORIGIN}/articles`)
    }
    for (const article of articleItems || []) {
      if (article?.slug && !redirects[`/blog/${article.slug}`]) articleBySlug.set(String(article.slug), article)
    }
  } catch (error) {
    console.warn(`Static SEO: articles API unavailable, using fallbacks (${error.message})`)
  }

  return { equipmentById, equipmentBySlug, articleBySlug }
}

// Основная публичная цена — за 1 сутки (как в client/src/utils/pricing.ts getOneDayPrice).
// Минимальный тариф длинной аренды нельзя выдавать за цену суток в title, сниппете и разметке.
function getOneDayPrice(item) {
  const pricing = normalizePricing(item?.pricing)
  return Number(pricing.day1) || Number(item?.pricePerDay || item?.price_per_day || 0)
}

function hasWeekendPrice(item) {
  return Number(normalizePricing(item?.pricing).weekendDay) > 0
}

function getOneDayDuration(item) {
  return hasWeekendPrice(item) ? '1 сутки (пн–чт)' : '1 сутки'
}

function oneDayPriceSpecification(price) {
  return {
    '@type': 'UnitPriceSpecification',
    price,
    priceCurrency: 'RUB',
    unitCode: 'DAY',
    unitText: 'сутки',
    referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'DAY' },
  }
}

// Цена за сутки для длинной аренды (как getLongTermDailyPrice в client/src/utils/pricing.ts).
// Пустой тариф наследует ближайший предыдущий заполненный тариф.
function getLongTermDailyPrice(item) {
  const oneDay = getOneDayPrice(item)
  const pricing = normalizePricing(item?.pricing)
  const longTerm = durationTierDefinitions
    .map((tier) => ({ ...tier, value: Number(pricing[tier.key]) || 0 }))
    .filter((tier) => tier.value > 0)
    .at(-1)
  if (!longTerm) return null
  const dailyPrice = Math.round(isPackagePrice(pricing, longTerm.value, longTerm.days)
    ? longTerm.value / longTerm.days
    : longTerm.value)
  return dailyPrice > 0 && dailyPrice < oneDay ? { dailyPrice, days: longTerm.days } : null
}

function formatPrice(price) {
  return new Intl.NumberFormat('ru-RU').format(Math.round(price))
}

function normalizePricing(raw) {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw)
    } catch {
      return {}
    }
  }
  return typeof raw === 'object' ? raw : {}
}

const pricingTierDefinitions = [
  { key: 'weekendDay10to20', days: 1, label: '1 день (пт–вс, 10:00–20:00)', suffix: '' },
  { key: 'weekendDay', days: 1, label: '1 сутки (пт–вс)', suffix: '/сутки' },
  { key: 'day1_10to20', days: 1, label: '1 день 10:00-20:00', suffix: '' },
  { key: 'day1', days: 1, label: '1 сутки', suffix: '' },
  { key: 'days2', days: 2, label: '2 суток', suffix: '/сутки' },
  { key: 'days3', days: 3, label: '3 суток', suffix: '/сутки' },
  { key: 'days4', days: 4, label: '4+ суток', suffix: '/сутки' },
  { key: 'days7', days: 7, label: '7 суток', suffix: '/сутки' },
  { key: 'days14', days: 14, label: '14 суток', suffix: '/сутки' },
  { key: 'days30', days: 30, label: '30 суток', suffix: '/сутки' },
]

const durationTierDefinitions = pricingTierDefinitions.filter((tier) => (
  !['weekendDay10to20', 'weekendDay', 'day1_10to20'].includes(tier.key)
))

function isPackagePrice(pricing, value, periodDays) {
  return periodDays > 1 && Number(pricing.day1) > 0 && value > Number(pricing.day1)
}

function pricingRows(item) {
  const pricing = normalizePricing(item?.pricing)
  const rows = pricingTierDefinitions
    .map((tier) => {
      const value = Number(pricing[tier.key]) || 0
      const isPackage = isPackagePrice(pricing, value, tier.days)
      return {
        ...tier,
        value,
        isPackage,
        effectiveDailyPrice: isPackage ? value / tier.days : value,
        suffix: isPackage ? ' за весь срок' : tier.suffix,
      }
    })
    .filter((tier) => tier.value > 0)

  return rows.filter((tier, index) => {
    if (tier.key === 'weekendDay10to20' || tier.key === 'weekendDay' || tier.key === 'day1_10to20') return true

    const previousComparable = rows
      .slice(0, index)
      .filter((item) => !['weekendDay10to20', 'weekendDay', 'day1_10to20'].includes(item.key))
      .at(-1)

    return !previousComparable || previousComparable.effectiveDailyPrice !== tier.effectiveDailyPrice
  })
}

function normalizeJsonLd(jsonLd) {
  if (!jsonLd) return []
  return Array.isArray(jsonLd) ? jsonLd.filter(Boolean) : [jsonLd]
}

function cleanTitle(value) {
  return String(value || 'Страница ВозьмиМеня')
    .replace(/\s+\|\s+(?:Блог\s+)?ВозьмиМеня.*$/i, '')
    .replace(/\s+—\s+ВозьмиМеня.*$/i, '')
    .trim()
}

function routeLabel(route, meta) {
  const labels = {
    '/': 'Главная',
    '/blog': 'Блог',
    '/booking': 'Бронь онлайн',
    '/contact': 'Контакты',
    '/delivery': 'Доставка',
    '/arenda-pylesosov-moskva': 'Аренда пылесосов',
    '/arenda-gopro-moskva': 'Аренда GoPro и камер',
    '/arenda-audiooborudovaniya-moskva': 'Аренда аудиооборудования',
  }

  return labels[route] || cleanTitle(meta?.title)
}

function buildBreadcrumbJsonLd(route, meta) {
  if (route === '/') return null

  const items = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'ВозьмиМеня',
      item: `${SITE_ORIGIN}/`,
    },
  ]

  if (route.startsWith('/blog/')) {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: 'Блог',
      item: `${SITE_ORIGIN}/blog`,
    })
  }

  // Карточка товара: Главная → категория → модель, как видимые крошки в EquipmentDetailsPage.tsx.
  for (const parent of meta.breadcrumbParents || []) {
    items.push({
      '@type': 'ListItem',
      position: items.length + 1,
      name: parent.name,
      item: `${SITE_ORIGIN}${parent.href}`,
    })
  }

  items.push({
    '@type': 'ListItem',
    position: items.length + 1,
    name: meta.breadcrumbName || routeLabel(route, meta),
    item: routeCanonical(meta, route),
  })

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  }
}

// Обновляет рейтинг офиса из публичного виджета отзывов Яндекс Карт; при ошибке остаются значения из business.json.
async function refreshYandexRatings() {
  for (const office of business.offices) {
    const yandex = office.yandexMaps
    if (!yandex?.orgId) continue
    try {
      const { stdout } = await execFileAsync('curl', ['-fsSL', '--max-time', '15', '-A', 'Mozilla/5.0', `https://yandex.ru/maps-reviews-widget/${yandex.orgId}?comments`], {
        maxBuffer: 5 * 1024 * 1024,
      })
      const rating = stdout.match(/mini-badge__stars-count">\s*([\d,.]+)/)
      const counts = stdout.match(/(\d+)\s+отзыв[а-я]*\s*•\s*(\d+)\s+оцен/)
      if (!rating || !counts) throw new Error('rating markup not found')
      yandex.ratingValue = Number(rating[1].replace(',', '.'))
      yandex.reviewCount = Number(counts[1])
      yandex.ratingCount = Number(counts[2])
    } catch (error) {
      console.warn(`Static SEO: Yandex rating for ${office.id} not refreshed, using business.json (${error.message})`)
    }
  }
}

function officeRatingJsonLd(office) {
  const yandex = office.yandexMaps
  if (!yandex?.ratingValue || !yandex?.ratingCount) return undefined
  return {
    '@type': 'AggregateRating',
    ratingValue: yandex.ratingValue,
    bestRating: 5,
    worstRating: 1,
    ratingCount: yandex.ratingCount,
    reviewCount: yandex.reviewCount,
  }
}

// Рейтинг выводим только на странице самой точки: там он виден пользователю.
function officeJsonLd(office, route) {
  return {
    '@type': 'LocalBusiness',
    '@id': `${SITE_ORIGIN}/#${office.id}`,
    name: `${business.name} — м. ${office.metro}`,
    description: `${office.label}: выдача и возврат арендованной техники, постамат 24/7.`,
    url: `${SITE_ORIGIN}${office.slug || '/contact'}`,
    image: business.image,
    telephone: business.telephone,
    priceRange: business.priceRange,
    parentOrganization: { '@id': ORGANIZATION_ID },
    areaServed: { '@type': 'City', name: 'Москва' },
    address: {
      '@type': 'PostalAddress',
      streetAddress: office.streetAddress,
      addressLocality: 'Москва',
      addressRegion: 'Москва',
      postalCode: office.postalCode,
      addressCountry: 'RU',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: office.latitude,
      longitude: office.longitude,
    },
    hasMap: office.yandexMaps?.url || `https://yandex.ru/maps/?pt=${office.longitude},${office.latitude}&z=17&l=map`,
    sameAs: office.yandexMaps?.url ? [office.yandexMaps.url] : undefined,
    aggregateRating: route === office.slug ? officeRatingJsonLd(office) : undefined,
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
      opens: '00:00',
      closes: '23:59',
    },
  }
}

function buildBusinessJsonLd(route) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': ORGANIZATION_ID,
        name: business.name,
        // Варианты написания, под которыми бренд ищут и упоминают (домен, Telegram, Яндекс Карты).
        alternateName: [...new Set([business.alternateName, 'Возьми меня', 'VozmiMenya', 'vozmimenya.ru'].flat().filter(Boolean))],
        legalName: legal.legalName,
        taxID: legal.inn,
        identifier: { '@type': 'PropertyValue', propertyID: 'ОГРНИП', value: legal.ogrnip },
        url: SITE_ORIGIN,
        logo: business.logo,
        image: business.image,
        description: business.description,
        telephone: business.telephone,
        email: business.email,
        sameAs: business.sameAs,
        areaServed: { '@type': 'City', name: 'Москва' },
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: business.telephone,
          contactType: 'customer service',
          areaServed: 'RU',
          availableLanguage: 'Russian',
        },
        department: business.offices.map((office) => ({ '@id': `${SITE_ORIGIN}/#${office.id}` })),
      },
      ...business.offices.map((office) => officeJsonLd(office, route)),
      {
        '@type': 'WebSite',
        '@id': WEBSITE_ID,
        name: business.name,
        url: SITE_ORIGIN,
        inLanguage: 'ru-RU',
        publisher: { '@id': ORGANIZATION_ID },
      },
    ],
  }
}

function productBrand(item) {
  return equipmentBrands.find((name) => String(item?.name || '').toLowerCase().includes(name.toLowerCase()))
}

function buildItemListJsonLd(route, remoteData) {
  const predicates = {
    '/arenda-pylesosov-moskva': (item) => String(item.category || '').includes('Пылесос') || String(item.category || '').includes('клининг'),
    '/arenda-gopro-moskva': (item) => String(item.category || '').includes('Камер'),
    '/arenda-audiooborudovaniya-moskva': (item) => String(item.category || '').includes('Аудио'),
    '/arenda-karaoke-komplekta-moskva': (item) => String(item.name || '').toLowerCase().includes('jbl'),
    '/': () => true,
  }
  const predicate = predicates[route]
  if (!predicate) return null

  const products = [...remoteData.equipmentBySlug.values()].filter(predicate).slice(0, 12)
  if (!products.length) return null

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: cleanTitle(staticSeo[route]?.title || 'Оборудование в аренду'),
    numberOfItems: products.length,
    itemListElement: products.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      // Те же brand/sku/availability, что в полной карточке (buildProductSeo), и описание без обрезки.
      item: {
        '@type': 'Product',
        '@id': `${SITE_ORIGIN}${equipmentRoute(item)}#product`,
        name: item.name,
        description: item.description || `${item.name} в аренду в Москве.`,
        image: Array.isArray(item.images) && item.images[0] ? absoluteUrl(item.images[0]) : undefined,
        category: item.category,
        brand: productBrand(item) ? { '@type': 'Brand', name: productBrand(item) } : undefined,
        sku: item.slug || String(item.id),
        url: `${SITE_ORIGIN}${equipmentRoute(item)}`,
        offers: getOneDayPrice(item) > 0 ? {
          '@type': 'Offer',
          url: `${SITE_ORIGIN}${equipmentRoute(item)}`,
          price: getOneDayPrice(item),
          priceCurrency: 'RUB',
          availability: 'https://schema.org/InStock',
          seller: { '@id': ORGANIZATION_ID },
          priceSpecification: oneDayPriceSpecification(getOneDayPrice(item)),
        } : undefined,
      },
    })),
  }
}

function buildWebPageJsonLd(route, meta) {
  if (route.startsWith('/equipment/') || route.startsWith('/blog/')) return null

  return {
    '@context': 'https://schema.org',
    '@type': route === '/blog' ? 'Blog' : route.startsWith('/arenda-') ? 'CollectionPage' : 'WebPage',
    name: cleanTitle(meta.title),
    description: meta.description,
    url: routeCanonical(meta, route),
    inLanguage: 'ru-RU',
    isPartOf: { '@id': WEBSITE_ID },
    // Страница точки выдачи — о самом офисе (LocalBusiness), остальные — об организации.
    about: { '@id': officeIdForRoute(route) || ORGANIZATION_ID },
  }
}

function officeIdForRoute(route) {
  const office = business.offices.find((item) => item.slug === route)
  return office ? `${SITE_ORIGIN}/#${office.id}` : null
}

function enrichSeoMeta(route, meta, remoteData) {
  const jsonLd = [
    ...normalizeJsonLd(meta.jsonLd),
    buildWebPageJsonLd(route, meta),
    buildBreadcrumbJsonLd(route, meta),
    buildBusinessJsonLd(route),
    buildItemListJsonLd(route, remoteData),
  ].filter(Boolean)

  return {
    ...meta,
    jsonLd: jsonLd.length ? jsonLd : undefined,
  }
}

function productFaq(item) {
  const name = item?.name || 'это оборудование'
  const category = String(item?.category || '')

  if (category.includes('Пылесос') || category.includes('клининг')) {
    return [
      {
        question: `Для каких задач подходит ${name}?`,
        answer: `${name} подходит для уборки, чистки или сушки в зависимости от модели. Если задача нестандартная, менеджер подскажет комплект перед подтверждением брони.`,
      },
      {
        question: 'Можно ли забрать оборудование самовывозом?',
        answer: 'Да, для части техники доступен самовывоз или постамат 24/7. Точный офис и способ получения подтверждает менеджер после заявки.',
      },
      {
        question: 'Что входит в комплект аренды?',
        answer: 'Комплект проверяется перед выдачей. В заявке и при подтверждении менеджер уточняет насадки, расходники и аксессуары под вашу задачу.',
      },
    ]
  }

  if (category.includes('Камер')) {
    return [
      {
        question: `Подойдет ли ${name} для поездки или съемки контента?`,
        answer: 'Да, камеры и аксессуары подбираются под формат съемки: путешествие, блог, мероприятие, спорт или короткий проект.',
      },
      {
        question: 'Можно ли взять камеру на один день?',
        answer: 'Да, можно оставить заявку на короткую аренду. Менеджер проверит доступность на выбранные даты и время.',
      },
      {
        question: 'Поможете подобрать аксессуары?',
        answer: 'Да, подскажем карту памяти, крепления, аккумуляторы и другие аксессуары под сценарий съемки.',
      },
    ]
  }

  if (category.includes('Аудио')) {
    return [
      {
        question: `Хватит ли ${name} для мероприятия?`,
        answer: 'Зависит от помещения, количества гостей и задачи: фон, речь или танцы. В заявке можно описать сценарий, и менеджер подскажет комплект.',
      },
      {
        question: 'Можно ли подключить телефон?',
        answer: 'Для большинства колонок и аудиокомплектов подключение возможно. Конкретный способ зависит от модели и подтверждается перед выдачей.',
      },
      {
        question: 'Можно ли арендовать на выходные?',
        answer: 'Да, можно выбрать даты аренды на пятницу, субботу или воскресенье. Если для позиции есть отдельный weekend-тариф, он участвует в расчете.',
      },
    ]
  }

  return [
    {
      question: `Можно ли арендовать ${name} на один день?`,
      answer: 'Да, можно оставить заявку на короткую аренду. Менеджер проверит наличие и подтвердит условия получения.',
    },
    {
      question: 'Как быстро подтверждается бронь?',
      answer: 'После отправки заявки менеджер проверяет наличие, комплект и офис или доставку, затем связывается для подтверждения.',
    },
  ]
}

function buildFaqJsonLd(items) {
  if (!items?.length) return null

  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  }
}

function buildProductSeo(route, item) {
  if (!item) {
    return {
      title: 'Аренда оборудования в Москве | ВозьмиМеня',
      description: 'Карточка оборудования ВозьмиМеня: описание, тарифы, условия аренды, доставка и онлайн-бронирование техники в Москве.',
      type: 'product',
    }
  }

  const price = getOneDayPrice(item)
  const canonicalUrl = `${SITE_ORIGIN}${equipmentRoute(item)}`
  // Совпадает с seoTitle/seoDescription в EquipmentDetailsPage.tsx.
  const selectedModel = selectionBySlug.get(item.slug)
  const isPuzziEight = item.slug === 'karcher-puzzi-8-1'
  const rentalName = isPuzziEight ? 'Karcher Puzzi 8/1' : selectedModel?.rentalName || item.name
  const rentalTitle = `Аренда ${rentalName} в Москве`
  const priceDays = isPuzziEight && hasWeekendPrice(item) ? ' (пн–чт)' : ''
  const title = price > 0
    ? `${rentalTitle} — ${formatPrice(price)} ₽/сутки${priceDays} | ВозьмиМеня`
    : `${rentalTitle} | ВозьмиМеня`
  const dailyDescription = `${selectedModel?.label || item.name} в аренду в Москве: ${formatPrice(price)} ₽ за ${getOneDayDuration(item)}`
  const description = price > 0
    ? selectedModel
      ? `${dailyDescription}. ${selectedModel.fit.split('. ')[0].replace(/\.$/, '')}. Самовывоз 24/7, доставка.`
      : truncate(`${dailyDescription}. Самовывоз у м. Волжская и м. Динамо, доставка по Москве, бронь онлайн.`, 200)
    : truncate(`Аренда ${item.name} в Москве. ${item.description || 'Проверенное оборудование, консультация, доставка и самовывоз.'}`, 165)
  const image = Array.isArray(item.images) && item.images.length > 0 ? absoluteUrl(item.images[0]) : undefined
  const productImages = Array.isArray(item.images) && item.images.length > 0
    ? item.images.map(absoluteUrl)
    : image ? [image] : undefined
  const faq = productFaq(item)
  const brand = productBrand(item)
  const categoryHub = articleCategoryHubs.find((hub) => hub.match.test(item.category || ''))

  return {
    title,
    description,
    image,
    type: 'product',
    breadcrumbName: item.name,
    breadcrumbParents: categoryHub && item.category ? [{ name: item.category, href: categoryHub.href }] : [],
    jsonLd: [
      {
        '@context': 'https://schema.org',
        '@type': 'Product',
        '@id': `${canonicalUrl}#product`,
        name: item.name,
        url: canonicalUrl,
        description,
        image: productImages,
        brand: brand ? { '@type': 'Brand', name: brand } : undefined,
        sku: item.slug || String(item.id),
        category: item.category,
        offers: price > 0 ? {
          '@type': 'Offer',
          url: canonicalUrl,
          priceCurrency: 'RUB',
          price,
          priceValidUntil: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
          availability: 'https://schema.org/InStock',
          areaServed: { '@type': 'City', name: 'Москва' },
          seller: { '@id': ORGANIZATION_ID },
          priceSpecification: oneDayPriceSpecification(price),
        } : undefined,
      },
      buildFaqJsonLd(faq),
    ],
  }
}

function buildArticleSeo(route, article) {
  if (!article) {
    return {
      title: 'Статья об аренде техники | Блог ВозьмиМеня',
      description: 'Практический материал блога ВозьмиМеня о выборе и аренде оборудования для бытовых, рабочих и творческих задач.',
      type: 'article',
    }
  }

  // Как SEO.tsx в BlogArticlePage: заголовок статьи + бренд, если помещается (fitSiteTitle в buildSeoTags).
  const title = article.title
  // Как BlogArticlePage (SEO description={article.excerpt}): лид целиком, обрезаем только текст статьи без лида.
  const description = article.excerpt || truncate(article.content || title, 165)
  const image = article.image_url ? absoluteUrl(article.image_url) : undefined

  return {
    title,
    description,
    image,
    type: 'article',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: article.title,
      description,
      image: image || business.image,
      // Человек-автор — Person с привязкой к компании; старое значение «ВозьмиМеня» — сама организация.
      author: article.author && article.author !== business.name
        ? { '@type': 'Person', name: article.author, worksFor: { '@id': ORGANIZATION_ID }, url: `${SITE_ORIGIN}/about` }
        : { '@id': ORGANIZATION_ID },
      publisher: { '@id': ORGANIZATION_ID },
      mainEntityOfPage: `${SITE_ORIGIN}${route}`,
      datePublished: toIsoDateTime(article.created_at),
      dateModified: toIsoDateTime(article.updated_at || article.created_at),
    },
  }
}

// SQLite CURRENT_TIMESTAMP хранит UTC без зоны: '2026-09-05 23:41:32' -> '2026-09-05T23:41:32Z'.
function toIsoDateTime(value) {
  if (!value) return undefined
  const text = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(text)) return `${text.replace(' ', 'T')}Z`
  return text
}

function fallbackSeo(route) {
  const readable = route
    .replace(/^\/+/, '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

  return {
    title: `${readable || 'Аренда оборудования'} | ВозьмиМеня`,
    description: 'Аренда оборудования в Москве: камеры, колонки, пылесосы, пароочистители и техника под задачу. Поможем подобрать комплект.',
  }
}

function getSeoMeta(route, remoteData) {
  if (route.startsWith('/equipment/')) {
    const identifier = route.split('/').filter(Boolean)[1]
    const item = findEquipmentByIdentifier(remoteData, identifier)
    const meta = buildProductSeo(route, item)
    if (item) meta.canonicalPath = equipmentRoute(item)
    return meta
  }

  if (route.startsWith('/blog/') && route !== '/blog') {
    const slug = route.split('/').filter(Boolean)[1]
    return buildArticleSeo(route, remoteData.articleBySlug.get(slug))
  }

  return staticSeo[route] || fallbackSeo(route)
}

function cleanManagedSeoTags(html) {
  return html
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\b(?=[^>]*\bname=["'](?:description|robots|keywords|twitter:card|twitter:title|twitter:description|twitter:image)["'])[^>]*>\s*/gi, '')
    .replace(/<meta\b(?=[^>]*\bproperty=["'](?:og:type|og:title|og:description|og:image|og:url|og:site_name|og:locale)["'])[^>]*>\s*/gi, '')
    .replace(/<link\b(?=[^>]*\brel=["']canonical["'])[^>]*>\s*/gi, '')
}

const TITLE_MAX_LENGTH = 70
const BRAND_SUFFIX = ' | ВозьмиМеня'

// То же правило, что fitSiteTitle в src/components/SEO.tsx: бренд в конце title — только если помещается в сниппет.
function fitSiteTitle(title) {
  const value = String(title || '')
  const withBrand = value.includes('ВозьмиМеня') ? value : `${value}${BRAND_SUFFIX}`
  if (withBrand.length <= TITLE_MAX_LENGTH) return withBrand
  return withBrand.endsWith(BRAND_SUFFIX) ? withBrand.slice(0, -BRAND_SUFFIX.length) : withBrand
}

function buildSeoTags(route, meta) {
  const canonical = routeCanonical(meta, route)
  const title = escapeHtml(fitSiteTitle(meta.title))
  const description = escapeHtml(meta.description)
  const image = escapeHtml(meta.image || `${SITE_ORIGIN}/og-image.jpg`)
  const type = meta.type === 'article' ? 'article' : meta.type === 'product' ? 'product' : 'website'
  const robots = escapeHtml(meta.robots || 'index, follow')
  const jsonLd = meta.jsonLd
    ? `\n    <script type="application/ld+json" data-static-seo="true">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>`
    : ''

  return `    <title data-rh="true">${title}</title>
    <meta name="description" content="${description}" data-rh="true" />
    <meta name="robots" content="${robots}" data-rh="true" />
    <link rel="canonical" href="${escapeHtml(canonical)}" data-rh="true" />
    <meta property="og:type" content="${type}" data-rh="true" />
    <meta property="og:title" content="${title}" data-rh="true" />
    <meta property="og:description" content="${description}" data-rh="true" />
    <meta property="og:image" content="${image}" data-rh="true" />
    <meta property="og:url" content="${escapeHtml(canonical)}" data-rh="true" />
    <meta property="og:site_name" content="ВозьмиМеня" data-rh="true" />
    <meta property="og:locale" content="ru_RU" data-rh="true" />
    <meta name="twitter:card" content="summary_large_image" data-rh="true" />
    <meta name="twitter:title" content="${title}" data-rh="true" />
    <meta name="twitter:description" content="${description}" data-rh="true" />
    <meta name="twitter:image" content="${image}" data-rh="true" />${jsonLd}`
}

function linkList(items) {
  return `<ul>${items.map((item) => `<li><a href="${escapeHtml(item.href)}">${escapeHtml(item.label)}</a></li>`).join('')}</ul>`
}

function staticProductCatalog(items, heading) {
  if (!items.length) return ''

  const products = items.map((item) => {
    const productUrl = equipmentRoute(item)
    const oneDayPrice = getOneDayPrice(item)
    const description = truncate(item.description || `${item.name} в аренду в Москве.`, 220)
    const bookingUrl = `/booking?equipment=${encodeURIComponent(String(item.id || item.slug || ''))}`

    return `<li><article data-static-product="true">
      <h3><a href="${escapeHtml(productUrl)}">${escapeHtml(item.name)}</a></h3>
      <p>${escapeHtml(description)}</p>
      ${oneDayPrice > 0 ? `<p><strong>1 сутки — ${escapeHtml(formatPrice(oneDayPrice))} ₽</strong></p>` : ''}
      <p><a href="${escapeHtml(bookingUrl)}">Забронировать ${escapeHtml(item.name)}</a></p>
    </article></li>`
  }).join('')

  return `<section data-static-product-catalog="true" aria-label="${escapeHtml(heading)}"><h2>${escapeHtml(heading)}</h2><ul>${products}</ul></section>`
}

// Таблица тарифов долгой аренды для статического HTML страницы «на месяц».
function monthlyPriceTable(remoteData) {
  const rows = [...remoteData.equipmentBySlug.values()]
    .map((item) => ({ item, oneDay: getOneDayPrice(item), longTerm: getLongTermDailyPrice(item), weekendDay: Number(normalizePricing(item.pricing).weekendDay) || 0 }))
    .filter((row) => row.longTerm)
  if (!rows.length) return ''
  const body = rows.map(({ item, oneDay, longTerm, weekendDay }) => (
    `<tr><td><a href="${escapeHtml(equipmentRoute(item))}">${escapeHtml(item.name)}</a></td><td>${escapeHtml(formatPrice(oneDay))} ₽ за ${getOneDayDuration(item)}</td><td>${escapeHtml(formatPrice(longTerm.dailyPrice))} ₽ за сутки при аренде от ${longTerm.days} суток${weekendDay > 0 ? ` (пн–чт)<br>${escapeHtml(formatPrice(weekendDay))} ₽ за сутки (пт–вс)` : ''}</td></tr>`
  )).join('')
  return `<h2>Сколько стоит аренда на месяц</h2><p>Если у модели есть отдельная ставка пт–вс, она действует и при аренде на месяц. Итог по выбранным датам покажет форма брони.</p><table><thead><tr><th>Модель</th><th>1 сутки</th><th>Долгая аренда, за сутки</th></tr></thead><tbody>${body}</tbody></table>`
}

function faqSection(items) {
  if (!items?.length) return ''
  return `<h2>Частые вопросы</h2>${items.map((item) => `<h3>${escapeHtml(item.question)}</h3><p>${escapeHtml(item.answer)}</p>`).join('')}`
}

function businessContactsSection() {
  const offices = business.offices
    .map((office) => `<li><a href="${escapeHtml(office.slug)}">м. ${escapeHtml(office.metro)}</a> — Москва, ${escapeHtml(office.streetAddress)} (район ${escapeHtml(office.district)})</li>`)
    .join('')

  return `<section aria-label="Где получить технику"><h2>Где получить технику в Москве</h2><ul>${offices}</ul><p>Самовывоз и возврат через постамат: ${escapeHtml(business.hours)}. Доставка по Москве курьером. Телефон: <a href="tel:${escapeHtml(business.telephone)}">${escapeHtml(business.telephoneLabel)}</a>, Telegram: <a href="https://t.me/VozmiMenyaRent">@VozmiMenyaRent</a>.</p></section>`
}

function pageShell(title, description, sections = []) {
  const body = [
    `<h1>${escapeHtml(cleanTitle(title))}</h1>`,
    `<p>${escapeHtml(description)}</p>`,
    ...sections,
    businessContactsSection(),
    `<nav aria-label="Важные разделы">${linkList([
      { href: '/arenda-pylesosov-moskva', label: 'Аренда пылесосов и клининговой техники' },
      { href: '/arenda-gopro-moskva', label: 'Аренда GoPro и камер' },
      { href: '/arenda-audiooborudovaniya-moskva', label: 'Аренда колонок и аудиооборудования' },
      { href: '/booking', label: 'Оформить бронь онлайн' },
      { href: '/arenda-tehniki-na-mesyac-moskva', label: 'Аренда техники на месяц — тарифы' },
      { href: '/blog', label: 'Блог и гайды по аренде техники' },
      { href: '/contact', label: 'Контакты и самовывоз' },
    ])}</nav>`,
    // Ссылки подвала React-версии: без них /about, /privacy, /sitemap и др. находились ботами только через sitemap.xml.
    `<nav aria-label="Информация">${linkList([
      { href: '/about', label: 'О компании' },
      { href: '/kak-prohodit-arenda-tehniki', label: 'Как проходит аренда' },
      { href: '/delivery', label: 'Доставка' },
      { href: '/samovyvoz-24-7-postamat', label: 'Самовывоз 24/7 через постамат' },
      ...business.offices.map((office) => ({ href: office.slug, label: `Аренда у м. ${office.metro}` })),
      { href: '/faq', label: 'Вопросы и ответы' },
      { href: '/offer', label: 'Публичная оферта' },
      { href: '/rental-agreement', label: 'Договор аренды' },
      { href: '/return-policy', label: 'Возврат и отказ от услуги' },
      { href: '/requisites', label: 'Реквизиты' },
      { href: '/privacy', label: 'Политика обработки персональных данных' },
      { href: '/cookies', label: 'Политика cookie' },
      { href: '/terms', label: 'Условия использования' },
      { href: '/sitemap', label: 'Карта сайта' },
    ])}</nav>`,
  ].join('\n')

  return `<main class="static-seo-content" data-static-seo="body">${body}</main>`
}

function productLinks(remoteData, predicate = () => true, limit = 8) {
  return [...remoteData.equipmentBySlug.values()]
    .filter(predicate)
    .slice(0, limit)
    .map((item) => ({ href: equipmentRoute(item), label: item.name }))
}

const nameIncludes = (...parts) => (item) => parts.some((part) => String(item.name || '').toLowerCase().includes(part))
const categoryIncludes = (...parts) => (item) => parts.some((part) => String(item.category || '').includes(part))

// Модели под сценарий посадочной: из них строится таблица цен. primary — основная техника сценария,
// по ней считаем «от N ₽» (сушилка или микрофоны в таблице не должны занижать цену пылесоса или колонки).
const scenarioProductConfig = {
  '/arenda-stroitelnogo-pylesosa-posle-remonta-moskva': { match: nameIncludes('wd5', 'sc4', 'vacmaster'), primary: nameIncludes('wd5') },
  '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva': { match: nameIncludes('puzzi', 'vacmaster'), primary: nameIncludes('puzzi') },
  '/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva': { match: nameIncludes('sc4') },
  '/arenda-kolonki-dlya-vecherinki-moskva': { match: nameIncludes('partybox', 'микрофоны jbl'), primary: nameIncludes('partybox') },
  '/arenda-karaoke-komplekta-moskva': { match: nameIncludes('partybox', 'микрофоны jbl'), primary: () => false },
  '/arenda-mikrofona-dlya-intervyu-moskva': { match: nameIncludes('mic 2') },
  '/arenda-tehniki-dlya-meropriyatiya-moskva': { match: categoryIncludes('Аудио', 'Камер') },
}

function scenarioProducts(route, remoteData) {
  const config = scenarioProductConfig[route]
  if (!config) return []
  return [...remoteData.equipmentBySlug.values()]
    .filter((item) => getOneDayPrice(item) > 0 && config.match(item))
    // Основная техника сценария — первой, сопутствующая (сушилка, микрофоны) — ниже.
    .sort((a, b) => Number(Boolean(config.primary?.(b))) - Number(Boolean(config.primary?.(a))) || getOneDayPrice(a) - getOneDayPrice(b))
}

function scenarioMinPrice(route, items) {
  const primary = scenarioProductConfig[route]?.primary
  const prices = (primary ? items.filter(primary) : items).map(getOneDayPrice)
  return prices.length ? Math.min(...prices) : null
}

// Таблица «модель → 1 сутки → Пт–Вс → долгая аренда» и строка «от N ₽» — цифры, которые цитирует AI-поиск.
function scenarioPriceSection(items, heading, minPrice) {
  if (!items.length) return ''
  const hasWeekend = items.some((item) => Number(normalizePricing(item.pricing).weekendDay) > 0)
  const rows = items.map((item) => {
    const weekend = Number(normalizePricing(item.pricing).weekendDay) || 0
    const longTerm = getLongTermDailyPrice(item)
    return `<tr><td><a href="${escapeHtml(equipmentRoute(item))}">${escapeHtml(item.name)}</a></td><td>${escapeHtml(formatPrice(getOneDayPrice(item)))} ₽</td>${hasWeekend ? `<td>${weekend ? `${escapeHtml(formatPrice(weekend))} ₽` : '—'}</td>` : ''}<td>${longTerm ? `от ${escapeHtml(formatPrice(longTerm.dailyPrice))} ₽ (от ${longTerm.days} суток)` : '—'}</td></tr>`
  }).join('')
  const fromText = minPrice ? `Цены: от ${escapeHtml(formatPrice(minPrice))} ₽ в сутки. ` : ''
  return `<h2>${escapeHtml(heading)}</h2><p>${fromText}Доставка по Москве за 2–4 часа или бесплатный самовывоз через постамат 24/7.</p><table><thead><tr><th>Модель</th><th>1 сутки</th>${hasWeekend ? '<th>Пт–Вс, за сутки</th>' : ''}<th>Долгая аренда, за сутки</th></tr></thead><tbody>${rows}</tbody></table>`
}

function scenarioPriceBlock(route, remoteData, heading) {
  const items = scenarioProducts(route, remoteData)
  return scenarioPriceSection(items, heading, scenarioMinPrice(route, items))
}

// Стоимость караоке-комплекта: колонка + беспроводные микрофоны JBL за 1 сутки.
function karaokeKitPrices(remoteData) {
  const microphones = remoteData.equipmentBySlug.get('mikrofony-jbl')
  const microphoneDay = getOneDayPrice(microphones)
  if (microphoneDay <= 0) return ''

  const microphoneWeekend = Number(normalizePricing(microphones.pricing).weekendDay) || microphoneDay
  const speakers = ['jbl-partybox-320', 'jbl-partybox-710']
    .map((slug) => remoteData.equipmentBySlug.get(slug))
    .filter((speaker) => getOneDayPrice(speaker) > 0)
  if (!speakers.length) return ''

  const kits = speakers.map((speaker) => {
    const speakerDay = getOneDayPrice(speaker)
    const speakerWeekend = Number(normalizePricing(speaker.pricing).weekendDay) || speakerDay
    const oneDay = speakerDay + microphoneDay
    const weekend = speakerWeekend + microphoneWeekend
    const hasWeekendRate = speakerWeekend !== speakerDay || microphoneWeekend !== microphoneDay
    const rates = `${escapeHtml(formatPrice(oneDay))} ₽ за комплект на 1 сутки${hasWeekendRate ? ' (пн–чт)' : ''}`
    const weekendRate = hasWeekendRate ? `. ${escapeHtml(formatPrice(weekend))} ₽ за комплект на 1 сутки (пт–вс)` : ''
    return `<li>${escapeHtml(speaker.name)} + ${escapeHtml(microphones.name)}. ${rates}${weekendRate}.</li>`
  }).join('')
  return `<h2>Сколько стоит караоке-комплект</h2><ul>${kits}</ul>`
}

function productsByCategory(remoteData, predicate, limit = 8) {
  return [...remoteData.equipmentBySlug.values()]
    .filter(predicate)
    .slice(0, limit)
}

function articleLinks(remoteData, limit = 8) {
  return [...remoteData.articleBySlug.values()]
    .filter((article) => article?.slug)
    .slice(0, limit)
    .map((article) => ({ href: `/blog/${article.slug}`, label: article.title }))
}

// Полный текст статьи для ботов без JS: тот же GFM, что у ReactMarkdown + remark-gfm в BlogArticlePage.
// Сырой HTML внутри markdown micromark экранирует (allowDangerousHtml выключен).
function articleMarkdownToHtml(content, bookingSource) {
  if (!content) return ''
  return micromark(String(content), { extensions: [gfm()], htmlExtensions: [gfmHtml()] })
    .replace(/<img src="([^"]*)"/g, (_, src) => `<img src="${escapeHtml(absoluteUrl(src.replace(/&amp;/g, '&')))}" loading="lazy" decoding="async"`)
    .replace(/href="(\/booking\?[^"]*)"/g, (match, href) => bookingSource
      ? `href="${escapeHtml(withBookingJourney(href.replace(/&amp;/g, '&'), bookingSource))}"`
      : match)
    .replace(/<h1>/g, '<h2>')
    .replace(/<\/h1>/g, '</h2>')
}

function formatRuDate(isoValue) {
  const date = new Date(isoValue)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Europe/Moscow' })
}

function articleByline(article) {
  const published = toIsoDateTime(article.created_at)
  const modified = toIsoDateTime(article.updated_at || article.created_at)
  const parts = [`Автор: ${escapeHtml(article.author || business.name)}`]
  if (published && formatRuDate(published)) parts.push(`Опубликовано: <time datetime="${escapeHtml(published)}">${escapeHtml(formatRuDate(published))}</time>`)
  if (modified && modified !== published && formatRuDate(modified)) parts.push(`Обновлено: <time datetime="${escapeHtml(modified)}">${escapeHtml(formatRuDate(modified))}</time>`)
  return `<p data-static-byline="true">${parts.join(' · ')}</p>`
}

// Хабы категорий и их сценарные посадочные: хаб ссылается на посадочные и гайды своей темы,
// посадочная — обратно на хаб и на гайды. Так связка хаб → посадочная → статья видна и без JS.
const topicHubs = [
  {
    hub: { href: '/arenda-pylesosov-moskva', label: 'Все пылесосы и клининговая техника' },
    articleMatch: /пылесос|клининг|уборк/i,
    spokes: [
      { href: '/arenda-stroitelnogo-pylesosa-posle-remonta-moskva', label: 'Строительный пылесос для уборки после ремонта', guides: [/ремонт|строител/i, /wd5|протечк/i] },
      { href: '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva', label: 'Моющий пылесос для дивана и ковра', guides: [/диван|ков[её]р|ковр|матрас/i, /puzzi|химчист/i] },
      { href: '/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva', label: 'Пароочиститель для кухни, плитки и ванной', guides: [/пароочист|паром|sc4/i, /плитк|кухн|ванн/i] },
    ],
  },
  {
    hub: { href: '/arenda-gopro-moskva', label: 'Все экшн-камеры: GoPro, Insta360, DJI' },
    articleMatch: /камер/i,
    spokes: [],
  },
  {
    hub: { href: '/arenda-audiooborudovaniya-moskva', label: 'Все колонки и микрофоны' },
    articleMatch: /аудио/i,
    spokes: [
      { href: '/arenda-kolonki-dlya-vecherinki-moskva', label: 'Колонка для вечеринки', guides: [/колонк|вечерин|partybox|пикник/i] },
      { href: '/arenda-karaoke-komplekta-moskva', label: 'Караоке-комплект: колонка и микрофоны', guides: [/караоке/i, /микрофон|partybox/i] },
      { href: '/arenda-mikrofona-dlya-intervyu-moskva', label: 'Микрофон для интервью и съёмки', guides: [/интервью|mic 2/i, /микрофон|звук/i] },
      { href: '/arenda-tehniki-dlya-meropriyatiya-moskva', label: 'Техника для мероприятия', guides: [/мероприят|праздник|свадьб/i, /вечерин|караоке/i] },
    ],
  },
]

// Сценарная посадочная для карточки товара (по slug); тот же файл читает EquipmentDetailsPage.tsx.
const productScenarioLinks = JSON.parse(await fs.readFile(path.join(clientDir, 'src/content/productScenarios.json'), 'utf8'))

function catalogSelectionSection(route, remoteData) {
  const groups = (catalogSelection[route] || []).map((group) => ({
    ...group,
    models: group.models.filter((model) => remoteData.equipmentBySlug.has(model.slug)),
  })).filter((group) => group.models.length > 0)
  if (!groups.length) return ''

  const section = groups.map((group) => {
    const models = group.models.map((model) => {
      const slug = encodeURIComponent(model.slug)
      return `<li><a href="/equipment/${slug}">${escapeHtml(model.label)}</a><p>${escapeHtml(model.fit)}</p><a href="/booking?equipment=${slug}" aria-label="Выбрать даты для ${escapeHtml(model.label)}">Выбрать даты →</a></li>`
    }).join('')
    return `<div><h2>${escapeHtml(group.title)}</h2><p>${escapeHtml(group.description)}</p><ul>${models}</ul>${linkList(group.links)}</div>`
  }).join('')
  return `<section id="vybor-modeli" aria-label="Выбор модели для аренды">${section}</section>`
}

function carCleaningSection(remoteData) {
  const availableModels = Object.entries(carCleaning.models)
    .filter(([slug]) => remoteData.equipmentBySlug.has(slug))
  const models = availableModels.map(([slug, { label, fit }]) => (
    `<li><a href="/equipment/${slug}">${escapeHtml(label)}</a><p>${escapeHtml(fit)}</p><a href="/booking?equipment=${slug}" aria-label="Выбрать даты для ${escapeHtml(label)}">Выбрать даты →</a></li>`
  )).join('')
  return `<section id="himchistka-avto"><h2>${escapeHtml(carCleaning.title)}</h2><p>${escapeHtml(carCleaning.description)}</p>${models ? `<ul>${models}</ul>` : ''}${linkList([carCleaning.guide])}</section>`
}

// Гайды для посадочной: сначала статьи под её сценарий (по заголовку, тегам и slug), затем — по категории темы.
function topicArticleLinks(remoteData, articleMatch, limit, scenarioMatch) {
  const articles = [...remoteData.articleBySlug.values()].filter((article) => article?.slug)
  // Ключи сценария идут по приоритету (главные слова, затем вторичные), и совпадение в заголовке
  // сильнее, чем в тегах или slug: статья «как почистить диван» не уступает «химчистке салона» по слову Puzzi.
  const picked = []
  const take = (test) => articles.forEach((article) => { if (!picked.includes(article) && test(article)) picked.push(article) })
  for (const pattern of scenarioMatch || []) take((article) => pattern.test(article.title || ''))
  for (const pattern of scenarioMatch || []) take((article) => pattern.test(`${article.tags || ''} ${article.slug}`))
  const byCategory = articles.filter((article) => articleMatch.test(article.category || '') && !picked.includes(article))
  return [...picked, ...byCategory]
    .slice(0, limit)
    .map((article) => ({ href: `/blog/${article.slug}`, label: article.title }))
}

function topicLinkSections(route, remoteData) {
  const topic = topicHubs.find((item) => item.hub.href === route || item.spokes.some((spoke) => spoke.href === route))
  if (!topic) return []
  const isHub = topic.hub.href === route
  const spoke = topic.spokes.find((item) => item.href === route)
  const guides = topicArticleLinks(remoteData, topic.articleMatch, isHub ? 6 : 3, spoke?.guides)
  const pages = isHub
    ? topic.spokes
    : [topic.hub, ...topic.spokes.filter((spoke) => spoke.href !== route)]
  return [
    pages.length ? `<h2>${isHub ? 'Под задачу' : 'Смотрите также'}</h2>${linkList(pages)}` : '',
    guides.length ? `<h2>Гайды по теме</h2>${linkList(guides)}` : '',
  ].filter(Boolean)
}

// Похожие статьи — общий модуль с BlogArticlePage.tsx, чтобы блок совпадал в пререндере и после JS.
function relatedArticleLinks(article, remoteData, limit = RELATED_ARTICLES_LIMIT) {
  return pickRelatedArticles(article, [...remoteData.articleBySlug.values()], limit)
    .map((other) => ({ href: `/blog/${other.slug}`, label: other.title }))
}

// Главное фото карточки в статике: LCP-элемент появляется без JS и API.
// srcset/sizes совпадают с <img> в EquipmentDetailsPage.tsx (PRODUCT_MAIN_IMAGE_SIZES).
function productMainImage(item) {
  const original = Array.isArray(item?.images) ? item.images[0] : null
  if (!original) return null
  const variants = (item.imageVariants?.[original] || []).filter((variant) => variant?.url && variant?.width)
  const srcset = variants.map((variant) => `${absoluteUrl(variant.url)} ${variant.width}w`).join(', ')
  return { src: absoluteUrl(original), srcset, sizes: '(min-width: 768px) 420px, 100vw', alt: item.name }
}

function productMainImageHtml(item) {
  const image = productMainImage(item)
  if (!image) return ''
  return `<img src="${escapeHtml(image.src)}"${image.srcset ? ` srcset="${escapeHtml(image.srcset)}" sizes="${image.sizes}"` : ''} alt="${escapeHtml(image.alt)}" loading="eager" decoding="async" fetchpriority="high">`
}

function buildProductBody(item, remoteData) {
  if (!item) {
    return pageShell('Аренда оборудования в Москве', 'Карточка оборудования ВозьмиМеня: описание, тарифы, условия аренды, доставка и онлайн-бронирование техники в Москве.')
  }

  const price = getOneDayPrice(item)
  const longTerm = getLongTermDailyPrice(item)
  const hasWeekendPrice = Number(normalizePricing(item.pricing).weekendDay) > 0
  const rows = pricingRows(item)
  const specs = item.specifications && typeof item.specifications === 'object'
    ? Object.entries(item.specifications).filter(([, value]) => value).slice(0, 8)
    : []
  const related = productLinks(remoteData, (other) => other.id !== item.id && other.category === item.category, 6)
  const faq = productFaq(item)
  const selectedModel = selectionBySlug.get(item.slug)
  const selectionLinks = (selectedModel?.related || []).flatMap((slug) => {
    const model = selectionBySlug.get(slug)
    return model && remoteData.equipmentBySlug.has(slug)
      ? [{ href: `/equipment/${slug}`, label: model.label }]
      : []
  })
  const decisionLinks = [...selectionLinks, ...(productScenarioLinks[item.slug] || [])]
  const sections = [
    productMainImageHtml(item),
    selectedModel ? `<p>${escapeHtml(selectedModel.fit)}</p>` : '',
    price > 0 ? `<p data-rental-one-day>Аренда на ${getOneDayDuration(item)} — <strong>${escapeHtml(formatPrice(price))} ₽</strong></p>` : '',
    longTerm ? `<p data-rental-long-term><strong>${escapeHtml(formatPrice(longTerm.dailyPrice))} ₽</strong> за сутки${hasWeekendPrice ? ' (пн–чт)' : ''} при аренде от ${longTerm.days} суток</p>` : '',
    hasWeekendPrice ? '<p>С пятницы по воскресенье действует отдельная ставка, в том числе при долгой аренде. Итог по выбранным датам покажет форма брони.</p>' : '',
    longTerm ? '<p><a href="/arenda-tehniki-na-mesyac-moskva">Все тарифы на долгий срок</a></p>' : '',
    `<p>${escapeHtml(item.description || 'Проверенное оборудование для аренды в Москве.')}</p>`,
    rows.length ? `<h2>Тарифы аренды</h2><ul>${rows.map((row) => {
      const label = row.key === 'day1' ? getOneDayDuration(item) : row.label
      const isWeekdayPackage = hasWeekendPrice && row.isPackage
      const amount = isWeekdayPackage ? `≈ ${formatPrice(Math.round(row.effectiveDailyPrice))} ₽/сут` : `${formatPrice(row.value)} ₽${row.suffix}`
      return `<li>${escapeHtml(label)}${hasWeekendPrice && row.days > 1 ? ' (пн–чт)' : ''} — ${escapeHtml(amount)}</li>`
    }).join('')}</ul>` : '',
    specs.length ? `<h2>Характеристики</h2><dl>${specs.map(([key, value]) => `<dt>${escapeHtml(key)}</dt><dd>${escapeHtml(value)}</dd>`).join('')}</dl>` : '',
    selectedModel ? `<h2>Что проверить перед арендой</h2><ul>${selectedModel.beforeBooking.map((note) => `<li>${escapeHtml(note)}</li>`).join('')}</ul>` : '',
    faqSection(faq),
    related.length ? `<h2>Похожие позиции</h2>${linkList(related)}` : '',
    decisionLinks.length ? `<div data-equipment-selection-links=""><h2>Сравнить или подобрать комплект</h2>${linkList(decisionLinks)}</div>` : '',
    `<h2>Как арендовать</h2><p><a href="/booking?equipment=${encodeURIComponent(item.slug || item.id)}">Выбрать даты для ${escapeHtml(item.name)}</a></p><p>Оставьте заявку или напишите менеджеру. Мы подтвердим наличие, офис получения, доставку и комплект перед выдачей.</p>`,
  ].filter(Boolean)

  // H1 тот же, что в EquipmentDetailsPage.tsx: «<модель> в аренду».
  return pageShell(`${selectedModel?.label || item.name} в аренду`, `Карточка оборудования: ${item.name}. ${item.description || 'Прокат техники с доставкой и самовывозом.'}`, sections)
}

// Обложка статьи в статике: тот же src/srcset/sizes, что у <img> в BlogArticlePage.tsx (ARTICLE_COVER_SIZES),
// и размеры из API, чтобы картинка не сдвигала текст.
function articleCoverImage(article) {
  if (!article?.image_url) return null
  const src = absoluteUrl(article.image_url)
  const variants = (article.image_variants || []).filter((variant) => variant?.url && variant?.width)
  const srcset = [
    ...variants.map((variant) => `${absoluteUrl(variant.url)} ${variant.width}w`),
    ...(variants.length && article.image_width ? [`${src} ${article.image_width}w`] : []),
  ].join(', ')
  return { src, srcset, sizes: '(min-width: 896px) 864px, calc(100vw - 32px)', alt: article.title, width: article.image_width, height: article.image_height }
}

function articleCoverHtml(article) {
  const image = articleCoverImage(article)
  if (!image) return ''
  const size = image.width && image.height ? ` width="${image.width}" height="${image.height}"` : ''
  return `<img src="${escapeHtml(image.src)}"${image.srcset ? ` srcset="${escapeHtml(image.srcset)}" sizes="${image.sizes}"` : ''}${size} alt="${escapeHtml(image.alt)}" loading="eager" decoding="async" fetchpriority="high">`
}

// Preload LCP-картинки карточки и статьи: браузер начинает грузить её до разбора тела страницы.
function lcpPreloadTag(route, remoteData) {
  const segment = route.split('/').filter(Boolean)[1]
  let image = null
  if (route.startsWith('/equipment/')) image = productMainImage(findEquipmentByIdentifier(remoteData, segment))
  else if (route.startsWith('/blog/')) image = articleCoverImage(remoteData.articleBySlug.get(segment))
  if (!image) return ''
  const srcset = image.srcset ? ` imagesrcset="${escapeHtml(image.srcset)}" imagesizes="${image.sizes}"` : ''
  return `    <link rel="preload" as="image" href="${escapeHtml(image.src)}"${srcset} fetchpriority="high">`
}

function buildArticleBody(article, remoteData) {
  if (!article) {
    return pageShell('Статья об аренде техники', 'Практический материал блога ВозьмиМеня о выборе и аренде оборудования.')
  }

  const hub = articleCategoryHubs.find((item) => item.match.test(article.category || ''))
  const related = relatedArticleLinks(article, remoteData)
  const toolLink = articleToolLinks[article.slug]
  const rentalLink = articleRentalLinks[article.slug]
  // Лид (excerpt) уже выводит pageShell под H1, поэтому здесь его не повторяем.
  const sections = [
    articleByline(article),
    articleCoverHtml(article),
    toolLink ? linkList([toolLink]) : '',
    rentalLink ? linkList([rentalLink]) : '',
    `<article data-static-article="true">${articleMarkdownToHtml(article.content, articleBookingSource(article.slug))}</article>`,
    `<h2>Взять технику в аренду</h2>${linkList([
      ...(hub ? [hub] : []),
      ...articleCategoryHubs.filter((item) => item !== hub),
      { href: '/booking', label: 'Оформить бронь онлайн' },
    ])}`,
    related.length ? `<h2>Похожие статьи</h2>${linkList(related)}` : '',
  ].filter(Boolean)

  return pageShell(article.title, article.excerpt || 'Статья блога ВозьмиМеня.', sections)
}

function buildStaticRouteBody(route, meta, remoteData) {
  if (route.startsWith('/equipment/')) {
    const identifier = route.split('/').filter(Boolean)[1]
    return buildProductBody(findEquipmentByIdentifier(remoteData, identifier), remoteData)
  }

  if (route.startsWith('/blog/') && route !== '/blog') {
    const slug = route.split('/').filter(Boolean)[1]
    return buildArticleBody(remoteData.articleBySlug.get(slug), remoteData)
  }

  const allProducts = productLinks(remoteData, () => true, 12)
  const cleaningProducts = productsByCategory(remoteData, (item) => String(item.category || '').includes('Пылесос') || String(item.category || '').includes('клининг'), 8)
  const cameraProducts = productsByCategory(remoteData, (item) => String(item.category || '').includes('Камер'), 8)
  const audioProducts = productsByCategory(remoteData, (item) => String(item.category || '').includes('Аудио'), 8)
  // Все статьи: /blog и /sitemap в статике должны ссылаться на каждую (раньше было 10 из 19).
  const articles = articleLinks(remoteData, 1000)
  const routeSections = {
    '/': [
      linkList([{ href: '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva', label: 'Аренда моющего пылесоса Karcher Puzzi' }]),
      `<h2>Популярное оборудование</h2>${linkList(allProducts)}`,
      `<h2>Категории</h2>${linkList([
        { href: '/arenda-pylesosov-moskva', label: 'Пылесосы, Puzzi, WD5 и пароочистители' },
        { href: '/arenda-gopro-moskva', label: 'GoPro, Insta360 и DJI Osmo Pocket' },
        { href: '/arenda-audiooborudovaniya-moskva', label: 'Аренда колонок JBL' },
      ])}`,
      articles.length ? `<h2>Гайды по выбору</h2>${linkList(articles.slice(0, 10))}` : '',
    ],
    '/arenda-pylesosov-moskva': [
      linkList([{ href: '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva', label: 'Выбрать моющий пылесос Karcher Puzzi' }]),
      catalogSelectionSection(route, remoteData),
      staticProductCatalog(cleaningProducts, 'Пылесосы и клининговая техника в аренду'),
      `<p>Для строительной пыли подходит WD5, для диванов и ковров — Karcher Puzzi, для плитки и кухни — пароочиститель SC4.</p>`,
    ],
    '/arenda-stroitelnogo-pylesosa-posle-remonta-moskva': [
      scenarioPriceBlock('/arenda-stroitelnogo-pylesosa-posle-remonta-moskva', remoteData, 'Техника для уборки после ремонта: цены'),
      '<section id="wd5-price-estimate"><h2>Стоимость аренды Karcher WD5 на ваши даты</h2><p><a href="/booking?equipment=karcher-wd5">Выбрать даты и рассчитать стоимость WD5</a></p></section>',
      `<p>Строительный пылесос нужен для сухой пыли, мусора и финишной уборки после ремонта. Перед бронью уточняем площадь, тип загрязнения и подходящий комплект.</p>`,
    ],
    '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva': [
      scenarioPriceBlock('/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva', remoteData, 'Моющие пылесосы для текстиля: цены'),
      `<p>Karcher Puzzi помогает чистить диваны, ковры, матрасы и салон авто: подает раствор и сразу вытягивает влагу с грязью.</p>`,
      carCleaningSection(remoteData),
      linkList([
        { href: '/blog/puzzi-8-1-ili-puzzi-10-1-kakoj-moyushchij-pylesos-vzyat', label: 'Сравнение Karcher Puzzi 8/1 и 10/1' },
        { href: '/blog/kak-pochistit-divan-i-kover-moyushchim-pylesosom', label: 'Как почистить диван и ковёр дома' },
      ]),
    ],
    '/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva': [
      scenarioPriceBlock('/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva', remoteData, 'Пароочистители и клининг: цены'),
      `<img src="${escapeHtml(absoluteUrl(steamCleanerRental.photo))}" alt="Пароочиститель Karcher SC4 из каталога ВозьмиМеня" decoding="async">
        <p>${escapeHtml(steamCleanerRental.intro)}</p>
        <h2>${escapeHtml(steamCleanerRental.heading)}</h2>
        <dl>${steamCleanerRental.rows.map(({ surface, attachment, check }) => `<dt>${escapeHtml(surface)}</dt><dd><strong>${escapeHtml(attachment)}.</strong> ${escapeHtml(check)}</dd>`).join('')}</dl>
        <p>${escapeHtml(steamCleanerRental.note)}</p>
        <p><a href="/booking?equipment=karcher-sc4">Выбрать даты для SC4</a> · <a href="${escapeHtml(steamCleanerRental.source)}">Насадки и инструкция Kärcher</a></p>`,
      `<p><a href="/blog/kak-otmyt-shvy-mezhdu-plitkoj-parom">Как очистить швы между плитками паром</a></p>`,
    ],
    '/arenda-gopro-moskva': [
      catalogSelectionSection(route, remoteData),
      staticProductCatalog(cameraProducts, 'Экшн-камеры в аренду'),
      '<p><a href="/equipment/insta360-x5">Тарифы и комплект Insta360 X5</a></p>',
      `<p>GoPro удобна для спорта и воды, Insta360 — для 360-ракурсов, DJI Osmo Pocket — для влогов и плавной съемки с рук.</p>`,
    ],
    '/arenda-audiooborudovaniya-moskva': [
      catalogSelectionSection(route, remoteData),
      staticProductCatalog(audioProducts, 'Колонки и микрофоны в аренду'),
      `<p>Колонки JBL PartyBox подходят для квартиры, дачи, праздника и небольшого мероприятия. Микрофоны помогают записать речь и интервью.</p>`,
    ],
    '/arenda-kolonki-dlya-vecherinki-moskva': [
      scenarioPriceBlock('/arenda-kolonki-dlya-vecherinki-moskva', remoteData, 'Колонки для вечеринки: цены'),
      `<p><a href="${karaokePage}?booking_from=${partyKaraokeSource}#karaoke-options">JBL и 2 микрофона для караоке</a></p>`,
      `<p>Для вечеринки важны мощность, автономность, бас и удобное подключение телефона. Менеджер поможет выбрать колонку под помещение и количество гостей.</p>`,
    ],
    '/arenda-karaoke-komplekta-moskva': [
      scenarioPriceBlock('/arenda-karaoke-komplekta-moskva', remoteData, 'Колонки и микрофоны для караоке: цены'),
      karaokeKitPrices(remoteData),
      `<p>Караоке-комплект состоит из JBL PartyBox 320 или 710 и двух беспроводных микрофонов JBL. Обе позиции можно добавить в одну заявку, выбрать общие даты, самовывоз или доставку.</p>`,
      `<div id="karaoke-options">${linkList([
        { href: withBookingJourney('/booking?equipment=jbl-partybox-320,jbl-partybox-wireless-microphones', karaokeSource), label: 'Забронировать комплект с JBL PartyBox 320' },
        { href: withBookingJourney('/booking?equipment=jbl-partybox-710,jbl-partybox-wireless-microphones', karaokeSource), label: 'Забронировать комплект с JBL PartyBox 710' },
        { href: '/arenda-kolonki-dlya-vecherinki-moskva', label: 'Сравнить колонки для вечеринки' },
      ])}</div>`,
    ],
    '/arenda-mikrofona-dlya-intervyu-moskva': [
      scenarioPriceBlock('/arenda-mikrofona-dlya-intervyu-moskva', remoteData, 'Микрофоны для интервью и съемки: цены'),
      `<p>Беспроводной микрофон помогает записать чистую речь для интервью, подкаста, Reels, YouTube и мероприятий с ведущим.</p>`,
    ],
    '/arenda-tehniki-dlya-meropriyatiya-moskva': [
      scenarioPriceBlock('/arenda-tehniki-dlya-meropriyatiya-moskva', remoteData, 'Техника для мероприятия: цены'),
      `<p>Для мероприятий чаще всего нужны колонки, микрофоны и камеры. Поможем собрать комплект под помещение, гостей и сценарий.</p>`,
    ],
    '/delivery': [
      `<p data-static-definition="true">Технику ВозьмиМеня можно получить двумя способами: доставкой курьером Яндекс Go по Москве — круглосуточно, обычно за 2–4 часа после подтверждения брони, — или бесплатно через постамат 24/7 у ${escapeHtml(business.offices.map((office) => `м. ${office.metro}`).join(' и '))}.</p>`,
      `<h2>Доставка курьером по Москве</h2><ul><li>Срок: обычно 2–4 часа после подтверждения брони, доставка работает 24/7.</li><li>Стоимость: по тарифу Яндекс Go, зависит от расстояния и времени суток; менеджер называет её при подтверждении брони.</li><li>Как заказать: укажите адрес и удобное время при оформлении <a href="/booking">брони онлайн</a> или в Telegram <a href="https://t.me/VozmiMenyaRent">@VozmiMenyaRent</a>.</li><li>При получении проверьте комплектность и работоспособность в присутствии курьера.</li><li>Возврат: можно так же оформить Яндекс Go, стоимость рассчитывается приложением в момент заказа.</li></ul>`,
      `<h2>Бесплатный самовывоз через постамат 24/7</h2><ul>${business.offices.map((office) => `<li><a href="${escapeHtml(office.slug)}">м. ${escapeHtml(office.metro)}</a> — Москва, ${escapeHtml(office.streetAddress)} (район ${escapeHtml(office.district)})</li>`).join('')}</ul><p>После подтверждения брони мы кладём технику в ячейку и отправляем код. Забрать и вернуть её можно в любое время суток, без звонков и ожидания. <a href="/samovyvoz-24-7-postamat">Как работает постамат</a>.</p>`,
      `<h2>Документы, залог и продление</h2><ul><li>Документы: фото первой страницы паспорта и страницы с пропиской.</li><li>Залог: не нужен при постоянной регистрации в Москве или Московской области; в остальных случаях — 50% стоимости оборудования, возвращается сразу при возврате техники в исправном и чистом состоянии.</li><li>Продление: напишите до окончания аренды — менеджер проверит следующие даты и пересчитает стоимость.</li></ul><p>Полные условия — в <a href="/faq">ответах на вопросы</a> и <a href="/offer">оферте</a>.</p>`,
    ],
    '/samovyvoz-24-7-postamat': [
      `<p data-static-definition="true">Постамат ВозьмиМеня — бесплатный самовывоз арендованной техники 24/7 у ${escapeHtml(business.offices.map((office) => `м. ${office.metro} (${office.streetAddress})`).join(' и '))}. После подтверждения брони мы кладём оборудование в ячейку и отправляем код: забрать и вернуть технику можно в любое время суток, без звонков и ожидания.</p>`,
      `<h2>Как забрать технику через постамат</h2><ol><li>Оформите <a href="/booking">бронь онлайн</a> или напишите в Telegram <a href="https://t.me/VozmiMenyaRent">@VozmiMenyaRent</a>: модель, даты и удобную точку.</li><li>Менеджер подтвердит бронь, комплект и документы, затем положит технику в ячейку.</li><li>Вы получите код и откроете ячейку в любое время, 24/7.</li><li>Проверьте комплект на месте: аккумуляторы, кабели, насадки, крепления.</li></ol>`,
      `<h2>Как вернуть</h2><p>Верните технику в ячейку в любое время суток по коду. Перед возвратом проверьте комплект. Если нужно продлить аренду, напишите менеджеру до окончания срока.</p>`,
      `<h2>Адреса постаматов</h2><ul>${business.offices.map((office) => `<li><a href="${escapeHtml(office.slug)}">м. ${escapeHtml(office.metro)}</a> — Москва, ${escapeHtml(office.streetAddress)}; рядом: ${escapeHtml(office.nearby.join(', '))}</li>`).join('')}</ul><p>Не хотите ехать к метро — <a href="/delivery">доставка курьером</a> по Москве за 2–4 часа, круглосуточно.</p>`,
    ],
    '/kak-prohodit-arenda-tehniki': [
      `<p data-static-definition="true">Аренда техники в ВозьмиМеня проходит в пять шагов: заявка на сайте или в Telegram, подтверждение модели и комплекта, документы, получение через постамат 24/7 или доставкой по Москве за 2–4 часа и возврат. Минимальный срок — одни сутки, продлить можно, если техника свободна на следующие даты.</p>`,
      `<h2>От заявки до возврата</h2><ol><li>Заявка: выберите технику и даты в <a href="/booking">брони онлайн</a> или напишите в Telegram <a href="https://t.me/VozmiMenyaRent">@VozmiMenyaRent</a>. Укажите задачу: вечеринка, поездка, уборка после ремонта, химчистка дивана, плитка или салон авто.</li><li>Подтверждение: менеджер проверяет наличие на даты, комплект и допы — микрофоны, крепления, аккумуляторы, карту памяти, насадки, мешки, фильтры или химию.</li><li>Документы и залог: фото первой страницы паспорта и страницы с пропиской. При постоянной регистрации в Москве или Московской области залог не нужен, в остальных случаях — 50% стоимости оборудования, он возвращается при возврате исправной и чистой техники.</li><li>Получение: бесплатно через постамат 24/7 у ${escapeHtml(business.offices.map((office) => `м. ${office.metro}`).join(' и '))} по коду или <a href="/delivery">доставкой</a> курьером Яндекс Go по Москве, обычно за 2–4 часа. Сразу проверьте комплект и работоспособность.</li><li>Возврат: в ячейку постамата в любое время суток или курьером Яндекс Go. Продление — напишите менеджеру до окончания срока, он проверит даты и пересчитает стоимость.</li></ol>`,
      `<h2>Сроки и цены</h2><ul><li>Минимальный срок аренды — одни сутки${minOneDayPrice(remoteData) ? `, цены от ${formatPrice(minOneDayPrice(remoteData))} ₽ в сутки` : ''}.</li><li>Пятница–воскресенье у части моделей дороже будней — цена указана в карточке товара.</li><li>От 7 и 30 суток цена за сутки ниже: <a href="/arenda-tehniki-na-mesyac-moskva">тарифы долгой аренды</a>.</li></ul>`,
      `<h2>Когда аренда выгоднее покупки</h2><p>Если техника нужна на один день, выходные, поездку или разовую уборку: JBL PartyBox для праздника, GoPro для отпуска, Karcher Puzzi для дивана, WD5 после ремонта. Аренда на день-два помогает и сравнить модели перед покупкой. Менеджер подскажет, что подходит под задачу: Puzzi не собирает строительную пыль, WD5 не чистит диван, а SC4 не заменяет моющий пылесос.</p>`,
    ],
    '/blog': [
      articles.length ? `<h2>Статьи</h2>${linkList(articles)}` : '',
    ],
    '/arenda-tehniki-na-mesyac-moskva': [
      monthlyPriceTable(remoteData),
      `<p>Долгая аренда выгоднее посуточной: при аренде от 30 суток цена за сутки ниже. Технику берут на ремонт, поездку, сезон съёмок или регулярную уборку. Продление — по согласованию с менеджером.</p>`,
    ],
    ...Object.fromEntries(business.offices.map((office) => [office.slug, [
      `<p>Офис и постамат: Москва, ${escapeHtml(office.streetAddress)}, рядом с м. ${escapeHtml(office.metro)} (район ${escapeHtml(office.district)}). Технику можно забрать и вернуть 24/7 по коду после подтверждения брони. Районы рядом: ${escapeHtml(office.nearby.join(', '))}.</p>`,
      office.yandexMaps?.ratingValue ? `<p>Рейтинг на Яндекс Картах: ${escapeHtml(String(office.yandexMaps.ratingValue).replace('.', ','))} из 5, ${escapeHtml(office.yandexMaps.reviewCount)} отзывов — <a href="${escapeHtml(office.yandexMaps.url)}">смотреть на Яндекс Картах</a>.</p>` : '',
      priceOverviewTable(remoteData, `Техника в аренду у м. ${office.metro}: цены`),
      `<p>Наличие конкретной модели в этой точке на ваши даты подтверждает менеджер. Второй постамат: ${linkList(business.offices.filter((other) => other.id !== office.id).map((other) => ({ href: other.slug, label: `м. ${other.metro}, ${other.streetAddress}` })))}</p>`,
    ]])),
    '/about': [
      brandDefinition(remoteData),
      brandFactsSection(remoteData),
      `<h2>Категории оборудования</h2><ul><li><a href="/arenda-gopro-moskva">Камеры</a>: экшн-камеры GoPro 13, Insta360 X5 и DJI Osmo Pocket 3 для поездок, спорта и влогов</li><li><a href="/arenda-pylesosov-moskva">Клининговое оборудование</a>: Karcher WD5 после ремонта, Puzzi для диванов и ковров, пароочиститель SC4 для кухни и плитки</li><li><a href="/arenda-audiooborudovaniya-moskva">Аудиооборудование</a>: колонки JBL PartyBox 320 и 710, беспроводные микрофоны DJI Mic 2</li></ul>`,
      `<p>Статьи и гайды в <a href="/blog">блоге</a> готовит Максим Алхимов из команды ВозьмиМеня.</p>`,
      `<h2>Юридическая информация</h2><p>Сервис работает как ${escapeHtml(legal.legalName)}, ИНН ${escapeHtml(legal.inn)}, ОГРНИП ${escapeHtml(legal.ogrnip)}. Аренда оформляется по <a href="/offer">публичной оферте</a> и <a href="/rental-agreement">договору аренды</a>; полные <a href="/requisites">реквизиты</a>.</p>`,
    ],
    '/requisites': [
      `<h2>Реквизиты ${escapeHtml(legal.shortName)}</h2>${legalDetailsList()}`,
      `<p>Документы: <a href="/offer">публичная оферта</a>, <a href="/rental-agreement">договор аренды</a>, <a href="/return-policy">возврат и отказ от услуги</a>.</p>`,
    ],
    '/offer': offerSections(),
    // Форма брони рисуется только React: в статике — что можно забронировать и как проходит бронь.
    '/booking': [
      `<h2>Что можно забронировать</h2>${linkList([...remoteData.equipmentBySlug.values()]
        .filter((item) => getOneDayPrice(item) > 0)
        .map((item) => ({ href: `/booking?equipment=${encodeURIComponent(item.slug)}`, label: `${item.name} — ${formatPrice(getOneDayPrice(item))} ₽ за сутки` })))}`,
      `<h2>Как оформить бронь</h2><ol><li>Выберите технику, даты и время получения и возврата.</li><li>Укажите способ получения: постамат 24/7 у м. Волжская или м. Динамо, либо доставка по Москве.</li><li>Оставьте имя и телефон и отправьте бронь — менеджер подтвердит выдачу.</li></ol>`,
    ],
    '/sitemap': [
      `<h2>Оборудование</h2>${linkList(productLinks(remoteData, () => true, 1000))}`,
      articles.length ? `<h2>Статьи блога</h2>${linkList(articles)}` : '',
    ],
  }

  return pageShell(meta.h1 || meta.title, meta.description, [
    ...(routeSections[route] || []),
    ...topicLinkSections(route, remoteData),
    faqSection(faqContent[route]),
  ])
}

// H1 статической версии совпадает с H1 React-страницы, чтобы боты без JS и с JS видели один заголовок.
function minOneDayPrice(remoteData) {
  const prices = [...remoteData.equipmentBySlug.values()].map(getOneDayPrice).filter((price) => price > 0)
  return prices.length ? Math.min(...prices) : null
}

// Короткое определение сервиса: самодостаточный абзац, который удобно цитировать ответам AI-поиска.
function brandDefinition(remoteData) {
  const minPrice = minOneDayPrice(remoteData)
  const priceText = minPrice ? `от ${formatPrice(minPrice)} ₽ в сутки` : business.priceRange
  const metros = business.offices.map((office) => `м. ${office.metro}`).join(' и ')
  return `<p data-static-definition="true">${escapeHtml(`${business.name} — сервис краткосрочной аренды техники в Москве: колонки JBL PartyBox, экшн-камеры GoPro, Insta360 и DJI, моющие и строительные пылесосы Karcher, пароочистители и микрофоны. Аренда ${priceText}, выдача и возврат через постамат 24/7 у ${metros} или доставка курьером по Москве за 2–4 часа, круглосуточно.`)}</p>`
}

function brandFactsSection(remoteData) {
  const minPrice = minOneDayPrice(remoteData)
  const ratings = business.offices
    .filter((office) => office.yandexMaps?.ratingValue && office.yandexMaps?.reviewCount)
    .map((office) => `<li>Рейтинг на Яндекс Картах (м. ${escapeHtml(office.metro)}): ${escapeHtml(String(office.yandexMaps.ratingValue).replace('.', ','))} из 5, ${escapeHtml(office.yandexMaps.reviewCount)} отзывов — <a href="${escapeHtml(office.yandexMaps.url)}">отзывы на Яндекс Картах</a></li>`)
  const facts = [
    minPrice ? `<li>Цены: от ${escapeHtml(formatPrice(minPrice))} ₽ в сутки, при аренде от 30 суток цена за сутки ниже — <a href="/arenda-tehniki-na-mesyac-moskva">тарифы на месяц</a></li>` : '',
    `<li>Более 8 лет на рынке и более 5000 клиентов</li>`,
    `<li>Самовывоз: ${business.offices.length} постамата 24/7 — ${business.offices.map((office) => `<a href="${escapeHtml(office.slug)}">м. ${escapeHtml(office.metro)}, ${escapeHtml(office.streetAddress)}</a>`).join('; ')}</li>`,
    `<li>Доставка по Москве курьером за 2–4 часа, круглосуточно — <a href="/delivery">условия доставки</a></li>`,
    `<li>Залог не нужен при постоянной регистрации в Москве или Московской области — <a href="/faq">условия аренды</a></li>`,
    `<li>Поддержка 24/7: <a href="tel:${escapeHtml(business.telephone)}">${escapeHtml(business.telephoneLabel)}</a>, Telegram <a href="https://t.me/VozmiMenyaRent">@VozmiMenyaRent</a></li>`,
    ...ratings,
  ].filter(Boolean)
  return `<section aria-label="Коротко о сервисе"><h2>Коротко о сервисе</h2><ul>${facts.join('')}</ul></section>`
}

// Сводная таблица цен по всему каталогу: модель, 1 сутки, долгая аренда.
function priceOverviewTable(remoteData, heading = 'Цены на аренду техники') {
  const rows = [...remoteData.equipmentBySlug.values()]
    .map((item) => ({ item, oneDay: getOneDayPrice(item), longTerm: getLongTermDailyPrice(item) }))
    .filter((row) => row.oneDay > 0)
    .sort((a, b) => String(a.item.category || '').localeCompare(String(b.item.category || ''), 'ru') || a.oneDay - b.oneDay)
  if (!rows.length) return ''
  const body = rows.map(({ item, oneDay, longTerm }) => (
    `<tr><td><a href="${escapeHtml(equipmentRoute(item))}">${escapeHtml(item.name)}</a></td><td>${escapeHtml(item.category || '')}</td><td>${escapeHtml(formatPrice(oneDay))} ₽</td><td>${longTerm ? `от ${escapeHtml(formatPrice(longTerm.dailyPrice))} ₽ (от ${longTerm.days} суток)` : '—'}</td></tr>`
  )).join('')
  return `<h2>${escapeHtml(heading)}</h2><table><thead><tr><th>Модель</th><th>Категория</th><th>1 сутки</th><th>Долгая аренда, за сутки</th></tr></thead><tbody>${body}</tbody></table>`
}

function legalInlineHtml(text) {
  const match = String(text).match(/^\*\*(.+?)\*\*\s*(.*)$/)
  return match ? `<strong>${escapeHtml(match[1])}</strong> ${escapeHtml(match[2])}` : escapeHtml(text)
}

function legalDetailsList() {
  return `<dl>${legal.requisites.map((row) => `<dt>${escapeHtml(row.label)}</dt><dd>${escapeHtml(row.value)}</dd>`).join('')}</dl>`
}

function offerSections() {
  return [
    `<p>${escapeHtml(legal.offer.intro)}</p>`,
    ...legal.offer.sections.map((section) => [
      `<h2>${escapeHtml(section.title)}</h2>`,
      ...(section.paragraphs || []).map((paragraph) => `<p>${legalInlineHtml(paragraph)}</p>`),
      section.items?.length ? `<ul>${section.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '',
    ].join('')),
    `<h2>10. Возврат и отказ от услуги</h2><p>Порядок отказа от бронирования, возврата оборудования и возврата товара при дистанционной покупке опубликован на странице <a href="/return-policy">«Возврат и отказ от услуги»</a>.</p>`,
    `<h2>11. Реквизиты и контакты</h2>${legalDetailsList()}`,
    `<p>${escapeHtml(legal.offer.edition)}</p>`,
  ]
}

// Данные статьи или товара, уже полученные при сборке: React берёт их как стартовые
// (client/src/lib/staticData.ts) и не показывает спиннер до ответа API.
function buildStaticDataScript(route, remoteData) {
  let payload = null
  if (route.startsWith('/blog/')) {
    const article = remoteData.articleBySlug.get(route.split('/').filter(Boolean)[1])
    if (article?.content) payload = { route, article }
  } else if (route.startsWith('/equipment/')) {
    const equipment = findEquipmentByIdentifier(remoteData, route.split('/').filter(Boolean)[1])
    if (equipment) payload = { route, equipment }
  }
  if (!payload) return ''
  const json = JSON.stringify(payload).replace(/</g, '\\u003c')
  return `<script type="application/json" id="__STATIC_DATA__">${json}</script>`
}

function renderRouteHtml(indexHtml, route, remoteData) {
  const meta = enrichSeoMeta(route, getSeoMeta(route, remoteData), remoteData)
  const cleaned = cleanManagedSeoTags(indexHtml)
  const preload = lcpPreloadTag(route, remoteData)
  const tags = `${buildSeoTags(route, meta)}${preload ? `\n${preload}` : ''}`
  const staticBody = buildStaticRouteBody(route, meta, remoteData)
  const staticData = buildStaticDataScript(route, remoteData)
  const withStaticRoot = cleaned.replace(/<div id="root"><\/div>/i, `<div id="root">\n${staticBody}\n    </div>${staticData ? `\n    ${staticData}` : ''}`)

  return withStaticRoot.replace(/\s*<\/head>/i, `\n${tags}\n  </head>`)
}

function xmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function sitemapMeta(route) {
  if (route === '/') return { changefreq: 'daily', priority: '1.0' }
  if (route === '/arenda-pylesosov-moskva' || route === '/arenda-gopro-moskva' || route === '/arenda-audiooborudovaniya-moskva') {
    return { changefreq: 'weekly', priority: '0.9' }
  }
  if (route.startsWith('/arenda-')) return { changefreq: 'weekly', priority: '0.8' }
  if (route === '/blog') return { changefreq: 'weekly', priority: '0.8' }
  if (route.startsWith('/blog/')) return { changefreq: 'monthly', priority: '0.7' }
  if (route.startsWith('/equipment/')) return { changefreq: 'weekly', priority: '0.7' }
  if (['/privacy', '/return-policy', '/cookies', '/terms', '/offer', '/rental-agreement', '/requisites'].includes(route)) {
    return { changefreq: 'yearly', priority: '0.3' }
  }
  return { changefreq: 'monthly', priority: '0.7' }
}

function toDateOnly(value) {
  if (!value) return null
  const date = new Date(String(value).replace(' ', 'T'))
  return Number.isNaN(date.getTime()) ? null : date.toISOString().split('T')[0]
}

function latestDate(...values) {
  return values.filter(Boolean).sort().pop() || null
}

async function gitLastModified(filePaths) {
  try {
    const { stdout: shallow } = await execFileAsync('git', ['rev-parse', '--is-shallow-repository'], { cwd: clientDir })
    if (shallow.trim() === 'true') return null
    const { stdout } = await execFileAsync('git', ['log', '-1', '--format=%cs', '--', ...filePaths], { cwd: clientDir })
    return stdout.trim() || null
  } catch {
    return null
  }
}

// Маршрут -> файл страницы по lazy-импортам и <Route> в App.tsx.
async function getRouteSourceFiles() {
  const app = await fs.readFile(path.join(clientDir, 'src/App.tsx'), 'utf8')
  const components = new Map(
    [...app.matchAll(/const (\w+) = lazy\(\(\) => import\('\.\/(pages\/[^']+)'\)\)/g)]
      .map(([, name, file]) => [name, `src/${file}.tsx`]),
  )
  const routes = new Map()
  for (const [, routePath, name] of app.matchAll(/<Route path="([^"]+)" element=\{<(\w+)[^>]*\/>\}/g)) {
    if (components.has(name) && !routes.has(routePath)) routes.set(routePath, components.get(name))
  }
  return routes
}

async function routeLastmod(route, remoteData, routeSourceFiles) {
  if (route.startsWith('/equipment/')) {
    const identifier = route.split('/').filter(Boolean)[1]
    const item = findEquipmentByIdentifier(remoteData, identifier)
    return toDateOnly(item?.updatedAt || item?.updated_at || item?.createdAt || item?.created_at)
  }

  if (route.startsWith('/blog/')) {
    const article = remoteData.articleBySlug.get(route.split('/').filter(Boolean)[1])
    return toDateOnly(article?.updated_at || article?.created_at)
  }

  const sourceFile = routeSourceFiles.get(route)
  const pageDate = sourceFile ? await gitLastModified([sourceFile]) : null

  if (route === '/') {
    const equipmentDates = [...remoteData.equipmentById.values()].map((item) => toDateOnly(item.updatedAt || item.updated_at))
    return latestDate(pageDate, ...equipmentDates)
  }

  if (route === '/blog') {
    const articleDates = [...remoteData.articleBySlug.values()].map((article) => toDateOnly(article.updated_at || article.created_at))
    return latestDate(pageDate, ...articleDates)
  }

  return pageDate
}

async function writeDistSitemap(routes, remoteData) {
  const routeSourceFiles = await getRouteSourceFiles()
  const sitemapRoutes = []
  const seenLocs = new Set()

  for (const route of routes) {
    if (route === '/equipment') continue
    const meta = getSeoMeta(route, remoteData)
    if (String(meta.robots || '').toLowerCase().includes('noindex')) continue

    const loc = routeCanonical(meta, route)
    if (seenLocs.has(loc)) continue
    seenLocs.add(loc)
    sitemapRoutes.push({ route, loc, lastmod: await routeLastmod(route, remoteData, routeSourceFiles) })
  }

  const urls = sitemapRoutes.map(({ route, loc, lastmod }) => {
    const { changefreq, priority } = sitemapMeta(route)
    return `  <url>
    <loc>${xmlEscape(loc)}</loc>${lastmod ? `
    <lastmod>${lastmod}</lastmod>` : ''}
    <changefreq>${changefreq}</changefreq>
    <priority>${priority}</priority>
  </url>`
  })

  await fs.writeFile(
    distSitemapPath,
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n\n${urls.join('\n\n')}\n\n</urlset>\n`,
    'utf8',
  )
}

const AI_PRICES_MARKER = '<!-- generated:prices -->'

function buildPriceList(remoteData) {
  return [...remoteData.equipmentBySlug.values()]
    .map((item) => {
      const pricing = normalizePricing(item.pricing)
      const oneDay = getOneDayPrice(item)
      const longTerm = getLongTermDailyPrice(item)
      const weekendDay = Number(pricing.weekendDay) || 0
      return {
        name: item.name,
        category: item.category,
        url: `${SITE_ORIGIN}${equipmentRoute(item)}`,
        bookingUrl: `${SITE_ORIGIN}/booking?equipment=${encodeURIComponent(item.slug)}`,
        pricePerDayRub: oneDay,
        weekendPricePerDayRub: weekendDay > oneDay ? weekendDay : undefined,
        longTerm: longTerm ? { pricePerDayRub: longTerm.dailyPrice, minDays: longTerm.days } : undefined,
      }
    })
    .filter((item) => item.pricePerDayRub > 0)
}

function formatPriceListMarkdown(priceList, generatedAt) {
  const byCategory = new Map()
  for (const item of priceList) {
    if (!byCategory.has(item.category)) byCategory.set(item.category, [])
    byCategory.get(item.category).push(item)
  }

  const lines = [
    `## Current rental prices (live catalog, ${generatedAt})`,
    '',
    'Prices are per 24 hours in RUB. Availability for specific dates and office is confirmed by a manager after a booking request; cite the product page for the latest price.',
    '',
  ]
  for (const [category, items] of byCategory) {
    lines.push(`### ${category}`, '')
    for (const item of items) {
      lines.push(`- [${item.name}](${item.url}): ${formatPrice(item.pricePerDayRub)} ₽ for a 1-day rental${item.weekendPricePerDayRub ? ' (Mon–Thu)' : ''}.`)
      if (item.weekendPricePerDayRub) lines.push(`  - Fri–Sun: ${formatPrice(item.weekendPricePerDayRub)} ₽ for a 1-day rental.`)
      if (item.longTerm) lines.push(`  - Long-term: ${formatPrice(item.longTerm.pricePerDayRub)} ₽ per day for rentals of ${item.longTerm.minDays} days or longer.`)
      lines.push(`  - Booking: ${item.bookingUrl}`)
    }
    lines.push('')
  }
  return lines.join('\n').trimEnd()
}

// Подставляет актуальный прайс из API в AI-файлы dist/ вместо маркера из public/.
// Без данных каталога маркер просто убирается: устаревшие цены хуже, чем их отсутствие.
async function writeAiPriceFiles(remoteData) {
  const priceList = buildPriceList(remoteData)
  const generatedAt = new Date().toISOString().split('T')[0]
  const markdown = priceList.length ? formatPriceListMarkdown(priceList, generatedAt) : ''

  for (const fileName of ['llms.txt', 'llms-full.txt']) {
    const filePath = path.join(distDir, fileName)
    const content = await fs.readFile(filePath, 'utf8').catch(() => null)
    if (content === null || !content.includes(AI_PRICES_MARKER)) continue
    await fs.writeFile(filePath, content.replace(AI_PRICES_MARKER, markdown).replace(/\n{3,}/g, '\n\n'), 'utf8')
  }

  const summaryPath = path.join(distDir, 'ai-summary.json')
  const summaryRaw = await fs.readFile(summaryPath, 'utf8').catch(() => null)
  if (summaryRaw && priceList.length) {
    const summary = JSON.parse(summaryRaw)
    summary.pricesGeneratedAt = generatedAt
    summary.priceList = priceList
    await fs.writeFile(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8')
  }

  return priceList.length
}

function renderRedirectHtml(target) {
  const url = `${SITE_ORIGIN}${target}`
  return `<!DOCTYPE html>
<html lang="ru">
  <head>
    <meta charset="utf-8">
    <title>Страница переехала — ВозьмиМеня</title>
    <link rel="canonical" href="${escapeHtml(url)}">
    <meta http-equiv="refresh" content="0; url=${escapeHtml(url)}">
    <script>location.replace(${JSON.stringify(target)} + location.search + location.hash)</script>
  </head>
  <body>
    <p>Страница переехала: <a href="${escapeHtml(url)}">${escapeHtml(url)}</a></p>
  </body>
</html>
`
}

async function writeRedirectPages() {
  const entries = Object.entries(redirects)
  await Promise.all(entries.map(async ([from, to]) => {
    const html = renderRedirectHtml(to)
    for (const outputPath of [routeIndexOutputPath(from), routeHtmlOutputPath(from)]) {
      await fs.mkdir(path.dirname(outputPath), { recursive: true })
      await fs.writeFile(outputPath, html, 'utf8')
    }
  }))
  return entries.length
}

async function main() {
  const indexHtml = await fs.readFile(distIndexPath, 'utf8')
  const remoteData = await loadRemoteSeoData()
  await refreshYandexRatings()
  const routes = await getRoutesFromSitemap(remoteData)

  await Promise.all(
    routes.map(async (route) => {
      const indexOutputPath = routeIndexOutputPath(route)
      const routeHtml = renderRouteHtml(indexHtml, route, remoteData)

      await fs.mkdir(path.dirname(indexOutputPath), { recursive: true })
      await fs.writeFile(indexOutputPath, routeHtml, 'utf8')

      if (route !== '/') {
        const htmlOutputPath = routeHtmlOutputPath(route)
        await fs.mkdir(path.dirname(htmlOutputPath), { recursive: true })
        await fs.writeFile(htmlOutputPath, routeHtml, 'utf8')
      }
    }),
  )

  await Promise.all(
    getLegacyEquipmentRoutes(remoteData).map(async (route) => {
      const item = findEquipmentByIdentifier(remoteData, route.split('/').at(-1))
      const routeHtml = renderRedirectHtml(equipmentRoute(item))
      const indexOutputPath = routeIndexOutputPath(route)
      const htmlOutputPath = routeHtmlOutputPath(route)

      await fs.mkdir(path.dirname(indexOutputPath), { recursive: true })
      await fs.writeFile(indexOutputPath, routeHtml, 'utf8')
      await fs.writeFile(htmlOutputPath, routeHtml, 'utf8')
    }),
  )

  await fs.writeFile(distIndexPath, renderRouteHtml(indexHtml, '/', remoteData), 'utf8')
  await writeDistSitemap(routes, remoteData)
  const pricedItems = await writeAiPriceFiles(remoteData)
  const redirectCount = await writeRedirectPages()

  console.log(`AI price list generated: ${pricedItems} items`)
  console.log(`Static route entrypoints generated: ${routes.length} routes, ${routes.length * 2 - 1} files`)
  console.log(`Redirect pages generated: ${redirectCount}`)
  console.log(`Legacy equipment aliases generated: ${getLegacyEquipmentRoutes(remoteData).length} routes`)
  console.log(`Static SEO sitemap generated: ${routes.filter((route) => {
    if (route === '/equipment') return false
    const meta = getSeoMeta(route, remoteData)
    return !String(meta.robots || '').toLowerCase().includes('noindex')
  }).length} URLs`)
}

main().catch((error) => {
  console.error('Static route entrypoint generation failed:', error)
  process.exit(1)
})
