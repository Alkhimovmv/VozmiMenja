import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Equipment } from '../../types'
import { fetchPriorityAttr, getImageSrcSet, getImageUrl } from '../../lib/utils'
import { trackEvent, trackRentalModelDatesClick } from '../../lib/analytics'
import BookingForm from './BookingForm'
import { equipmentPath } from '../../lib/equipmentUrls'

interface EquipmentCardProps {
  equipment: Equipment
  priority?: boolean
}

export default function EquipmentCard({ equipment, priority = false }: EquipmentCardProps) {
  const [showBookingForm, setShowBookingForm] = useState(false)
  const dayPrice = equipment.pricing?.day1 || equipment.pricePerDay
  // Тариф пт–вс дороже обычных суток: показываем его сразу, чтобы сумма в брони на выходные не была сюрпризом.
  const weekendPrice = equipment.pricing?.weekendDay && equipment.pricing.weekendDay > dayPrice
    ? equipment.pricing.weekendDay
    : undefined
  const detailsHref = equipmentPath(equipment)

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0 }).format(price)

  const openBooking = (source: string) => {
    trackRentalModelDatesClick(equipment.slug)
    trackEvent('booking_open', { equipment_id: equipment.id, equipment_name: equipment.name, source })
    setShowBookingForm(true)
  }

  return (
    <>
      <article className="md:hidden overflow-hidden rounded-xl border border-gray-200 bg-white">
        <div className="flex gap-3 p-3">
          <Link to={detailsHref} className="h-24 w-24 flex-shrink-0 overflow-hidden rounded-lg bg-white">
            <img
              src={getImageUrl(equipment.images[0])}
              srcSet={getImageSrcSet(equipment.imageVariants?.[equipment.images[0]])}
              sizes="96px"
              alt={`Аренда ${equipment.name}`}
              className="h-full w-full object-contain"
              loading={priority ? 'eager' : 'lazy'}
              decoding="async"
            />
          </Link>
          <div className="flex min-w-0 flex-1 flex-col">
            <Link to={detailsHref} className="min-w-0">
              <h3 className="line-clamp-1 text-sm font-semibold text-gray-950">{equipment.name}</h3>
              <p className="mt-1 line-clamp-1 text-xs text-gray-500">{equipment.description}</p>
            </Link>
            <div className="mt-2 text-xs text-gray-500">
              <strong className="text-sm text-gray-950">{formatPrice(dayPrice)}</strong> / сутки
              {weekendPrice && <span className="block text-[11px]">в пт–вс — {formatPrice(weekendPrice)}</span>}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Проверено</span>
              <span className="rounded-full bg-blue-50 px-2 py-1 text-[10px] font-semibold text-blue-700">Доставка</span>
            </div>
            <div className="mt-auto flex items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => openBooking('equipment_card_mobile')}
                className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                Забронировать
              </button>
              <Link to={detailsHref} className="text-xs font-medium text-gray-600 hover:text-primary">
                Подробнее
              </Link>
            </div>
          </div>
        </div>
      </article>

      {/* sizes без 100vw: на мобильном скрытая копия выбирает тот же файл, что и мобильная карточка, и не грузится второй раз. */}
      <article className="group hidden overflow-hidden rounded-xl border border-gray-200 bg-white transition-shadow hover:shadow-md md:block">
        <Link to={detailsHref} className="block aspect-[4/3] overflow-hidden border-b border-gray-100 bg-white">
          <img
            src={getImageUrl(equipment.images[0])}
            srcSet={getImageSrcSet(equipment.imageVariants?.[equipment.images[0]])}
            sizes="(min-width: 1280px) 300px, 33vw"
            alt={`Аренда ${equipment.name}`}
            className="h-full w-full object-contain p-2"
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            {...fetchPriorityAttr(priority ? 'high' : 'auto')}
          />
        </Link>
        <div className="p-4">
          <Link to={detailsHref}>
            <h3 className="line-clamp-1 text-base font-semibold text-gray-950 transition-colors group-hover:text-primary">
              {equipment.name}
            </h3>
            <p className="mt-1 line-clamp-2 min-h-8 text-xs leading-4 text-gray-500">{equipment.description}</p>
          </Link>

          <dl className="mt-4 border-y border-gray-100 py-3">
            <dt className="text-[11px] text-gray-500">за сутки</dt>
            <dd className="mt-0.5 text-base font-semibold text-gray-950">{formatPrice(dayPrice)}</dd>
            {/* Место под строку держим всегда, чтобы карточки в сетке не прыгали по высоте. */}
            <dd className="min-h-4 text-[11px] leading-4 text-gray-500">{weekendPrice ? `в пт–вс — ${formatPrice(weekendPrice)}` : ''}</dd>
          </dl>

          <div className="mt-3 flex flex-wrap gap-2">
            <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">Комплект проверен</span>
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700">Доставка по Москве</span>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3">
            <Link to={detailsHref} className="text-sm font-medium text-gray-600 hover:text-primary">
              Подробнее
            </Link>
            <button
              type="button"
              onClick={() => openBooking('equipment_card_desktop')}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white hover:opacity-90"
            >
              Забронировать
            </button>
          </div>
        </div>
      </article>

      {showBookingForm && <BookingForm equipment={equipment} onClose={() => setShowBookingForm(false)} />}
    </>
  )
}
