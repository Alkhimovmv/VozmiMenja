import type { Equipment } from '../types'
import { getOneDayPrice } from '../utils/pricing'
import { equipmentPath } from './equipmentUrls'
import { getImageUrl } from './utils'

export const buildCategoryItemList = (equipment: Equipment[] = []) => ({
  '@type': 'ItemList',
  itemListElement: equipment.map((item, index) => {
    const url = `https://vozmimenya.ru${equipmentPath(item)}`
    const price = getOneDayPrice(item.pricing, item.pricePerDay)

    return {
      '@type': 'ListItem',
      position: index + 1,
      item: {
        '@type': 'Product',
        '@id': `${url}#product`,
        name: item.name,
        url,
        image: item.images[0] ? getImageUrl(item.images[0]) : undefined,
        offers: price > 0 ? {
          '@type': 'Offer',
          url,
          price,
          priceCurrency: 'RUB',
        } : undefined,
      },
    }
  }),
})
