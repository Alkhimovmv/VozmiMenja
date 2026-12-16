import { useEffect } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Helmet } from 'react-helmet-async'
import seoMeta from '../content/seoMeta.json'
import { ArrowRight, Music2, Phone } from 'lucide-react'
import { trackEvent } from '../lib/analytics'
import { karaokeSource, partyKaraokeSource, withBookingJourney } from '../lib/bookingJourney.js'
import { buildAttributedBookingLinks, getLeadContext } from '../lib/leadAttribution'
import { CONTACT_PHONE, CONTACT_PHONE_LABEL } from '../lib/contactLinks'
import { useEquipment } from '../hooks/useEquipment'
import { formatKitPrice, getKitPrices, jblKaraokeKits } from '../lib/jblKaraokeKits'

const pagePath = '/arenda-karaoke-komplekta-moskva'
const pageUrl = `https://vozmimenya.ru${pagePath}`

const faqItems = [
  {
    question: 'Что входит в караоке-комплект?',
    answer: 'В заявку добавляются выбранная колонка JBL PartyBox и комплект из двух беспроводных микрофонов JBL. Комплектность и наличие на даты подтверждает менеджер.',
  },
  {
    question: 'Какую колонку выбрать: PartyBox 320 или 710?',
    answer: 'Для квартиры и небольшой компании обычно достаточно PartyBox 320 с аккумулятором. Для большого зала и танцев подойдёт PartyBox 710, если есть розетка 220 В.',
  },
  {
    question: 'Можно ли оформить колонку и микрофоны одной заявкой?',
    answer: 'Да. Кнопки на этой странице сразу добавляют обе позиции в одну форму бронирования и одну заявку.',
  },
  {
    question: 'Можно ли забрать комплект самостоятельно?',
    answer: 'Можно выбрать самовывоз или доставку. Доступный офис, время и способ получения менеджер подтверждает после проверки брони.',
  },
]

const structuredData = [
  {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Главная', item: 'https://vozmimenya.ru/' },
      { '@type': 'ListItem', position: 2, name: 'Аудиооборудование', item: 'https://vozmimenya.ru/arenda-audiooborudovaniya-moskva' },
      { '@type': 'ListItem', position: 3, name: 'Караоке-комплект', item: pageUrl },
    ],
  },
  {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: { '@type': 'Answer', text: item.answer },
    })),
  },
]

export default function KaraokeKitRentalPage() {
  const { title, description, h1 } = seoMeta[pagePath]
  const [searchParams] = useSearchParams()
  const { hash } = useLocation()
  useEffect(() => {
    if (hash !== '#karaoke-options') return
    const frame = requestAnimationFrame(() => document.getElementById('karaoke-options')?.scrollIntoView())
    return () => cancelAnimationFrame(frame)
  }, [hash])
  const bookingSource = searchParams.get('booking_from') === partyKaraokeSource ? partyKaraokeSource : karaokeSource
  const { data } = useEquipment({ limit: 200 })
  const equipment = data?.data || []
  const microphones = equipment.find((item) => item.slug === 'mikrofony-jbl')
  const attributedKits = buildAttributedBookingLinks(jblKaraokeKits, 'karaoke-kit', getLeadContext(pageUrl))
  const kitOptions = attributedKits.map((kit) => ({
    ...kit,
    prices: getKitPrices(equipment.find((item) => item.slug === kit.equipment[0]), microphones),
  }))

  return (
    <div className="min-h-screen bg-[#F6F7F4] text-slate-950">
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <meta name="keywords" content="аренда караоке Москва, караоке комплект в аренду, аренда JBL с микрофонами, колонка и микрофоны напрокат" />
        <meta name="robots" content="index, follow" />
        <link rel="canonical" href={pageUrl} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:site_name" content="ВозьмиМеня" />
        <meta property="og:locale" content="ru_RU" />
        <script type="application/ld+json">{JSON.stringify(structuredData)}</script>
      </Helmet>

      <section className="relative overflow-hidden bg-[#111827] text-white">
        <div className="absolute inset-0 opacity-30" aria-hidden="true">
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(255,255,255,.1)_1px,transparent_1px),linear-gradient(180deg,rgba(255,255,255,.08)_1px,transparent_1px)] bg-[length:42px_42px]" />
          <div className="absolute -right-16 top-12 h-72 w-72 rounded-full bg-[#FBBF24]/30 blur-3xl" />
        </div>
        <div className="container relative mx-auto px-4 py-12 md:py-20">
          <nav className="mb-8 flex flex-wrap gap-2 text-sm text-slate-300">
            <Link to="/" className="hover:text-white">Главная</Link><span>/</span>
            <Link to="/arenda-audiooborudovaniya-moskva" className="hover:text-white">Аудиооборудование</Link><span>/</span>
            <span className="text-white">Караоке-комплект</span>
          </nav>
          <div className="grid gap-10 lg:grid-cols-[1.05fr_.95fr] lg:items-center">
            <div>
              <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-bold text-[#FBBF24]">
                <Music2 className="h-4 w-4" /> Колонка и два микрофона
              </p>
              <h1 className="max-w-3xl text-4xl font-black leading-tight text-white md:text-6xl">{h1}</h1>
              <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-200">
                В комплект для караоке входят JBL PartyBox 320 или 710 и два беспроводных микрофона JBL. Выберите колонку и забронируйте всё одной заявкой.
              </p>
              <p className="mt-4 text-sm text-slate-300">
                Самовывоз 24/7 через постамат у м. Динамо или Волжская по подтверждённой брони. Доставка по Москве.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-x-4">
                <a
                  href={`tel:${CONTACT_PHONE}`}
                  onClick={() => trackEvent('phone_click', { source: 'landing_karaoke_hero' })}
                  className="inline-flex min-h-11 items-center gap-2 text-sm font-bold text-white hover:underline"
                >
                  <Phone className="h-4 w-4" aria-hidden="true" /> {CONTACT_PHONE_LABEL}
                </a>
                <Link to="/arenda-kolonki-dlya-vecherinki-moskva" className="inline-flex min-h-11 items-center text-sm font-bold text-white hover:underline">
                  Сравнить колонки
                </Link>
              </div>
            </div>
            <section id="karaoke-options" className="grid scroll-mt-24 gap-3" aria-label="Выбрать караоке-комплект">
              {kitOptions.map((kit) => (
                <article key={kit.name} className="rounded-3xl border border-slate-200 bg-white p-5 text-slate-950">
                  <h2 className="text-xl font-black">{kit.speaker} и два микрофона</h2>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{kit.description}</p>
                  {kit.prices && (
                    <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-600">
                      <p>
                        <strong className="text-slate-950">{formatKitPrice.format(kit.prices.oneDay)}</strong> за комплект на 1 сутки{kit.prices.hasWeekendRate ? ' (пн–чт)' : ''}
                      </p>
                      {kit.prices.hasWeekendRate && (
                        <p><strong className="text-slate-950">{formatKitPrice.format(kit.prices.weekend)}</strong> за комплект на 1 сутки (пт–вс)</p>
                      )}
                    </div>
                  )}
                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Link
                      to={withBookingJourney(kit.href, bookingSource)}
                      aria-label={`Выбрать даты для ${kit.speaker} с микрофонами`}
                      onClick={() => trackEvent('karaoke_kit_booking_click', { kit: kit.speaker, source: 'landing_karaoke_hero' })}
                      className="btn min-h-11 bg-slate-950 text-white hover:bg-slate-800"
                    >
                      Выбрать даты <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link to={kit.equipmentHref} className="inline-flex min-h-11 items-center text-sm font-bold text-[#1D4ED8] hover:underline">
                      Карточка колонки
                    </Link>
                  </div>
                </article>
              ))}
              <p className="text-sm text-slate-300">Итоговую стоимость на ваши даты покажет форма бронирования.</p>
            </section>
          </div>
        </div>
      </section>

      <section className="bg-white py-14">
        <div className="container mx-auto grid gap-8 px-4 lg:grid-cols-[.8fr_1.2fr]">
          <div>
            <h2 className="text-3xl font-black">Как проходит бронь</h2>
            <p className="mt-3 leading-7 text-slate-600">Комплект уже будет выбран в форме. Останется указать даты, ФИО, телефон и способ получения.</p>
            <Link to="/kak-prohodit-arenda-tehniki" className="mt-5 inline-flex items-center gap-2 font-bold text-[#1D4ED8] hover:underline">
              Все этапы аренды <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <ol className="grid gap-3 sm:grid-cols-3">
            {[
              ['01', 'Выберите JBL 320 или 710'],
              ['02', 'Заполните одну заявку на комплект'],
              ['03', 'Менеджер подтвердит наличие и выдачу'],
            ].map(([number, text]) => (
              <li key={number} className="rounded-3xl bg-[#F6F7F4] p-5">
                <span className="text-sm font-black text-[#1D4ED8]">{number}</span>
                <p className="mt-3 font-black leading-6">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="py-14">
        <div className="container mx-auto max-w-4xl px-4">
          <h2 className="text-3xl font-black">Частые вопросы</h2>
          <div className="mt-6 divide-y divide-slate-200 rounded-3xl border border-slate-200 bg-white px-5 sm:px-7">
            {faqItems.map((item) => (
              <details key={item.question} className="group py-5">
                <summary className="cursor-pointer list-none pr-6 font-black">{item.question}</summary>
                <p className="mt-3 max-w-3xl leading-7 text-slate-600">{item.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[#111827] py-14 text-white">
        <div className="container mx-auto flex flex-col gap-6 px-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-3xl font-black text-white">Готовы выбрать караоке-комплект?</h2>
            <p className="mt-2 text-slate-300">Обе позиции попадут в одну заявку. Менеджер проверит наличие на ваши даты.</p>
          </div>
          <a href="#karaoke-options" className="btn bg-[#FBBF24] text-slate-950 hover:bg-[#FCD34D]">
            Выбрать комплект <ArrowRight className="h-5 w-5" />
          </a>
        </div>
      </section>
    </div>
  )
}
