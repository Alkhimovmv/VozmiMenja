import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import toast from 'react-hot-toast'
import { format, parseISO } from 'date-fns'
import { ru } from 'date-fns/locale'
import DatePicker from 'react-datepicker'
import 'react-datepicker/dist/react-datepicker.css'
import SEO from '../components/SEO'
import { useCreateBooking, useEquipment, usePublicOffices } from '../hooks/useEquipment'
import { calculateBillableRentalDays } from '../utils/pricing'
import { trackBookingFunnelStage, trackBookingJourney, trackEvent, trackRentalModelBookingSubmit, trackRentalModelDatesClick } from '../lib/analytics'
import { resolveBookingJourney } from '../lib/bookingJourney.js'
import { getApiErrorMessage } from '../lib/apiError'
import { getLeadContext } from '../lib/contactLinks'
import {
  buildSelectedEquipmentList,
  buildSingleBookingEquipmentPayload,
  buildDatedBookingRange,
  buildUrgentBookingDates,
  calculateMultiEquipmentTotal,
  getJblMicrophoneUpsell,
  getEquipmentBookingHint,
  groupBookingEquipment,
  getPuzziDryerUpsell,
  getSelectedEquipment,
  resolveEquipmentSelection,
} from '../lib/selfServiceBooking'
import { useRenderEnvironment } from '../ssr/renderContext'

const BOOKING_STEPS = [
  { title: 'Техника и даты', hint: 'Выберите комплект и срок. Стоимость обновится сразу.' },
  { title: 'Получение', hint: 'Выберите удобный постамат или укажите адрес доставки.' },
  { title: 'Контакты', hint: 'По этим контактам менеджер подтвердит заявку.' },
] as const

const BOOKING_DATE_FORMAT = 'dd.MM.yyyy'

const displayBookingDate = (value: string) => value ? format(parseISO(value), BOOKING_DATE_FORMAT) : ''

function BookingDateField({ name, label, value, min, onChange }: {
  name: 'startDate' | 'endDate'
  label: string
  value: string
  min: string
  onChange: (value: string) => void
}) {
  const id = `booking-${name}`
  const [typedValue, setTypedValue] = useState<string | null>(null)
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm font-bold text-slate-700">{label} *</label>
      <DatePicker
        id={id}
        name={name}
        selected={value ? parseISO(value) : null}
        minDate={parseISO(min)}
        value={typedValue ?? displayBookingDate(value)}
        onChangeRaw={(event) => {
          if (event?.target instanceof HTMLInputElement) setTypedValue(event.target.value)
        }}
        onChange={(date) => {
          setTypedValue(null)
          onChange(date ? format(date, 'yyyy-MM-dd') : '')
        }}
        dateFormat={BOOKING_DATE_FORMAT}
        locale={ru}
        strictParsing
        required
        placeholderText="ДД.ММ.ГГГГ"
        wrapperClassName="w-full"
        className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
      />
    </div>
  )
}

const LEGAL_TERMS_VERSION = 'offer-2026-05-09_agreement-2026-05-09_privacy-current'

const formatPrice = (value: number) =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0 }).format(value)

const formatOfficeLabel = (office?: { name: string; address?: string }) => {
  if (!office) return '—'
  return office.address?.trim() ? `${office.name} — ${office.address}` : office.name
}

const formatPhoneNumber = (value: string) => {
  const digits = value.replace(/\D/g, '')
  if (!digits) return ''

  const normalized = digits.startsWith('8')
    ? `7${digits.slice(1)}`
    : digits.startsWith('7')
    ? digits
    : `7${digits}`

  const phone = normalized.slice(0, 11)
  const area = phone.slice(1, 4)
  const first = phone.slice(4, 7)
  const second = phone.slice(7, 9)
  const third = phone.slice(9, 11)

  if (phone.length <= 1) return '+7'
  if (phone.length <= 4) return `+7 (${area}`
  if (phone.length <= 7) return `+7 (${area}) ${first}`
  if (phone.length <= 9) return `+7 (${area}) ${first}-${second}`
  return `+7 (${area}) ${first}-${second}-${third}`
}

const isFullName = (value: string) => value
  .trim()
  .split(/\s+/)
  .filter((part) => part.replace(/[-']/g, '').length >= 2)
  .length >= 2

const buildComment = (data: {
  startTime: string
  endTime: string
  deliveryMethod: 'pickup' | 'delivery'
  deliveryAddress: string
  preferredContact: string
  comment: string
  officeName: string
  selectedEquipmentList: string
}) => [
  'Самостоятельное оформление брони клиентом.',
  data.selectedEquipmentList ? `Выбранное оборудование:\n${data.selectedEquipmentList}` : '',
  `Время аренды: ${data.startTime || '10:00'} — ${data.endTime || '10:00'}`,
  `Получение: ${data.deliveryMethod === 'delivery' ? 'доставка' : 'самовывоз'}`,
  data.officeName ? `Офис: ${data.officeName}` : '',
  data.deliveryMethod === 'delivery' && data.deliveryAddress.trim() ? `Адрес доставки: ${data.deliveryAddress.trim()}` : '',
  data.preferredContact ? `Предпочтительный канал связи: ${data.preferredContact}` : '',
  data.comment.trim() ? `Комментарий клиента: ${data.comment.trim()}` : '',
].filter(Boolean).join('\n')

export default function SelfServiceBookingPage() {
  const { nowIso } = useRenderEnvironment()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const bookingJourney = resolveBookingJourney(searchParams.get('booking_from'))
  const initialSelectionApplied = useRef(false)
  const renderNow = useMemo(() => new Date(nowIso), [nowIso])
  const todayDates = buildUrgentBookingDates('today', renderNow)
  const tomorrowDates = buildUrgentBookingDates('tomorrow', renderNow)
  const today = todayDates.startDate
  const requestedDates = buildDatedBookingRange(searchParams.get('startDate'), Number(searchParams.get('rentalDays')), today)
  const initialDates = requestedDates || (searchParams.get('when') === 'tomorrow' ? tomorrowDates : todayDates)
  const { data: equipmentResponse, isLoading } = useEquipment({ limit: 100 })
  const { data: officesResponse, isLoading: isOfficesLoading } = usePublicOffices()
  const createBookingMutation = useCreateBooking()
  const formStartedTracked = useRef(false)
  const [step, setStep] = useState(0)
  const [stepError, setStepError] = useState('')
  const stepHeading = useRef<HTMLHeadingElement>(null)
  const focusOnStepChange = useRef(false)

  useEffect(() => {
    if (focusOnStepChange.current) {
      focusOnStepChange.current = false
      stepHeading.current?.focus()
    }
  }, [step])

  const goToStep = (nextStep: number) => {
    setStepError('')
    if (nextStep === step) return
    focusOnStepChange.current = true
    setStep(nextStep)
  }

  const equipment = useMemo(() => equipmentResponse?.data || [], [equipmentResponse?.data])
  const offices = useMemo(() => officesResponse?.data || [], [officesResponse?.data])
  const [formData, setFormData] = useState({
    equipmentIds: [] as string[],
    nextEquipmentId: '',
    customerName: '',
    customerPhone: '',
    startDate: initialDates.startDate,
    endDate: initialDates.endDate,
    startTime: '10:00',
    endTime: '10:00',
    preferredContact: 'Telegram',
    officeId: '',
    deliveryMethod: 'pickup' as 'pickup' | 'delivery',
    deliveryAddress: '',
    comment: '',
    offerAccepted: false,
    agreementAccepted: false,
    privacyAccepted: false,
  })

  const selectedEquipmentItems = useMemo(
    () => getSelectedEquipment(equipment, formData.equipmentIds),
    [equipment, formData.equipmentIds],
  )
  const selectedEquipment = selectedEquipmentItems[0]
  const selectedEquipmentList = buildSelectedEquipmentList(selectedEquipmentItems)
  const microphoneUpsell = useMemo(
    () => getJblMicrophoneUpsell(equipment, formData.equipmentIds),
    [equipment, formData.equipmentIds],
  )
  const dryerUpsell = useMemo(
    () => getPuzziDryerUpsell(equipment, formData.equipmentIds),
    [equipment, formData.equipmentIds],
  )
  const bookingUpsell = microphoneUpsell
    ? {
        item: microphoneUpsell,
        title: 'Добавить микрофоны к колонке?',
        description: 'Два беспроводных микрофона JBL — 500 ₽ за 1–3 суток.',
        button: 'Добавить микрофоны',
        source: 'jbl_partybox_booking',
      }
    : dryerUpsell
    ? {
        item: dryerUpsell,
        title: 'Ускорить сушку после чистки?',
        description: 'Сушилка Vacmaster — 400 ₽ за 1–3 суток.',
        button: 'Добавить сушилку',
        source: 'puzzi_booking',
      }
    : null
  const selectedPickupOffice = offices.find((office) => String(office.id) === formData.officeId) || offices[0]

  const rentalDays = calculateBillableRentalDays(
    formData.startDate,
    formData.endDate,
    formData.startTime,
    formData.endTime,
  )
  const totalPrice = calculateMultiEquipmentTotal(
    selectedEquipmentItems,
    rentalDays,
    formData.startDate,
    formData.endDate,
    formData.startTime,
    formData.endTime,
  )

  const groupedEquipment = useMemo(() => groupBookingEquipment(equipment), [equipment])

  const allLegalAccepted = formData.offerAccepted && formData.agreementAccepted && formData.privacyAccepted

  useEffect(() => {
    trackBookingFunnelStage('booking_view')
  }, [])

  useEffect(() => {
    trackBookingJourney(bookingJourney, 'opened')
  }, [bookingJourney])

  useEffect(() => {
    if (initialSelectionApplied.current || equipment.length === 0) return
    initialSelectionApplied.current = true

    const identifiers = (searchParams.get('equipment') || '')
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
    const equipmentIds = resolveEquipmentSelection(equipment, identifiers)
    if (equipmentIds.length === 0) return

    setFormData((prev) => ({ ...prev, equipmentIds }))
    trackEvent('booking_kit_preselected', { equipment_ids: equipmentIds })
    trackBookingFunnelStage('equipment_selected', { equipmentId: equipmentIds[0] })
  }, [equipment, searchParams])

  const updateField = (name: string, value: string | boolean) => {
    setStepError('')

    if (!formStartedTracked.current) {
      formStartedTracked.current = true
      trackBookingFunnelStage('form_started')
    }

    if (typeof value === 'string' && bookingJourney && (name === 'startDate' || name === 'endDate' || name === 'startTime' || name === 'endTime')) {
      const dates = { ...formData, [name]: value }
      if (dates.startDate >= today && calculateBillableRentalDays(
        dates.startDate, dates.endDate, dates.startTime, dates.endTime,
      ) > 0) {
        trackBookingJourney(bookingJourney, 'dates_selected')
      }
    }

    setFormData((prev) => ({
      ...prev,
      [name]: name === 'customerPhone' && typeof value === 'string' ? formatPhoneNumber(value) : value,
    }))
  }

  const handleChange = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value, type } = event.target
    updateField(name, type === 'checkbox' ? (event.target as HTMLInputElement).checked : value)
  }

  const addEquipment = (equipmentId: string) => {
    if (!equipmentId) return
    setStepError('')

    setFormData((prev) => ({
      ...prev,
      equipmentIds: prev.equipmentIds.includes(equipmentId)
        ? prev.equipmentIds
        : [...prev.equipmentIds, equipmentId],
      nextEquipmentId: '',
    }))
    if (!formData.equipmentIds.includes(equipmentId)) {
      trackRentalModelDatesClick(equipment.find((item) => item.id === equipmentId)?.slug)
    }
    trackBookingFunnelStage('equipment_selected', { equipmentId })
  }

  const handleAddEquipment = (event: React.ChangeEvent<HTMLSelectElement>) => {
    addEquipment(event.target.value)
  }

  const handleAddBookingUpsell = () => {
    if (!bookingUpsell) return
    addEquipment(bookingUpsell.item.id)
    trackEvent('booking_upsell_add', {
      equipment_id: bookingUpsell.item.id,
      equipment_name: bookingUpsell.item.name,
      source: bookingUpsell.source,
    })
  }

  const handleRemoveEquipment = (equipmentId: string) => {
    setFormData((prev) => ({
      ...prev,
      equipmentIds: prev.equipmentIds.filter((id) => id !== equipmentId),
    }))
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (createBookingMutation.isPending) return

    const showError = (errorStep: number, message: string) => {
      goToStep(errorStep)
      setStepError(message)
    }

    if (selectedEquipmentItems.length === 0) {
      showError(0, 'Выберите хотя бы одну позицию')
      return
    }
    if (step === 0) {
      // The calendar retains the last valid selection while an invalid date is being typed.
      const fields = event.currentTarget.elements
      if ((['startDate', 'endDate'] as const).some((name) =>
        (fields.namedItem(name) as HTMLInputElement | null)?.value
          !== displayBookingDate(formData[name]),
      )) {
        showError(0, 'Укажите даты в формате ДД.ММ.ГГГГ')
        return
      }
    }
    if (formData.startDate < today || rentalDays === 0) {
      showError(0, 'Проверьте даты и время аренды: возврат должен быть позже получения')
      return
    }
    if (step === 0) {
      goToStep(1)
      return
    }

    if (formData.deliveryMethod === 'pickup' && !selectedPickupOffice) {
      showError(1, isOfficesLoading ? 'Подождите, пока загрузятся постаматы' : 'Выберите постамат или доставку')
      return
    }
    if (formData.deliveryMethod === 'delivery' && !formData.deliveryAddress.trim()) {
      showError(1, 'Укажите адрес доставки или выберите самовывоз')
      return
    }
    if (step === 1) {
      goToStep(2)
      return
    }

    if (!isFullName(formData.customerName)) {
      showError(2, 'Укажите ФИО: минимум фамилию и имя')
      return
    }
    if (formData.customerPhone.replace(/\D/g, '').length !== 11) {
      showError(2, 'Введите телефон полностью')
      return
    }
    if (!allLegalAccepted) {
      showError(2, 'Подтвердите ознакомление с офертой, договором и обработкой персональных данных')
      return
    }

    try {
      const leadContext = getLeadContext()
      const equipmentPayload = buildSingleBookingEquipmentPayload(selectedEquipmentItems)
      if (!equipmentPayload) {
        toast.error('Выберите хотя бы одно оборудование')
        return
      }
      const response = await createBookingMutation.mutateAsync({
        ...equipmentPayload,
        customerName: formData.customerName,
        customerPhone: formData.customerPhone,
        startDate: formData.startDate,
        endDate: formData.endDate,
        startTime: formData.startTime,
        endTime: formData.endTime,
        officeId: formData.deliveryMethod === 'pickup' ? selectedPickupOffice?.id : undefined,
        officeName: formData.deliveryMethod === 'pickup' ? selectedPickupOffice?.name : undefined,
        preferredContact: formData.preferredContact,
        deliveryMethod: formData.deliveryMethod,
        deliveryAddress: formData.deliveryMethod === 'delivery' ? formData.deliveryAddress : '',
        comment: buildComment({
          ...formData,
          officeName: formData.deliveryMethod === 'pickup' ? selectedPickupOffice?.name || '' : '',
          selectedEquipmentList,
        }),
        legal: {
          offerAccepted: true,
          agreementAccepted: true,
          privacyAccepted: true,
          termsVersion: LEGAL_TERMS_VERSION,
        },
        ...leadContext,
      })

      trackEvent('self_service_booking_submit', {
        booking_id: response.data.id,
        equipment_id: selectedEquipment.id,
        equipment_ids: selectedEquipmentItems.map((item) => item.id),
        equipment_name: selectedEquipment.name,
        equipment_names: selectedEquipmentItems.map((item) => item.name),
        delivery_method: formData.deliveryMethod,
        office_id: formData.deliveryMethod === 'pickup' ? selectedPickupOffice?.id : undefined,
        office_name: formData.deliveryMethod === 'pickup' ? selectedPickupOffice?.name : undefined,
        total_price: totalPrice,
        total_days: rentalDays,
      })
      trackRentalModelBookingSubmit(selectedEquipmentItems)
      trackBookingFunnelStage('booking_submitted', { equipmentId: selectedEquipment.id })
      trackBookingJourney(bookingJourney, 'dates_selected')
      trackBookingJourney(bookingJourney, 'submitted')

      toast.success('Заявка на бронь отправлена')
      const bookingIds = response.data.id ? [response.data.id] : []
      navigate(`/booking/success${bookingIds.length ? `?ids=${bookingIds.join(',')}` : ''}`, {
        state: {
          bookingIds,
          equipmentNames: selectedEquipmentItems.map((item) => item.name),
          customerName: formData.customerName,
          startDate: formData.startDate,
          endDate: formData.endDate,
          deliveryMethod: formData.deliveryMethod,
          officeName: formData.deliveryMethod === 'pickup' ? selectedPickupOffice?.name : undefined,
          totalPrice,
          source: 'self_service',
        },
      })
      setFormData((prev) => ({
        ...prev,
        equipmentIds: [],
        nextEquipmentId: '',
        customerName: '',
        customerPhone: '',
        officeId: '',
        deliveryAddress: '',
        comment: '',
        offerAccepted: false,
        agreementAccepted: false,
        privacyAccepted: false,
      }))
    } catch (error) {
      toast.error(getApiErrorMessage(error, 'Не удалось оформить бронь'))
    }
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC]">
      <SEO
        title="Оформить бронь оборудования онлайн — ВозьмиМеня"
        description="Самостоятельно заполните бронь на аренду оборудования: выберите технику, даты, способ получения и подтвердите ознакомление с офертой и договором."
        url="https://vozmimenya.ru/booking"
      />

      <section className="bg-gradient-to-br from-[#0F172A] via-[#1D4ED8] to-[#0F172A] py-14 text-white">
        <div className="container mx-auto px-4">
          <div className="mx-auto max-w-3xl text-center">
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.28em] text-blue-100">Онлайн-бронь</p>
            <h1 className="text-4xl font-extrabold text-white md:text-5xl">Забронируйте технику онлайн</h1>
            <p className="mt-4 text-lg text-blue-100">
              Три шага: техника и даты, получение, контакты. Менеджер подтвердит заявку.
            </p>
          </div>
        </div>
      </section>

      <section className="py-10">
        <div className="container mx-auto grid max-w-6xl gap-6 px-4 lg:grid-cols-[1fr_360px]">
          <form onSubmit={handleSubmit} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
            <div>
              <ol aria-label="Шаги бронирования" className="mb-5 grid grid-cols-3 gap-2">
                {BOOKING_STEPS.map(({ title }, index) => (
                  <li key={title} aria-current={index === step ? 'step' : undefined}
                    className={`border-t-4 pt-2 text-xs font-bold sm:text-sm ${index <= step ? 'border-blue-600 text-slate-900' : 'border-slate-200 text-slate-500'}`}>
                    <span className="mr-1">{index + 1}.</span>{title}
                  </li>
                ))}
              </ol>
              <h2 ref={stepHeading} tabIndex={-1} className="text-2xl font-black text-slate-900">
                {BOOKING_STEPS[step].title}
              </h2>
              <p className="mt-1 text-sm text-slate-600">{BOOKING_STEPS[step].hint}</p>
            </div>

            <fieldset hidden={step !== 0} disabled={step !== 0} className="min-w-0 space-y-5">
              <div className="block">
                <label htmlFor="booking-equipment" className="text-sm font-bold text-slate-700">Оборудование *</label>
                <select
                  id="booking-equipment"
                  name="nextEquipmentId"
                  value={formData.nextEquipmentId}
                  onChange={handleAddEquipment}
                  className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-slate-900 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                >
                  <option value="">{isLoading ? 'Загружаем оборудование...' : 'Добавьте оборудование в комплект'}</option>
                  {groupedEquipment.map(([category, items]) => (
                    <optgroup key={category} label={category}>
                      {items.map((item) => (
                        <option key={item.id} value={item.id} disabled={formData.equipmentIds.includes(item.id)}>
                          {item.name} — {getEquipmentBookingHint(item)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                {selectedEquipmentItems.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {selectedEquipmentItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between gap-3 rounded-2xl border border-blue-100 bg-blue-50 px-4 py-3">
                        <div>
                          <div className="font-bold text-slate-900">{item.name}</div>
                          <div className="mt-0.5 text-xs leading-relaxed text-slate-600">{getEquipmentBookingHint(item)}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveEquipment(item.id)}
                          className="rounded-xl bg-white px-3 py-2 text-xs font-bold text-slate-600 shadow-sm transition hover:text-red-600"
                        >
                          Убрать
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {bookingUpsell && (
                  <div className="mt-3 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="text-sm font-black text-slate-900">{bookingUpsell.title}</div>
                      <div className="mt-0.5 text-xs text-slate-600">{bookingUpsell.description}</div>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddBookingUpsell}
                      className="min-h-11 shrink-0 rounded-xl bg-slate-950 px-4 py-2 text-sm font-black text-white transition hover:bg-slate-800"
                    >
                      {bookingUpsell.button}
                    </button>
                  </div>
                )}
                <p className="mt-2 text-xs text-slate-500">Можно добавить несколько позиций — например колонку и камеру одной заявкой-комплектом.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <BookingDateField name="startDate" label="Дата начала" value={formData.startDate} min={today}
                  onChange={(date) => updateField('startDate', date)} />
                <BookingDateField name="endDate" label="Дата возврата" value={formData.endDate} min={formData.startDate || today}
                  onChange={(date) => updateField('endDate', date)} />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">Время получения</span>
                  <input
                    type="time"
                    name="startTime"
                    aria-label="Время получения"
                    value={formData.startTime}
                    onChange={handleChange}
                    className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">Время возврата</span>
                  <input
                    type="time"
                    name="endTime"
                    aria-label="Время возврата"
                    value={formData.endTime}
                    onChange={handleChange}
                    className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </label>
              </div>
            </fieldset>

            <fieldset hidden={step !== 1} disabled={step !== 1} className="min-w-0 space-y-5">
              <div className="rounded-2xl border border-slate-200 p-4">
                <p className="text-sm font-bold text-slate-700">Способ получения *</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <label className={`flex min-h-20 cursor-pointer items-start gap-3 rounded-xl border p-3 ${formData.deliveryMethod === 'pickup' ? 'border-blue-500 bg-blue-50' : 'border-slate-200'}`}>
                    <input type="radio" name="deliveryMethod" value="pickup" checked={formData.deliveryMethod === 'pickup'} onChange={handleChange} />
                    <span>
                      <strong className="block text-sm text-slate-900">Самовывоз 24/7 — бесплатно</strong>
                      <span className="mt-1 block text-xs leading-5 text-slate-600">Заберите и верните технику в выбранном постамате.</span>
                    </span>
                  </label>
                  <label className={`flex min-h-20 cursor-pointer items-start gap-3 rounded-xl border p-3 ${formData.deliveryMethod === 'delivery' ? 'border-blue-500 bg-blue-50' : 'border-slate-200'}`}>
                    <input type="radio" name="deliveryMethod" value="delivery" checked={formData.deliveryMethod === 'delivery'} onChange={handleChange} />
                    <span>
                      <strong className="block text-sm text-slate-900">Доставка к вам и обратно</strong>
                      <span className="mt-1 block text-xs leading-5 text-slate-600">Курьер привезёт технику и заберёт после аренды.</span>
                    </span>
                  </label>
                </div>
                {formData.deliveryMethod === 'pickup' ? (
                  <label className="mt-4 block">
                    <span className="text-sm font-bold text-slate-700">Где удобно забрать и вернуть *</span>
                    <select
                      name="officeId"
                      value={formData.officeId || String(selectedPickupOffice?.id || '')}
                      onChange={handleChange}
                      required
                      className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                    >
                      <option value="">{isOfficesLoading ? 'Загружаем точки...' : 'Выберите постамат'}</option>
                      {offices.map((office) => (
                        <option key={office.id} value={office.id}>
                          {formatOfficeLabel(office)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <label className="mt-4 block">
                    <span className="text-sm font-bold text-slate-700">Куда доставить и откуда забрать *</span>
                    <textarea
                      name="deliveryAddress"
                      value={formData.deliveryAddress}
                      onChange={handleChange}
                      rows={3}
                      required
                      placeholder="Адрес, подъезд, этаж и удобное время"
                      className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                    />
                    <span className="mt-2 block text-xs leading-5 text-slate-600">
                      Ехать в офис не нужно. Доставка туда и обратно оплачивается отдельно по тарифу Яндекс Go.
                    </span>
                  </label>
                )}
              </div>
            </fieldset>

            <fieldset hidden={step !== 2} disabled={step !== 2} className="min-w-0 space-y-5">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">ФИО *</span>
                  <input
                    name="customerName"
                    value={formData.customerName}
                    onChange={handleChange}
                    required
                    minLength={5}
                    autoComplete="name"
                    placeholder="Иванов Иван"
                    className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </label>
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">Телефон *</span>
                  <input
                    name="customerPhone"
                    value={formData.customerPhone}
                    onChange={handleChange}
                    required
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+7 (999) 000-00-00"
                    className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </label>
              </div>

              <div>
                <label className="block">
                  <span className="text-sm font-bold text-slate-700">Как удобнее связаться</span>
                  <select
                    name="preferredContact"
                    value={formData.preferredContact}
                    onChange={handleChange}
                    className="mt-2 w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  >
                    <option>Telegram</option>
                    <option>WhatsApp</option>
                    <option>Звонок</option>
                    <option>SMS</option>
                  </select>
                </label>
              </div>

              <details className="rounded-2xl border border-slate-200 p-4">
                <summary className="cursor-pointer text-sm font-bold text-slate-700">Добавить комментарий</summary>
                <label className="block">
                  <span className="sr-only">Комментарий</span>
                  <textarea
                    name="comment"
                    value={formData.comment}
                    onChange={handleChange}
                    rows={4}
                    placeholder="Например: нужна колонка на праздник, камера для поездки, пылесос после ремонта..."
                    className="mt-2 w-full rounded-2xl border border-slate-200 px-4 py-3 outline-none focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                  />
                </label>
              </details>

              <div className="space-y-3 rounded-2xl border border-blue-100 bg-blue-50 p-4">
                <p className="text-sm font-black text-blue-950">Юридические подтверждения *</p>
                <label className="flex gap-3 text-sm text-blue-950">
                  <input type="checkbox" name="offerAccepted" checked={formData.offerAccepted} onChange={handleChange} className="mt-1" />
                  <span>Я ознакомился(-ась) и принимаю <Link to="/offer" target="_blank" className="font-bold underline">публичную оферту</Link>.</span>
                </label>
                <label className="flex gap-3 text-sm text-blue-950">
                  <input type="checkbox" name="agreementAccepted" checked={formData.agreementAccepted} onChange={handleChange} className="mt-1" />
                  <span>Я ознакомился(-ась) с <Link to="/rental-agreement" target="_blank" className="font-bold underline">договором аренды оборудования</Link>.</span>
                </label>
                <label className="flex gap-3 text-sm text-blue-950">
                  <input type="checkbox" name="privacyAccepted" checked={formData.privacyAccepted} onChange={handleChange} className="mt-1" />
                  <span>Я согласен(-на) на обработку персональных данных по <Link to="/privacy" target="_blank" className="font-bold underline">политике конфиденциальности</Link>.</span>
                </label>
                <p className="text-xs text-blue-800">
                  После отправки заявки мы сохраним дату и технические данные подтверждения в карточке заявки.
                </p>
              </div>
            </fieldset>

            {stepError && <p role="alert" className="text-sm font-semibold text-red-700">{stepError}</p>}

            <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-700 lg:hidden" aria-live="polite">
              Аренда: <strong className="text-slate-950">{totalPrice > 0 ? formatPrice(totalPrice) : '—'}</strong>
              {rentalDays > 0 && totalPrice > 0 && <span> · {rentalDays} сут.</span>}
            </div>

            <div className="flex items-center gap-3">
              {step > 0 && (
                <button
                  type="button"
                  onClick={() => goToStep(step - 1)}
                  disabled={createBookingMutation.isPending}
                  className="rounded-2xl border border-slate-200 px-4 py-4 text-sm font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Назад
                </button>
              )}
              <button
                type="submit"
                disabled={createBookingMutation.isPending}
                className="min-w-0 flex-1 rounded-2xl bg-slate-950 px-4 py-4 text-base font-black text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {step < 2 ? 'Далее' : createBookingMutation.isPending ? 'Отправляем бронь...' : 'Отправить бронь'}
              </button>
            </div>
          </form>

          <aside className="h-fit rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-600">Итог</p>
            <h2 className="mt-2 text-xl font-black text-slate-900">
              {selectedEquipmentItems.length > 0
                ? `${selectedEquipmentItems.length} поз. в комплекте`
                : 'Оборудование не выбрано'}
            </h2>
            <div className="mt-4 space-y-3 text-sm text-slate-600">
              {selectedEquipmentItems.length > 0 && (
                <div className="rounded-2xl bg-slate-50 p-3">
                  <span className="block text-xs font-bold uppercase tracking-wide text-slate-500">Состав</span>
                  <ul className="mt-2 space-y-1 text-slate-700">
                    {selectedEquipmentItems.map((item) => (
                      <li key={item.id}>• {item.name}</li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <span>Срок</span>
                <strong className="text-slate-900">{rentalDays || 0} сут.</strong>
              </div>
              <div className="flex justify-between gap-4">
                <span>Получение</span>
                <strong className="text-right text-slate-900">{formData.deliveryMethod === 'delivery' ? 'К вам и обратно' : 'Самовывоз 24/7'}</strong>
              </div>
              {formData.deliveryMethod === 'pickup' ? (
                <div className="flex justify-between gap-4">
                  <span>Постамат</span>
                  <strong className="text-right text-slate-900">{formatOfficeLabel(selectedPickupOffice)}</strong>
                </div>
              ) : formData.deliveryAddress.trim() ? (
                <div className="flex justify-between gap-4">
                  <span>Адрес</span>
                  <strong className="text-right text-slate-900">{formData.deliveryAddress.trim()}</strong>
                </div>
              ) : null}
              <div className="border-t border-slate-100 pt-3">
                <span className="block text-slate-500">Расчёт аренды</span>
                <strong className="mt-1 block text-3xl font-black text-slate-950">{totalPrice > 0 ? formatPrice(totalPrice) : '—'}</strong>
                <p className="mt-2 text-xs text-slate-500">Менеджер свяжется в течение 2 часов и подтвердит доставку, залог и комплект. Если техника окажется неисправной — заменим.</p>
              </div>
            </div>

            <div className="mt-5 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
              <p className="font-bold text-slate-900">Что будет после отправки</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Заявка появится у менеджера.</li>
                <li>{formData.deliveryMethod === 'delivery' ? 'Мы уточним комплект и время доставки.' : 'Мы подготовим комплект в выбранном постамате.'}</li>
                <li>Менеджер свяжется с вами и подтвердит бронь.</li>
              </ol>
            </div>
          </aside>
        </div>
      </section>
    </div>
  )
}
