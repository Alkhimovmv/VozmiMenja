import type { Equipment } from '../types'
import { getOneDayPrice } from '../utils/pricing'

export const jblKaraokeKits = [
  {
    name: 'Домашнее караоке',
    speaker: 'JBL PartyBox 320',
    description: 'Для квартиры, небольшой дачи и площадки без розетки. Колонка работает от аккумулятора.',
    equipment: ['jbl-partybox-320', 'jbl-partybox-wireless-microphones'],
    equipmentHref: '/equipment/jbl-partybox-320',
  },
  {
    name: 'Караоке для зала и праздника',
    speaker: 'JBL PartyBox 710',
    description: 'Для большого зала и танцев. Колонке нужна розетка 220 В.',
    equipment: ['jbl-partybox-710', 'jbl-partybox-wireless-microphones'],
    equipmentHref: '/equipment/jbl-partybox-710',
  },
]

export const formatKitPrice = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
})

export function getKitPrices(speaker: Equipment | undefined, microphones: Equipment | undefined) {
  if (!speaker || !microphones) return null

  const speakerDay = getOneDayPrice(speaker.pricing, speaker.pricePerDay)
  const microphonesDay = getOneDayPrice(microphones.pricing, microphones.pricePerDay)
  if (speakerDay <= 0 || microphonesDay <= 0) return null

  const speakerWeekend = Number(speaker.pricing?.weekendDay) || speakerDay
  const microphonesWeekend = Number(microphones.pricing?.weekendDay) || microphonesDay
  return {
    oneDay: speakerDay + microphonesDay,
    weekend: speakerWeekend + microphonesWeekend,
    hasWeekendRate: speakerWeekend !== speakerDay || microphonesWeekend !== microphonesDay,
  }
}
