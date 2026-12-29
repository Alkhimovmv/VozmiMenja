import { useState, useEffect } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useEquipment, useEquipmentStats, useCategoryCounts } from '../hooks/useEquipment'
import { articleQueries } from '../query/articleQueries'
import EquipmentGrid from '../components/equipment/EquipmentGrid'
import HowItWorks from '../components/HowItWorks'
import Testimonials from '../components/Testimonials'
import SEO from '../components/SEO'
import { ChevronLeft, ChevronRight, Phone, Shield, Truck, Clock, Sparkles, Search, X, MapPin, Mail, SprayCan } from 'lucide-react'
import { trackEvent } from '../lib/analytics'
import { CONTACT_PHONE, CONTACT_PHONE_LABEL, getTelegramUrl } from '../lib/contactLinks'
import seoMeta from '../content/seoMeta.json'

// Конфиг стилей по ключу категории из БД (без переименований — label берём с бэка)
const CAT_CONFIG: Record<string, { gradient: string; iconBg: string; blobColor: string }> = {
  'Пылесосы, уборка и клининг': { gradient: 'from-blue-100 to-blue-200',     iconBg: 'bg-blue-500',   blobColor: 'rgba(147,197,253,0.7)' },
  'Камеры':                      { gradient: 'from-slate-100 to-slate-200',   iconBg: 'bg-slate-700',  blobColor: 'rgba(148,163,184,0.5)' },
  'Аудиооборудование':           { gradient: 'from-sky-100 to-blue-200',      iconBg: 'bg-sky-600',    blobColor: 'rgba(125,211,252,0.6)' },
}

// Иконки SVG для категорий
const CAT_ICONS: Record<string, JSX.Element> = {
  'Пылесосы, уборка и клининг': <SprayCan className="w-5 h-5 text-white" strokeWidth={2} />,
  'Камеры': (
    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0zM18.75 10.5h.008v.008h-.008V10.5z" />
    </svg>
  ),
  'Аудиооборудование': (
    <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 9l10.5-3m0 6.553v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 11-.99-3.467l2.31-.66a2.25 2.25 0 001.632-2.163zm0 0V2.25L9 5.25v10.303m0 0v3.75a2.25 2.25 0 01-1.632 2.163l-1.32.377a1.803 1.803 0 01-.99-3.467l2.31-.66A2.25 2.25 0 009 15.553z" />
    </svg>
  ),
}

const FALLBACK_STYLES = [
  { gradient: 'from-amber-50 via-amber-100 to-orange-100', iconBg: 'bg-amber-500' },
  { gradient: 'from-green-50 via-green-100 to-emerald-100', iconBg: 'bg-green-500' },
  { gradient: 'from-cyan-50 via-cyan-100 to-sky-100', iconBg: 'bg-cyan-500' },
]

const FALLBACK_ICON = (
  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
  </svg>
)

const QUICK_SCENARIOS = [
  {
    eyebrow: 'Уборка',
    title: 'Почистить диван или ковер',
    text: 'Моющие Puzzi для мебели, ковров и салона авто.',
    href: '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva',
    accent: 'from-cyan-100 via-blue-100 to-slate-100',
  },
  {
    eyebrow: 'Ремонт',
    title: 'Убрать строительную пыль',
    text: 'Пылесосы для пыли, мусора и уборки после работ.',
    href: '/arenda-stroitelnogo-pylesosa-posle-remonta-moskva',
    accent: 'from-amber-100 via-orange-100 to-stone-100',
  },
  {
    eyebrow: 'Съемка',
    title: 'Снять поездку или влог',
    text: 'GoPro, DJI Osmo Pocket и Insta360 под формат видео.',
    href: '/arenda-gopro-moskva',
    accent: 'from-rose-100 via-pink-100 to-sky-100',
  },
  {
    eyebrow: 'Звук',
    title: 'Колонка для вечеринки',
    text: 'JBL PartyBox для дома, дачи и небольших мероприятий.',
    href: '/arenda-kolonki-dlya-vecherinki-moskva',
    accent: 'from-lime-100 via-emerald-100 to-teal-100',
  },
]

const CORE_CATEGORY_LINKS = [
  {
    title: 'Колонки JBL PartyBox',
    text: 'Для квартиры, дачи, зала и праздника — поможем выбрать 320 или 710.',
    href: '/arenda-audiooborudovaniya-moskva',
  },
  {
    title: 'Экшн-камеры и камеры для влога',
    text: 'GoPro, Insta360 и DJI Osmo Pocket под поездку, блог или мероприятие.',
    href: '/arenda-gopro-moskva',
  },
  {
    title: 'Пылесосы для ремонта и химчистки',
    text: 'Karcher WD5 и Puzzi: сухая строительная пыль, диваны, ковры и авто.',
    href: '/arenda-pylesosov-moskva',
  },
  {
    title: 'Пароочистители',
    text: 'Для кухни, плитки, швов и финальной уборки без покупки техники.',
    href: '/arenda-paroochistitelya-dlya-kuhni-plitki-vannoy-moskva',
  },
]

const CATEGORY_SEO: Record<string, {
  title: string
  description: string
  canonicalUrl: string
}> = {
  'Камеры': {
    title: 'Аренда камер в Москве — GoPro, Insta360, DJI Osmo',
    description: 'Каталог камер в аренду в Москве: GoPro для экшна, Insta360 для 360-съемки и DJI Osmo Pocket для влога. Подберем комплект и срок.',
    canonicalUrl: 'https://vozmimenya.ru/arenda-gopro-moskva',
  },
  'Пылесосы, уборка и клининг': {
    title: 'Аренда пылесосов и клининговой техники в Москве',
    description: 'Каталог клининговой техники в аренду: строительный WD5, моющие Puzzi и пароочиститель SC4 для ремонта, дивана, ковра, кухни и плитки.',
    canonicalUrl: 'https://vozmimenya.ru/arenda-pylesosov-moskva',
  },
  'Аудиооборудование': {
    title: 'Аренда аудиооборудования в Москве — колонки JBL',
    description: 'Каталог аудиооборудования в аренду в Москве: JBL PartyBox для квартиры, дачи и зала, микрофоны для речи и съемки, подбор комплекта.',
    canonicalUrl: 'https://vozmimenya.ru/arenda-audiooborudovaniya-moskva',
  },
}

export default function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [page, setPage] = useState(1)
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const { data: recentArticles = [] } = useQuery(articleQueries.recent(3))

  useEffect(() => {
    setSearch(searchParams.get('search') || '')
    setCategory(searchParams.get('category') || '')
    setPage(parseInt(searchParams.get('page') || '1', 10))
    if (searchParams.get('category')) {
      setTimeout(() => {
        document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
      }, 100)
    }
  }, [searchParams])

  const { data, isLoading, error } = useEquipment({
    page, limit: 12,
    category: category || undefined,
    search: search || undefined,
  })
  const { data: statsData } = useEquipmentStats()
  const { data: countsData } = useCategoryCounts()
  const counts = countsData?.data || {}

  // Строим список из того, что пришло с бэка; стили берём из модульных констант
  const CATS = Object.entries(counts).map(([key, count], i) => {
    const cfg = CAT_CONFIG[key]
    const fallback = FALLBACK_STYLES[i % FALLBACK_STYLES.length]
    return {
      value: key,
      count,
      label: ({ 'Аудиооборудование': 'Аудио', 'Пылесосы, уборка и клининг': 'Пылесосы и клининг' } as Record<string, string>)[key] ?? key,
      gradient: cfg?.gradient ?? fallback.gradient,
      iconBg: cfg?.iconBg ?? fallback.iconBg,
      blobColor: cfg?.blobColor ?? 'rgba(209,213,219,0.6)',
      icon: CAT_ICONS[key] ?? FALLBACK_ICON,
    }
  })
  const totalPages = data ? Math.ceil(data.total / 12) : 0

  const updateSearchParams = (updates: Record<string, string | number>) => {
    const newParams = new URLSearchParams(searchParams)
    Object.entries(updates).forEach(([key, value]) => {
      if (value) newParams.set(key, value.toString())
      else newParams.delete(key)
    })
    setSearchParams(newParams)
  }

  const handleCategoryChange = (newCategory: string) => {
    updateSearchParams({ category: newCategory, page: '1', search })
    document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })
  }
  const handleSearchChange = (s: string) => updateSearchParams({ search: s, page: '1', category })

  // SEO читает фильтры из URL на первом рендере, а не из состояния, которое заполняется в useEffect:
  // иначе сырой SSR-HTML отдаёт canonical «/» для /?category=… (см. server smoke-seo-config).
  const seoCategory = searchParams.get('category') || ''
  const seoSearch = searchParams.get('search') || ''
  const categorySeo = seoCategory ? CATEGORY_SEO[seoCategory] : undefined
  const seoTitle = categorySeo
    ? categorySeo.title
    : seoCategory
    ? `Аренда ${seoCategory} в Москве — цены, доставка 24/7`
    : seoSearch
    ? `Аренда ${seoSearch} в Москве | ВозьмиМеня`
    : seoMeta['/'].title
  const seoDescription = categorySeo
    ? categorySeo.description
    : seoCategory
    ? `Прокат ${seoCategory} в Москве. Подберем модель под задачу, срок и способ получения. Бронь онлайн или через Telegram.`
    : seoSearch
    ? `Аренда ${seoSearch} в Москве. Доставка в день заказа, постамат 24/7, без залога при прописке в Москве и МО. Быстрый подбор в Telegram.`
    : seoMeta['/'].description
  const seoUrl = categorySeo?.canonicalUrl || 'https://vozmimenya.ru/'

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <SEO
        title={seoTitle}
        description={seoDescription}
        useRouteMetadata={!categorySeo}
        url={seoUrl}
      />

      {/* ── Mobile Hero ── */}
      <section className="md:hidden pt-4 pb-3">
        <div className="container mx-auto px-4">
        <div className="relative rounded-2xl overflow-hidden p-5 min-h-[180px] flex flex-col justify-between bg-[#0F172A]">
          <div className="absolute inset-0 pointer-events-none opacity-[0.07]"
            style={{ backgroundImage: 'repeating-linear-gradient(135deg, #fff 0px, #fff 1px, transparent 1px, transparent 14px)' }} />
          <div className="absolute top-0 right-0 w-48 h-48 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(37,99,235,0.45) 0%, transparent 70%)', transform: 'translate(30%,-30%)' }} />
          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-200 bg-white/10 border border-white/15 rounded-full px-2.5 py-1 mb-3">
              <span className="w-1.5 h-1.5 rounded-full bg-green-400 inline-block" />
              Доставка 24/7
            </span>
            <p className="text-2xl font-extrabold text-white leading-snug mb-1 font-[Manrope]">
              Техника <span className="text-[#60A5FA]">напрокат</span> в Москве
            </p>
            <p className="text-slate-400 text-xs mb-4">Техника для уборки, камеры, колонки. От 400 ₽/день, постамат 24/7.</p>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/booking?when=today&utm_source=site&utm_medium=home&utm_campaign=urgent-booking"
                onClick={() => trackEvent('booking_click', { source: 'home_mobile_urgent' })}
                className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-5 py-2.5 text-sm font-bold text-white"
              >
                Забронировать на сегодня <ChevronRight className="w-4 h-4" />
              </Link>
              <button
                onClick={() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })}
                className="inline-flex items-center rounded-xl bg-white/10 px-4 py-2.5 text-sm font-bold text-white ring-1 ring-white/15"
              >
                Каталог
              </button>
            </div>
          </div>
        </div>
        </div>
      </section>

      {/* ── Desktop Hero ── */}
      <section className="hidden md:block pt-6 pb-4">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">

            {/* Left: headline card */}
            <div className="relative rounded-3xl p-8 md:p-10 flex flex-col justify-between overflow-hidden min-h-[420px] bg-[#EEF2F9]">
              <div className="absolute inset-0 pointer-events-none opacity-[0.35]"
                style={{ backgroundImage: 'repeating-linear-gradient(135deg, rgba(37,99,235,0.06) 0px, rgba(37,99,235,0.06) 1px, transparent 1px, transparent 16px)' }} />
              <div className="absolute top-0 right-0 w-72 h-72 rounded-full pointer-events-none"
                style={{ background: 'radial-gradient(circle, rgba(37,99,235,0.16) 0%, transparent 70%)', transform: 'translate(30%, -30%)' }} />
              <div className="relative z-10">
                <div className="flex items-center gap-3 mb-6">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600 bg-white/70 border border-white/60 rounded-full px-3 py-1 backdrop-blur-sm">
                    <span className="w-2 h-2 rounded-full bg-green-500 inline-block"></span>
                    Доставка 24/7
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-100/80 border border-amber-200/60 rounded-full px-3 py-1">
                    ★ 5,0 на Яндекс Картах
                  </span>
                </div>
                <h1 className="text-4xl md:text-5xl font-extrabold text-gray-900 leading-tight mb-4">
                  Техника <span className="text-[#2563EB]">напрокат</span>{' '}<br />
                  в Москве — на день,{' '}<br />
                  а не на годы
                </h1>
                <p className="text-gray-500 text-base mb-8 max-w-md">
                  Колонки JBL, экшн-камеры и пылесосы Karcher в аренду по Москве.
                  Привезём за 2–4 часа или заберите из постамата 24/7. Без залога при прописке в Москве и МО.
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <Link
                    to="/booking?when=today&utm_source=site&utm_medium=home&utm_campaign=urgent-booking"
                    onClick={() => trackEvent('booking_click', { source: 'home_desktop_urgent' })}
                    className="btn-pill-primary shadow-lg hover:shadow-blue-200 hover:scale-[1.02] bg-[#2563EB]"
                  >
                    Забронировать на сегодня
                    <span className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center text-sm">›</span>
                  </Link>
                  <a href="#catalog"
                    onClick={(e) => { e.preventDefault(); document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' }) }}
                    className="btn-pill btn-secondary bg-white/70 backdrop-blur-sm">
                    Открыть каталог
                  </a>
                  <a
                    href={getTelegramUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent('telegram_click', { source: 'home_hero' })}
                    className="btn-pill btn-secondary bg-white/70 backdrop-blur-sm"
                  >
                    Написать в Telegram
                  </a>
                </div>
              </div>
              <div className="relative z-10 grid grid-cols-4 gap-3 pt-6 mt-6 border-t border-white/50">
                {[
                  { value: '8', unit: ' лет', label: 'НА РЫНКЕ' },
                  { value: '5K+', unit: '', label: 'КЛИЕНТОВ' },
                  { value: `${statsData?.data?.totalEquipment || '60'}+`, unit: '', label: 'ПОЗИЦИЙ' },
                  { value: '2-4ч', unit: '', label: 'ДОСТАВКА' },
                ].map((s) => (
                  <div key={s.label}>
                    <div className="text-2xl md:text-3xl font-extrabold text-gray-900 leading-none">
                      {s.value}<span className="text-base font-semibold text-gray-500">{s.unit}</span>
                    </div>
                    <div className="text-[10px] text-gray-400 font-semibold tracking-wider mt-1">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right column */}
            <div className="flex flex-col">
              <div className="relative rounded-3xl overflow-hidden flex-1 bg-slate-800 min-h-[300px]">
                <div className="absolute inset-0 bg-gradient-to-br from-slate-700 to-slate-900" />
                <div className="relative z-10 p-8 flex flex-col h-full justify-between">
                  <div>
                    <p className="text-xs text-slate-400 uppercase tracking-widest mb-2">Доставим за 2–4 часа</p>
                    <h3 className="text-white text-2xl md:text-3xl font-bold mb-3 leading-tight">
                      Профессиональное<br />оборудование<br />в аренду
                    </h3>
                    <p className="text-slate-300 text-sm leading-relaxed">
                      Камеры GoPro, колонки JBL, пылесосы Puzzi и пароочистители — всё это можно взять на день или месяц. Доставка по Москве, работаем круглосуточно.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-end justify-between gap-3 mt-6">
                    <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/10 flex items-center justify-center">
                      <Truck className="w-7 h-7 text-[#60A5FA]" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Link to="/kak-prohodit-arenda-tehniki" className="btn border border-white/20 bg-white/10 text-white hover:bg-white/20" style={{ padding: '10px 16px', fontSize: '14px', borderRadius: '12px' }}>
                        Как проходит аренда
                      </Link>
                      <button
                        onClick={() => document.getElementById('catalog')?.scrollIntoView({ behavior: 'smooth' })}
                        className="btn-primary"
                        style={{ padding: '10px 20px', fontSize: '14px', borderRadius: '12px' }}>
                        В каталог <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="container mx-auto px-4 py-2">
        <Link
          to="/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva"
          className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-blue-50 px-4 py-2 text-sm font-bold text-[#1D4ED8] hover:bg-blue-100"
        >
          <SprayCan className="h-4 w-4 shrink-0" aria-hidden="true" />
          Аренда моющего пылесоса Karcher Puzzi
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </div>

      {/* ── Trust Ribbon ── */}
      <section className="py-3">
        <div className="container mx-auto px-4">
          <div className="rounded-2xl bg-slate-900 px-6 py-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { icon: Shield, label: 'Заменим неисправную', sub: 'Проверка и дезинфекция перед выдачей' },
                { icon: Truck, label: 'Доставка 2–4 часа', sub: 'Курьер привозит и забирает' },
                { icon: Clock, label: 'Без скрытых наценок', sub: 'Прозрачное ценообразование' },
                { icon: Sparkles, label: 'Без залога', sub: 'При прописке в Москве и МО' },
              ].map(({ icon: Icon, label, sub }) => (
                <div key={label} className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#2563EB]/20 flex items-center justify-center flex-shrink-0">
                    <Icon className="w-4 h-4 text-[#60A5FA]" />
                  </div>
                  <div>
                    <div className="text-white text-sm font-semibold leading-tight">{label}</div>
                    <div className="text-slate-400 text-xs">{sub}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-5 md:py-8">
        <div className="container mx-auto px-4">
          <div className="rounded-[28px] bg-white border border-gray-100 p-4 md:p-6 shadow-sm">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 mb-5">
              <div>
                <p className="text-xs font-bold text-[#2563EB] uppercase tracking-widest mb-2">Быстрый выбор</p>
                <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 leading-tight">
                  Начните не с техники, а с задачи
                </h2>
              </div>
              <p className="text-sm text-gray-500 max-w-md">
                Четыре частых сценария ведут сразу к подходящим посадочным страницам, товарам и заявке.
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {QUICK_SCENARIOS.map((item) => (
                <Link
                  key={item.title}
                  to={item.href}
                  className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br ${item.accent} p-5 min-h-[170px] flex flex-col justify-between border border-white hover:-translate-y-0.5 hover:shadow-lg transition-all`}
                >
                  <div className="absolute -right-8 -top-8 w-24 h-24 rounded-full bg-white/40 blur-xl" />
                  <div className="relative">
                    <span className="inline-flex rounded-full bg-white/75 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-gray-600">
                      {item.eyebrow}
                    </span>
                    <h3 className="mt-4 text-lg font-extrabold text-gray-900 leading-snug">{item.title}</h3>
                    <p className="mt-2 text-sm text-gray-600 leading-relaxed">{item.text}</p>
                  </div>
                  <span className="relative mt-5 inline-flex items-center gap-1 text-sm font-bold text-gray-900 group-hover:gap-2 transition-all">
                    Подобрать <ChevronRight className="w-4 h-4" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="py-5 md:py-8">
        <div className="container mx-auto px-4">
          <div className="rounded-[28px] border border-blue-100 bg-gradient-to-br from-white to-blue-50 p-4 md:p-6">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 mb-5">
              <div>
                <p className="text-xs font-bold text-[#2563EB] uppercase tracking-widest mb-2">Основные направления</p>
                <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900 leading-tight">
                  Самое частое берут здесь
                </h2>
              </div>
              <p className="text-sm text-gray-500 max-w-lg">
                Если не знаете модель — выбирайте задачу. Менеджер уточнит детали и предложит комплект.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              {CORE_CATEGORY_LINKS.map((item) => (
                <Link
                  key={item.title}
                  to={item.href}
                  className="rounded-2xl border border-white bg-white/80 p-4 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
                >
                  <h3 className="text-sm font-bold text-gray-950">{item.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-gray-500">{item.text}</p>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-[#2563EB]">
                    Смотреть <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Categories ── */}
      <section className="py-5 md:py-8">
        <div className="container mx-auto px-4">
          <div className="flex items-center justify-between mb-4 md:mb-6">
            <h2 className="text-lg md:text-3xl font-bold text-gray-900">
              <span className="md:hidden">Категории</span>
              <span className="hidden md:inline">Что возьмём <span className="text-[#2563EB]">сегодня</span>?</span>
            </h2>
            <button
              onClick={() => handleCategoryChange('')}
              className="text-sm text-[#2563EB] font-semibold flex items-center gap-0.5"
            >
              Все <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile: compact grid */}
          <div className="grid grid-cols-3 gap-2.5 md:hidden">
            {CATS.map((cat) => {
              const isActive = category === cat.value
              return (
                <button
                  key={cat.value}
                  onClick={() => handleCategoryChange(cat.value)}
                  className={`relative bg-gradient-to-br ${cat.gradient} rounded-2xl p-3 text-left overflow-hidden flex flex-col gap-2 active:scale-[0.97] transition-transform ${
                    isActive ? 'ring-2 ring-[#2563EB]' : ''
                  }`}
                >
                  <div className="absolute -bottom-3 -right-3 w-16 h-16 rounded-full blur-xl pointer-events-none" style={{ background: cat.blobColor }} />
                  <div className={`w-9 h-9 ${cat.iconBg} rounded-xl flex items-center justify-center`}>
                    <div className="scale-75">{cat.icon}</div>
                  </div>
                  <div>
                    <div className="font-bold text-gray-900 text-xs leading-tight line-clamp-2">{cat.label}</div>
                    <div className="text-[10px] text-gray-500 mt-0.5">{cat.count} поз.</div>
                  </div>
                </button>
              )
            })}
          </div>

          {/* Desktop: large cards */}
          <div className="hidden md:grid grid-cols-3 gap-4">
            {CATS.map((cat) => {
              const isActive = category === cat.value
              return (
                <button
                  key={cat.value}
                  onClick={() => handleCategoryChange(cat.value)}
                  className={`relative bg-gradient-to-br ${cat.gradient} rounded-2xl p-6 text-left transition-all duration-200 hover:shadow-lg hover:scale-[1.02] group overflow-hidden min-h-[160px] flex flex-col justify-between ${
                    isActive ? 'ring-2 ring-[#2563EB] shadow-md' : ''
                  }`}
                >
                  <div className="absolute -bottom-6 -right-6 w-36 h-36 rounded-full blur-2xl pointer-events-none" style={{ background: cat.blobColor }} />
                  <div className="absolute -top-4 right-8 w-20 h-20 rounded-full blur-xl pointer-events-none" style={{ background: cat.blobColor, opacity: 0.7 }} />
                  <div>
                    <div className={`w-12 h-12 ${cat.iconBg} rounded-2xl flex items-center justify-center mb-5 shadow-sm`}>
                      {cat.icon}
                    </div>
                    <div className="font-bold text-gray-900 text-xl leading-tight">{cat.label}</div>
                    <div className="text-sm text-gray-500 mt-1">{cat.count} позиций</div>
                  </div>
                  <div className="flex justify-end mt-4">
                    <span className="text-sm font-semibold text-gray-600 group-hover:text-gray-900 group-hover:translate-x-0.5 transition-all flex items-center gap-0.5">
                      Смотреть <ChevronRight className="w-4 h-4" />
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
          <Link
            to="/arenda-audiooborudovaniya-moskva"
            className="mt-4 inline-flex min-h-11 items-center gap-1 rounded-xl border border-blue-100 bg-blue-50 px-4 text-sm font-bold text-blue-800 hover:bg-blue-100"
          >
            Аренда колонок JBL
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>

      {/* ── Catalog ── */}
      <section id="catalog" className="py-4">
        <div className="container mx-auto px-4">
          {/* Mobile: search full width, then chips wrap */}
          <div className="md:hidden mb-4">
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                type="text"
                name="search"
                aria-label="Поиск по каталогу"
                placeholder="Поиск..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 bg-white border border-gray-200 rounded-full text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-colors"
              />
              {search && (
                <button
                  onClick={() => handleSearchChange('')}
                  aria-label="Очистить поиск"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button onClick={() => handleCategoryChange('')} className={`chip ${category === '' ? 'chip-active' : ''}`}>Все</button>
              {CATS.map((cat) => (
                <button key={cat.value} onClick={() => handleCategoryChange(cat.value)} className={`chip ${category === cat.value ? 'chip-active' : ''}`}>{cat.label}</button>
              ))}
            </div>
          </div>

          {/* Desktop: chips left, search right (full remaining width) */}
          <div className="hidden md:flex md:items-center md:gap-3 mb-4">
            <div className="flex gap-2 flex-shrink-0">
              <button onClick={() => handleCategoryChange('')} className={`chip ${category === '' ? 'chip-active' : ''}`}>Все</button>
              {CATS.map((cat) => (
                <button key={cat.value} onClick={() => handleCategoryChange(cat.value)} className={`chip ${category === cat.value ? 'chip-active' : ''}`}>{cat.label}</button>
              ))}
            </div>
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
              <input
                type="text"
                name="search"
                aria-label="Поиск по каталогу"
                placeholder="Поиск..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
                className="w-full pl-9 pr-8 py-2.5 bg-white border border-gray-200 rounded-full text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-colors"
              />
              {search && (
                <button
                  onClick={() => handleSearchChange('')}
                  aria-label="Очистить поиск"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 flex items-center justify-center text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {data && (
            <p className="text-sm text-gray-500 mb-2">
              Найдено: {data.total}{search && ` по запросу «${search}»`}{category && ` в категории «${category}»`}
            </p>
          )}

          <EquipmentGrid
            equipment={data?.data || []}
            loading={isLoading}
            error={error?.message || null}
          />

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-8">
              <button
                onClick={() => updateSearchParams({ page: page - 1, search, category })}
                disabled={page === 1}
                className="flex items-center gap-1 px-3 py-2 border border-gray-200 rounded-xl disabled:opacity-40 hover:bg-gray-50 text-sm"
              >
                <ChevronLeft className="w-4 h-4" /> Назад
              </button>
              <div className="flex gap-1">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  let pn: number
                  if (totalPages <= 5) pn = i + 1
                  else if (page <= 3) pn = i + 1
                  else if (page >= totalPages - 2) pn = totalPages - 4 + i
                  else pn = page - 2 + i
                  return (
                    <button
                      key={pn}
                      onClick={() => updateSearchParams({ page: pn, search, category })}
                      className={`w-9 h-9 rounded-xl text-sm font-medium transition-colors ${page === pn ? 'bg-[#2563EB] text-white' : 'border border-gray-200 hover:bg-gray-50 text-gray-700'}`}
                    >
                      {pn}
                    </button>
                  )
                })}
              </div>
              <button
                onClick={() => updateSearchParams({ page: page + 1, search, category })}
                disabled={page === totalPages}
                className="flex items-center gap-1 px-3 py-2 border border-gray-200 rounded-xl disabled:opacity-40 hover:bg-gray-50 text-sm"
              >
                Вперёд <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </section>

      {recentArticles.length > 0 && (
        <section className="py-10 bg-white">
          <div className="container mx-auto px-4">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-bold text-[#2563EB] uppercase tracking-widest mb-2">Гайды по выбору</p>
                <h2 className="text-2xl md:text-3xl font-extrabold text-gray-900">Полезно перед арендой</h2>
              </div>
              <a href="/blog" className="hidden sm:inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB] hover:text-[#1D4ED8]">
                Все статьи <ChevronRight className="w-4 h-4" />
              </a>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {recentArticles.map((article) => (
                <a
                  key={article.id}
                  href={`/blog/${article.slug}`}
                  className="group rounded-2xl border border-gray-100 bg-[#F8FAFC] p-5 hover:bg-white hover:shadow-md transition-all"
                >
                  <span className="inline-block px-2.5 py-1 bg-white text-[#2563EB] text-xs font-semibold rounded-full mb-4 border border-blue-50">
                    {article.category}
                  </span>
                  <h3 className="text-lg font-bold text-gray-900 leading-snug mb-3 group-hover:text-[#2563EB] transition-colors">
                    {article.title}
                  </h3>
                  <p className="text-sm text-gray-500 leading-relaxed line-clamp-3 mb-4">{article.excerpt}</p>
                  <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB]">
                    Читать гид <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </span>
                </a>
              ))}
            </div>

            <a href="/blog" className="mt-5 sm:hidden inline-flex items-center gap-1 text-sm font-semibold text-[#2563EB]">
              Все статьи <ChevronRight className="w-4 h-4" />
            </a>
          </div>
        </section>
      )}

      {/* ── CTA Banner ── */}
      <section className="py-8">
        <div className="container mx-auto px-4">
          <div className="rounded-3xl bg-gradient-to-br from-[#1D4ED8] to-[#0F172A] p-10 md:p-14 text-white grid md:grid-cols-2 gap-8 items-center">
            <div>
              <p className="text-xs font-semibold text-blue-200 uppercase tracking-widest mb-2">Звоним с 9:00 до 22:00, пишем 24/7</p>
              <h2 className="text-3xl md:text-4xl font-extrabold mb-3 leading-tight text-white">
                Подскажем<br />оборудование<br />
                <span className="text-[#60A5FA]">за 5 минут</span>
              </h2>
              <p className="text-blue-100 text-sm mb-6">
                Расскажите задачу — подберём технику, рассчитаем стоимость и привезём в удобное время.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <a href={getTelegramUrl()} target="_blank" rel="noopener noreferrer"
                  onClick={() => trackEvent('telegram_click', { source: 'home_cta' })}
                  className="flex items-center justify-center gap-2 bg-white text-gray-900 font-semibold px-6 py-3 rounded-2xl hover:bg-gray-50 transition-colors">
                  Написать в Telegram
                </a>
                <a href={`tel:${CONTACT_PHONE}`}
                  onClick={() => trackEvent('phone_click', { source: 'home_cta' })}
                  className="flex items-center justify-center gap-2 bg-white/15 border border-white/20 text-white font-semibold px-6 py-3 rounded-2xl hover:bg-white/25 transition-colors">
                  <Phone className="w-4 h-4" />
                  {CONTACT_PHONE_LABEL}
                </a>
              </div>
            </div>
            <div className="hidden md:grid grid-cols-1 gap-3">
              {[
                { icon: MapPin, label: 'ОФИС 1 — М. ВОЛЖСКАЯ', value: 'Волжский бульвар, 51с15' },
                { icon: MapPin, label: 'ОФИС 2 — М. ДИНАМО', value: 'ул. Расковой, 1' },
                { icon: Clock, label: 'ЧАСЫ РАБОТЫ', value: 'Круглосуточно, 24/7' },
                { icon: Mail, label: 'EMAIL', value: 'alkhimovmv@yandex.ru' },
              ].map((item) => (
                <div key={item.label} className="bg-white/10 backdrop-blur-sm rounded-2xl px-5 py-4 flex items-center gap-4 border border-white/10">
                  <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center flex-shrink-0">
                    <item.icon className="w-4 h-4 text-[#60A5FA]" />
                  </div>
                  <div>
                    <div className="text-xs text-blue-200 font-semibold tracking-widest">{item.label}</div>
                    <div className="text-white font-bold text-sm">{item.value}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <HowItWorks />
      <Testimonials />
    </div>
  )
}
