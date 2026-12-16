const articleSources = {
  'kak-pochistit-matras-doma-moyushchim-pylesosom': 'puzzi-mattress',
  'puzzi-8-1-ili-puzzi-10-1-kakoj-moyushchij-pylesos-vzyat': 'puzzi-comparison',
  'himchistka-salona-avtomobilya-svoimi-rukami-karcher-puzzi': 'puzzi-car',
}

export const karaokePage = '/arenda-karaoke-komplekta-moskva'
export const partyKaraokeSource = 'party-speaker-karaoke'
export const karaokeSource = 'karaoke-kit'

/** @param {string} slug */
export function articleBookingSource(slug) {
  return Object.hasOwn(articleSources, slug) ? articleSources[slug] : undefined
}

/** @param {string | null} value */
export function resolveBookingJourney(value) {
  return [karaokeSource, partyKaraokeSource, ...Object.values(articleSources)].find((source) => source === value)
}

/** @param {string} href @param {string | undefined} source */
export function withBookingJourney(href, source) {
  if (!source || (href !== '/booking' && !href.startsWith('/booking?'))) return href
  const url = new URL(href, 'https://vozmimenya.ru')
  url.searchParams.set('booking_from', source)
  return url.pathname + url.search + url.hash
}
