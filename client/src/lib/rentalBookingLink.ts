export function rentalBookingLinkModels(href: string, origin: string, model?: string) {
  let link: URL
  try {
    link = new URL(href, origin)
  } catch {
    return []
  }
  if (link.origin !== origin) return []

  const path = link.pathname.replace(/\/+$/, '')
  if (model && path === `/equipment/${model}`) return [model]
  if (path !== '/booking') return []

  const requested = (link.searchParams.get('equipment') || '').split(',').map((value) => value.trim())
  return [...new Set(requested.filter(Boolean))]
}
