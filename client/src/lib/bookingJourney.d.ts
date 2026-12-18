export const karaokePage: '/arenda-karaoke-komplekta-moskva'
export const partyKaraokeSource: 'party-speaker-karaoke'
export const karaokeSource: 'karaoke-kit'

export function articleBookingSource(slug: string): string | undefined
export function resolveBookingJourney(value: string | null): string | undefined
export function withBookingJourney(href: string, source: string | undefined): string
