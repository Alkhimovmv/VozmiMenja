import { useEffect } from 'react'
import { trackRentalModelDatesClick } from '../lib/analytics'
import { rentalBookingLinkModels } from '../lib/rentalBookingLink'

export function useRentalModelBookingLinks(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const handleClick = (event: MouseEvent) => {
      if (event.button !== (event.type === 'auxclick' ? 1 : 0)) return
      if (!(event.target instanceof Element)) return
      const link = event.target.closest('a[href]')
      if (!(link instanceof HTMLAnchorElement)) return

      // Use the preselected equipment, including booking links inside blog content.
      const models = rentalBookingLinkModels(link.href, window.location.origin, link.dataset.rentalBookingModel)
      models.forEach(trackRentalModelDatesClick)
    }

    document.addEventListener('click', handleClick, true)
    document.addEventListener('auxclick', handleClick, true)
    return () => {
      document.removeEventListener('click', handleClick, true)
      document.removeEventListener('auxclick', handleClick, true)
    }
  }, [enabled])
}
