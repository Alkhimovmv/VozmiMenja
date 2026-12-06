import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useEquipment } from '../../hooks/useEquipment'
import { trackEvent } from '../../lib/analytics'
import { buildDatedBookingRange, buildUrgentBookingDates } from '../../lib/selfServiceBooking'
import { useRenderEnvironment } from '../../ssr/renderContext'
import { getOneDayPrice, getRentalPriceSummary } from '../../utils/pricing'

const durations = [
  [1, '1 сутки'], [2, '2 суток'], [3, '3 суток'], [4, '4 суток'],
  [7, '7 суток'], [14, '14 суток'], [30, '30 суток'],
] as const
const formatRubles = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
})

export default function Wd5RentalEstimate() {
  const { data, isLoading } = useEquipment({ limit: 200 })
  const wd5 = data?.data.find((item) => item.slug === 'karcher-wd5')
  const hasTariff = wd5 && getOneDayPrice(wd5.pricing, wd5.pricePerDay) > 0
  const { nowIso } = useRenderEnvironment()
  const today = buildUrgentBookingDates('today', new Date(nowIso)).startDate
  const [startDate, setStartDate] = useState('')
  const [days, setDays] = useState(1)
  const { hash } = useLocation()

  useEffect(() => {
    if (hash !== '#wd5-price-estimate') return
    const frame = requestAnimationFrame(() => document.getElementById('wd5-price-estimate')?.scrollIntoView())
    return () => cancelAnimationFrame(frame)
  }, [hash])

  const dates = buildDatedBookingRange(startDate, days, today)
  const estimate = wd5 && hasTariff && dates
    ? getRentalPriceSummary(wd5.pricing, days, wd5.pricePerDay, { startDate })
    : null
  const bookingQuery = new URLSearchParams({ equipment: 'karcher-wd5' })
  if (estimate) {
    bookingQuery.set('startDate', startDate)
    bookingQuery.set('rentalDays', String(days))
  }

  return (
    <section id="wd5-price-estimate" className="container mx-auto scroll-mt-24 px-4 py-8" aria-labelledby="wd5-estimate-title">
      <div className="grid overflow-hidden rounded-3xl border border-slate-200 bg-white md:grid-cols-[1.25fr_1fr]">
        <div className="p-5 sm:p-8">
          <h2 id="wd5-estimate-title" className="text-2xl font-extrabold">Калькулятор аренды Karcher WD5</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">Укажите дату выдачи и число полных суток. Расчёт учитывает тариф пятницы, субботы и воскресенья.</p>
          <fieldset disabled={!hasTariff} className="mt-5 grid grid-cols-1 gap-4 disabled:opacity-60 sm:grid-cols-2">
            <label className="min-w-0 text-sm font-bold text-slate-800">
              Дата выдачи
              <input
                id="wd5-estimate-start"
                type="date"
                min={today}
                value={startDate}
                onChange={(event) => setStartDate(event.currentTarget.value)}
                className="mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base font-normal text-slate-900"
              />
            </label>
            <label className="min-w-0 text-sm font-bold text-slate-800">
              Срок аренды
              <select
                id="wd5-estimate-days"
                value={days}
                onChange={(event) => setDays(Number(event.currentTarget.value))}
                className="mt-1 block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base font-normal text-slate-900"
              >
                {durations.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
          </fieldset>
        </div>
        <div className="flex flex-col justify-center border-t border-slate-200 bg-[#F6F7F4] p-5 sm:p-8 md:border-l md:border-t-0">
          <div aria-live="polite" className="mb-4">
            <p className="text-sm font-bold text-slate-800">Аренда за весь срок</p>
            <output id="wd5-estimate-total" htmlFor="wd5-estimate-start wd5-estimate-days" className="mt-2 block text-sm text-slate-600">
              {estimate ? (
                <strong className="text-3xl font-extrabold tabular-nums text-slate-900">{formatRubles.format(estimate.totalPrice)}</strong>
              ) : isLoading ? 'Загружаем тарифы…' : !hasTariff ? 'Уточните стоимость при бронировании.' : 'Выберите дату выдачи.'}
            </output>
            {estimate && <p className="mt-2 text-xs text-slate-600">За оборудование. Доставка и залог рассчитываются отдельно.</p>}
          </div>
          <Link
            to={`/booking?${bookingQuery}`}
            onClick={() => trackEvent('booking_cta_click', { source: 'wd5_rental_estimate', equipment_id: wd5?.id })}
            className="btn w-full bg-[#18202A] text-white hover:bg-slate-700 sm:w-fit"
          >
            Перейти к бронированию WD5
          </Link>
        </div>
      </div>
    </section>
  )
}
