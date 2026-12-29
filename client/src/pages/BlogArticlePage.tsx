import { useParams, Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Article } from '../types'
import { articleQueries } from '../query/articleQueries'
import SEO from '../components/SEO'
import { Calendar, Eye, User, ArrowLeft, Tag } from 'lucide-react'
import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { trackEvent } from '../lib/analytics'
import { fetchPriorityAttr, getImageSrcSet, getImageUrl } from '../lib/utils'
import { CONTACT_PHONE, CONTACT_PHONE_LABEL, getTelegramUrl } from '../lib/contactLinks'
import { extractArticleBookingLinks } from '../lib/blogBookingCta'
import { articleBookingSource, withBookingJourney } from '../lib/bookingJourney.js'
import { articleRentalLinks, articleToolLinks, pickRelatedArticles } from '../lib/relatedArticles'
import NotFoundPage from './NotFoundPage'

const rentalCtas = {
  cleaning: {
    title: 'Нужно оборудование для уборки?',
    description: 'Посмотрите моющие и строительные пылесосы в аренду. Подберем модель под квартиру, диван, ковер или уборку после ремонта.',
    telegramSource: 'blog_article_cleaning_cta',
    primaryHref: '/arenda-pylesosov-moskva',
    primaryLabel: 'Смотреть пылесосы',
    links: [
      { href: '/equipment/karcher-puzzi-8-1', label: 'Karcher Puzzi 8/1' },
      { href: '/equipment/karcher-puzzi-10-1', label: 'Karcher Puzzi 10/1' },
      { href: '/equipment/karcher-wd5', label: 'Karcher WD5' },
    ],
  },
  cameras: {
    title: 'Хотите снять видео без покупки камеры?',
    description: 'Возьмите GoPro, DJI Osmo Pocket или Insta360 на нужные даты. Поможем выбрать камеру под поездку, влог или мероприятие.',
    telegramSource: 'blog_article_cameras_cta',
    primaryHref: '/arenda-gopro-moskva',
    primaryLabel: 'Смотреть камеры',
    links: [
      { href: '/equipment/gopro-13', label: 'GoPro 13' },
      { href: '/equipment/dji-osmo-pocket-3-creator-combo', label: 'DJI Osmo Pocket 3' },
      { href: '/equipment/insta360-x5', label: 'Insta360 X5' },
    ],
  },
  audio: {
    title: 'Нужен звук для съемки или праздника?',
    description: 'Посмотрите микрофоны и колонки в аренду. Подскажем, что подойдет для видео, подкаста, вечеринки или небольшого события.',
    telegramSource: 'blog_article_audio_cta',
    primaryHref: '/arenda-audiooborudovaniya-moskva',
    primaryLabel: 'Смотреть аудио',
    links: [
      { href: '/equipment/dji-mic-2', label: 'DJI Mic 2' },
      { href: '/equipment/jbl-partybox-320', label: 'JBL PartyBox 320' },
      { href: '/equipment/jbl-partybox-710', label: 'JBL PartyBox 710' },
    ],
  },
  default: {
    title: 'Хотите подобрать оборудование под задачу?',
    description: 'Откройте каталог или напишите нам: поможем выбрать технику, срок аренды и удобный способ получения.',
    telegramSource: 'blog_article_default_cta',
    primaryHref: '/',
    primaryLabel: 'Открыть каталог',
    links: [
      { href: '/arenda-pylesosov-moskva', label: 'Пылесосы' },
      { href: '/arenda-gopro-moskva', label: 'Камеры' },
      { href: '/arenda-audiooborudovaniya-moskva', label: 'Аудио' },
    ],
  },
}

function getRentalCta(category: string) {
  if (category.includes('Пылесос') || category.includes('клининг')) return rentalCtas.cleaning
  if (category.includes('Камер')) return rentalCtas.cameras
  if (category.includes('Аудио')) return rentalCtas.audio
  return rentalCtas.default
}

function extractFaqFromMarkdown(content: string) {
  const faqStart = content.search(/^##\s+Частые вопросы\s*$/m)
  if (faqStart === -1) return []

  const faqContent = content.slice(faqStart)
  const nextSection = faqContent.slice(1).search(/^##\s+/m)
  const section = nextSection === -1 ? faqContent : faqContent.slice(0, nextSection + 1)
  const matches = [...section.matchAll(/^###\s+(.+?)\s*\n+([\s\S]*?)(?=\n###\s+|\n##\s+|$)/gm)]

  return matches
    .map((match) => ({
      question: match[1].trim(),
      answer: match[2]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`>#-]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    }))
    .filter((item) => item.question && item.answer)
}

// Фото техники в тексте статьи: /uploads/... отдаёт сервер API, поэтому путь проходит через getImageUrl.
const markdownComponents: Components = {
  img: ({ src, alt }) => (src ? (
    <img
      src={getImageUrl(String(src))}
      alt={alt || ''}
      loading="lazy"
      decoding="async"
      className="mx-auto my-6 block max-h-[440px] w-auto max-w-full rounded-2xl border border-gray-100 bg-white object-contain"
    />
  ) : null),
  table: ({ children }) => (
    <div className="my-6 max-w-full overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table className="my-0 min-w-[640px] border-collapse">{children}</table>
    </div>
  ),
}

// Должно совпадать с обложкой в статике (client/scripts/generate-static-route-entrypoints.js),
// чтобы браузер переиспользовал уже загруженный файл. Колонка статьи — max-w-4xl с px-4.
const ARTICLE_COVER_SIZES = '(min-width: 896px) 864px, calc(100vw - 32px)'

// webp-копии + сам оригинал с его шириной: на широком экране браузер не растягивает копию 800 px.
const getArticleCoverSrcSet = (article: Article) => {
  const variants = getImageSrcSet(article.image_variants)
  if (!variants) return undefined
  return article.image_url && article.image_width ? `${variants}, ${getImageUrl(article.image_url)} ${article.image_width}w` : variants
}

export default function BlogArticlePage() {
  const { slug } = useParams<{ slug: string }>()
  const { data: article, isLoading: loading } = useQuery(articleQueries.detail(slug || ''))
  const { data: allArticles = [] } = useQuery(articleQueries.recent(100))
  const relatedArticles = article ? pickRelatedArticles(article, allArticles) : []

  // SQLite CURRENT_TIMESTAMP хранит UTC без зоны: '2026-09-05 23:41:32' -> '2026-09-05T23:41:32Z'.
  const toIsoDateTime = (value: string) =>
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(value) ? `${value.replace(' ', 'T')}Z` : value

  // Даты в базе — UTC без зоны; показываем по Москве, как пререндер (formatRuDate), чтобы день не расходился.
  const formatDate = (dateString: string) =>
    new Date(toIsoDateTime(dateString)).toLocaleDateString('ru-RU', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'Europe/Moscow' })

  const getTags = (tagsString: string | null) =>
    tagsString ? tagsString.split(',').map((t) => t.trim()) : []

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="inline-block animate-spin rounded-full h-10 w-10 border-4 border-[#2563EB] border-t-transparent"></div>
          <p className="mt-4 text-gray-500 text-sm">Загрузка статьи...</p>
        </div>
      </div>
    )
  }

  if (!article) {
    return <NotFoundPage />
  }

  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: article.title,
    description: article.excerpt,
    image: article.image_url || 'https://vozmimenya.ru/og-image.jpg',
    datePublished: toIsoDateTime(article.created_at),
    dateModified: toIsoDateTime(article.updated_at || article.created_at),
    author: article.author && article.author !== 'ВозьмиМеня'
      ? { '@type': 'Person', name: article.author, worksFor: { '@type': 'Organization', name: 'ВозьмиМеня', url: 'https://vozmimenya.ru' }, url: 'https://vozmimenya.ru/about' }
      : { '@type': 'Organization', name: 'ВозьмиМеня' },
    publisher: { '@type': 'Organization', name: 'ВозьмиМеня', logo: { '@type': 'ImageObject', url: 'https://vozmimenya.ru/logo.png' } },
    mainEntityOfPage: { '@type': 'WebPage', '@id': `https://vozmimenya.ru/blog/${article.slug}` },
  }
  const faqItems = extractFaqFromMarkdown(article.content)
  const bookingLinks = extractArticleBookingLinks(article.content)
  const bookingSource = articleBookingSource(article.slug)
  const toolLink = articleToolLinks[article.slug]
  const rentalLink = articleRentalLinks[article.slug]
  const faqStructuredData = faqItems.length > 0
    ? {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: faqItems.map((item) => ({
          '@type': 'Question',
          name: item.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.answer,
          },
        })),
      }
    : null
  const rentalCta = getRentalCta(article.category)
  const primaryRentalLabel = article.slug === 'kolonka-dlya-vecherinki-kakuyu-jbl-partybox-vzyat-v-arendu'
    ? 'Аренда колонок JBL'
    : rentalCta.primaryLabel

  return (
    <>
      <SEO
        title={article.title}
        description={article.excerpt}
        keywords={getTags(article.tags).join(', ')}
        image={article.image_url || undefined}
        url={`https://vozmimenya.ru/blog/${article.slug}`}
        type="article"
        structuredData={faqStructuredData ? [structuredData, faqStructuredData] : structuredData}
      />

      <article className="min-h-screen bg-[#F8FAFC]">
        {/* Back bar */}
        <div className="bg-white border-b border-gray-100">
          <div className="max-w-4xl mx-auto px-4 py-4">
            <Link to="/blog" className="inline-flex items-center gap-2 text-gray-500 hover:text-gray-900 text-sm font-medium transition-colors">
              <ArrowLeft className="w-4 h-4" /> Вернуться к блогу
            </Link>
          </div>
        </div>

        <div className="mx-auto min-w-0 max-w-4xl px-4 py-10">
          {/* Meta */}
          <span className="inline-block px-3 py-1 bg-blue-50 text-[#2563EB] text-xs font-semibold rounded-full mb-4">
            {article.category}
          </span>
          <h1 className="text-3xl md:text-4xl font-extrabold text-gray-900 mb-5 leading-tight">{article.title}</h1>
          <div className="flex flex-wrap gap-5 text-gray-400 text-sm mb-6">
            <span className="flex items-center gap-1.5"><Calendar className="w-4 h-4" />{formatDate(article.created_at)}</span>
            <span className="flex items-center gap-1.5"><Eye className="w-4 h-4" />{article.views} просмотров</span>
            <span className="flex items-center gap-1.5"><User className="w-4 h-4" />{article.author}</span>
          </div>

          {article.image_url && (
            <div className="mb-8 rounded-2xl overflow-hidden">
              <img
                src={article.image_url}
                srcSet={getArticleCoverSrcSet(article)}
                sizes={ARTICLE_COVER_SIZES}
                width={article.image_width}
                height={article.image_height}
                alt={article.title}
                className="w-full h-auto"
                loading="eager"
                decoding="async"
                {...fetchPriorityAttr('high')}
              />
            </div>
          )}

          <p className="text-lg text-gray-700 leading-relaxed mb-8 p-5 bg-blue-50 rounded-2xl border-l-4 border-[#2563EB]">
            {article.excerpt}
          </p>

          {toolLink && (
            <Link
              to={toolLink.href}
              className="mb-6 inline-flex min-h-11 items-center gap-2 text-sm font-bold text-primary hover:underline"
            >
              {toolLink.label}
            </Link>
          )}

          {rentalLink || bookingLinks.length > 0 ? (
            <div className="mb-8 flex flex-col gap-3 rounded-xl border border-blue-100 bg-white px-4 py-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-gray-900">Оборудование из статьи</div>
                {bookingLinks.length > 0 && (
                  <div className="text-xs text-gray-500">В форме уже будет выбрана нужная техника</div>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {rentalLink && (
                  <Link
                    to={rentalLink.href}
                    data-rental-booking-model={rentalLink.bookingModel}
                    onClick={() => trackEvent(rentalLink.goal)}
                    className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#1D4ED8]"
                  >
                    {rentalLink.label}
                  </Link>
                )}
                {bookingLinks.map((bookingLink) => (
                  <Link
                    key={bookingLink.href}
                    to={withBookingJourney(bookingLink.href, bookingSource)}
                    onClick={() => trackEvent('booking_cta_click', {
                      source: 'blog_article_preselected',
                      equipment: bookingLink.equipment,
                      article_slug: article.slug,
                    })}
                    className={rentalLink
                      ? "inline-flex min-h-11 items-center justify-center rounded-lg border border-blue-100 bg-blue-50 px-4 py-2 text-sm font-semibold text-primary transition-colors hover:bg-blue-100"
                      : "inline-flex items-center justify-center rounded-lg bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"}
                  >
                    {bookingLink.label}
                  </Link>
                ))}
              </div>
            </div>
          ) : (
            <div className="mb-8 bg-white rounded-2xl border border-gray-100 p-5">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-gray-900 mb-2">{rentalCta.title}</h2>
                  <p className="text-sm text-gray-500 leading-relaxed">{rentalCta.description}</p>
                </div>
                <div className="flex flex-col sm:flex-row md:flex-col gap-2 shrink-0">
                  <a
                    href={getTelegramUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackEvent('telegram_click', { source: rentalCta.telegramSource })}
                    className="inline-flex items-center justify-center px-5 py-3 bg-[#2AABEE] text-white rounded-xl font-semibold hover:bg-[#1A9BD8] transition-colors text-sm"
                  >
                    Написать в Telegram
                  </a>
                  <Link
                    to={rentalCta.primaryHref}
                    className="inline-flex items-center justify-center px-5 py-3 bg-[#2563EB] text-white rounded-xl font-semibold hover:bg-[#1D4ED8] transition-colors text-sm"
                  >
                    {primaryRentalLabel}
                  </Link>
                </div>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                {rentalCta.links.map((link) => (
                  <Link
                    key={link.href}
                    to={link.href}
                    className="px-3 py-1.5 bg-[#F8FAFC] text-gray-700 rounded-lg border border-gray-100 hover:text-[#2563EB] hover:border-blue-100 transition-colors text-sm font-medium"
                  >
                    {link.label}
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* Body */}
          <div className="prose prose-lg max-w-none
            prose-headings:font-bold prose-headings:text-gray-900
            prose-h2:text-2xl prose-h2:mt-8 prose-h2:mb-3 prose-h2:pb-2 prose-h2:border-b prose-h2:border-gray-100
            prose-h3:text-xl prose-h3:mt-6 prose-h3:mb-2 prose-h3:text-[#2563EB]
            prose-p:text-gray-600 prose-p:leading-relaxed prose-p:mb-3
            prose-a:text-[#2563EB] prose-a:no-underline hover:prose-a:underline
            prose-strong:text-gray-900
            prose-ul:my-3 prose-ol:my-3
            prose-li:text-gray-600
            prose-blockquote:border-l-4 prose-blockquote:border-[#2563EB] prose-blockquote:bg-blue-50 prose-blockquote:py-2 prose-blockquote:px-4 prose-blockquote:rounded-r-xl
            prose-code:text-[#2563EB] prose-code:bg-gray-100 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-sm">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={bookingSource ? {
                ...markdownComponents,
                a: ({ href, children, title }) => (
                  <a href={href ? withBookingJourney(href, bookingSource) : undefined} title={title}>{children}</a>
                ),
              } : markdownComponents}
            >
              {article.content}
            </ReactMarkdown>
          </div>

          {/* Tags */}
          {article.tags && (
            <div className="mt-10 pt-8 border-t border-gray-100 flex flex-wrap gap-2 items-center">
              <Tag className="w-4 h-4 text-gray-400" />
              {getTags(article.tags).map((tag) => (
                <span key={tag} className="px-3 py-1 bg-gray-100 text-gray-600 text-sm rounded-full">{tag}</span>
              ))}
            </div>
          )}

          {/* Related */}
          {relatedArticles.length > 0 && (
            <div className="mt-14 pt-10 border-t border-gray-100">
              <h2 className="text-2xl font-bold text-gray-900 mb-6">Похожие статьи</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {relatedArticles.map((rel) => (
                  <Link key={rel.id} to={`/blog/${rel.slug}`} className="group bg-white rounded-2xl border border-gray-100 hover:shadow-md transition-shadow overflow-hidden">
                    {rel.image_url && (
                      <div className="h-40 overflow-hidden">
                        <img src={rel.image_url} alt={rel.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                      </div>
                    )}
                    <div className="p-4">
                      <h3 className="font-bold text-gray-900 group-hover:text-[#2563EB] transition-colors line-clamp-2 mb-2 text-sm">{rel.title}</h3>
                      <p className="text-xs text-gray-400 flex items-center gap-1"><Eye className="w-3 h-3" />{rel.views} просмотров</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          {/* CTA */}
          <div className="mt-14 bg-gradient-to-br from-[#1D4ED8] to-[#0F172A] rounded-2xl p-8 text-center text-white">
            <h3 className="text-2xl font-bold mb-3">Нужна помощь с выбором оборудования?</h3>
            <p className="text-blue-100 mb-6 max-w-xl mx-auto text-sm">
              Наши специалисты помогут подобрать идеальное оборудование для вашего проекта
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a
                href={getTelegramUrl()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent('telegram_click', { source: 'blog_article_bottom_cta' })}
                className="px-6 py-3 bg-white text-[#2563EB] rounded-xl font-semibold hover:bg-gray-50 transition-colors text-sm"
              >
                Написать в Telegram
              </a>
              <a
                href={`tel:${CONTACT_PHONE}`}
                onClick={() => trackEvent('phone_click', { source: 'blog_article_bottom_cta' })}
                className="btn bg-white text-primary hover:bg-blue-50"
              >
                {CONTACT_PHONE_LABEL}
              </a>
            </div>
          </div>
        </div>
      </article>
    </>
  )
}
