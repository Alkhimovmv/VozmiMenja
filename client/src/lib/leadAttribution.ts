export type LeadScenario = 'puzzi-cleaning' | 'karaoke-kit' | 'travel-camera'

export interface LeadAttribution {
  sourcePage: string
  referrer?: string
  utmSource?: string
  utmMedium?: string
  utmCampaign?: string
  utmContent?: string
  scenario?: LeadScenario
}

const FIRST_TOUCH_STORAGE_KEY = 'lead-attribution:first-touch'
const SCENARIO_BY_PATHNAME: Record<string, LeadScenario> = {
  '/arenda-moyushchego-pylesosa-dlya-divana-kovra-moskva': 'puzzi-cleaning',
  '/arenda-karaoke-komplekta-moskva': 'karaoke-kit',
  '/arenda-kamery-dlya-puteshestviya-vloga-moskva': 'travel-camera',
}

type FirstTouchAttribution = Pick<
  LeadAttribution,
  'referrer' | 'utmSource' | 'utmMedium' | 'utmCampaign' | 'utmContent' | 'scenario'
>

const getOptionalParam = (params: URLSearchParams, name: string) => params.get(name) || undefined

export function inferLeadScenario(campaign?: string, pathname = ''): LeadScenario | undefined {
  const normalizedCampaign = campaign?.toLowerCase()
  if (normalizedCampaign === 'puzzi-cleaning') return 'puzzi-cleaning'
  if (normalizedCampaign === 'karaoke-kit') return 'karaoke-kit'
  if (normalizedCampaign === 'travel-camera') return 'travel-camera'

  return SCENARIO_BY_PATHNAME[pathname.toLowerCase()]
}

export function parseLeadAttribution(href: string, referrer?: string): LeadAttribution {
  const url = new URL(href, 'https://vozmimenya.ru')
  const utmCampaign = getOptionalParam(url.searchParams, 'utm_campaign')

  return {
    sourcePage: url.href,
    referrer: referrer || undefined,
    utmSource: getOptionalParam(url.searchParams, 'utm_source'),
    utmMedium: getOptionalParam(url.searchParams, 'utm_medium'),
    utmCampaign,
    utmContent: getOptionalParam(url.searchParams, 'utm_content'),
    scenario: inferLeadScenario(utmCampaign, url.pathname),
  }
}

const hasUtmAttribution = (attribution: FirstTouchAttribution) => Boolean(
  attribution.utmSource
  || attribution.utmMedium
  || attribution.utmCampaign
  || attribution.utmContent,
)

function getExternalReferrer({ referrer, sourcePage }: LeadAttribution) {
  if (!referrer) return undefined

  try {
    const referrerUrl = new URL(referrer)
    const normalizeHost = (hostname: string) => hostname.replace(/^www\./, '')
    if (normalizeHost(referrerUrl.hostname) === normalizeHost(new URL(sourcePage).hostname)) return undefined
    return referrerUrl.protocol === 'https:' || referrerUrl.protocol === 'http:' ? referrer : undefined
  } catch {
    return undefined
  }
}

const readFirstTouchAttribution = (storage: Storage): FirstTouchAttribution | undefined => {
  const stored = storage.getItem(FIRST_TOUCH_STORAGE_KEY)
  if (!stored) return undefined

  try {
    const parsed = JSON.parse(stored)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      storage.removeItem(FIRST_TOUCH_STORAGE_KEY)
      return undefined
    }

    return {
      referrer: typeof parsed.referrer === 'string' ? parsed.referrer : undefined,
      utmSource: typeof parsed.utmSource === 'string' ? parsed.utmSource : undefined,
      utmMedium: typeof parsed.utmMedium === 'string' ? parsed.utmMedium : undefined,
      utmCampaign: typeof parsed.utmCampaign === 'string' ? parsed.utmCampaign : undefined,
      utmContent: typeof parsed.utmContent === 'string' ? parsed.utmContent : undefined,
      scenario: typeof parsed.scenario === 'string' ? inferLeadScenario(parsed.scenario) : undefined,
    }
  } catch {
    storage.removeItem(FIRST_TOUCH_STORAGE_KEY)
    return undefined
  }
}

export function getLeadContext(fallbackHref = 'https://vozmimenya.ru/'): LeadAttribution {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return parseLeadAttribution(fallbackHref)
  }

  const current = parseLeadAttribution(window.location.href, document.referrer)

  try {
    const stored = readFirstTouchAttribution(window.sessionStorage)
    const normalizedCurrent = hasUtmAttribution(current)
      ? {
          utmSource: current.utmSource || 'site',
          utmMedium: current.utmMedium || 'landing',
          utmCampaign: current.utmCampaign || current.scenario,
          utmContent: current.utmContent,
          scenario: current.scenario,
        }
      : current
    const firstTouch = stored && hasUtmAttribution(stored) ? stored : normalizedCurrent
    const referrer = stored?.referrer || getExternalReferrer(current)

    if (referrer !== stored?.referrer || (firstTouch !== stored && hasUtmAttribution(firstTouch))) {
      window.sessionStorage.setItem(FIRST_TOUCH_STORAGE_KEY, JSON.stringify({
        referrer,
        utmSource: firstTouch.utmSource,
        utmMedium: firstTouch.utmMedium,
        utmCampaign: firstTouch.utmCampaign,
        utmContent: firstTouch.utmContent,
        scenario: firstTouch.scenario,
      }))
    }

    return {
      ...current,
      referrer: referrer || current.referrer,
      utmSource: firstTouch.utmSource,
      utmMedium: firstTouch.utmMedium,
      utmCampaign: firstTouch.utmCampaign,
      utmContent: firstTouch.utmContent,
      scenario: firstTouch.scenario
        || inferLeadScenario(firstTouch.utmCampaign, new URL(current.sourcePage).pathname),
    }
  } catch {
    return current
  }
}

export function buildAttributedBookingHref(
  equipment: string | readonly string[],
  defaultCampaign: string,
  attribution: LeadAttribution,
) {
  const params = new URLSearchParams()
  const equipmentValue = typeof equipment === 'string' ? equipment : equipment.join(',')
  params.set('equipment', equipmentValue)
  params.set('utm_source', attribution.utmSource || 'site')
  params.set('utm_medium', attribution.utmMedium || 'landing')
  params.set('utm_campaign', attribution.utmCampaign || defaultCampaign)
  if (attribution.utmContent) params.set('utm_content', attribution.utmContent)

  return `/booking?${params.toString()}`
}

export function buildAttributedBookingLinks<T extends { equipment: string | readonly string[] }>(
  items: readonly T[],
  defaultCampaign: string,
  attribution: LeadAttribution,
) {
  return items.map((item) => ({
    ...item,
    href: buildAttributedBookingHref(item.equipment, defaultCampaign, attribution),
  }))
}
