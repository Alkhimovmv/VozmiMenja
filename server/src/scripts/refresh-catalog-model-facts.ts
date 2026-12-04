import { get, run } from '../models/database'

interface ModelCorrection {
  name: string
  legacyDescription: string
  description: string
  specifications: Record<string, [legacyValue: string, correctedValue: string | null]>
}

const corrections: ModelCorrection[] = [
  {
    // https://www.kaercher.com/my/en/professional/products/puzzi-10-1-p11001300
    name: 'Karcher Puzzi 10/1',
    legacyDescription: 'повышенная производительность до 60 м²/час',
    description: 'Моющий пылесос для химчистки нескольких ковров, мягкой мебели и тканевых сидений. Puzzi 10/1 распыляет раствор и собирает его в отдельный бак. Бак чистой воды — 10 л, грязной — 9 л. Для сплошного ковролина уточните широкую насадку, для дивана и салона — ручную. При бронировании согласуйте насадки и средство под ваш материал.',
    specifications: {
      'Мощность всасывания': ['1200 Вт (250 Вт воздушный поток)', null],
      'Вес': ['12.8 кг', '10,5 кг без аксессуаров'],
      'Расход моющего раствора': ['1.2 л/мин', '1 л/мин'],
      'Производительность': ['До 60 м²/час', '20–25 м²/ч по данным Kärcher'],
      'Длина шланга': ['3 м', null],
      'Уровень шума': ['68 дБ', null],
      'Режимы работы': ['Стандарт, Интенсивный', null],
    },
  },
  {
    // https://www.insta360.com/specs/x5
    name: 'Insta360 X5',
    legacyDescription: '360-градусная камера для создания иммерсивного контента',
    description: 'Камера Insta360 X5 снимает окружение в 360° с разрешением до 8K при 30 кадрах в секунду. Из одной записи можно смонтировать вертикальный ролик или обычное горизонтальное видео. Для поездки уточните карту памяти, совместимое крепление, защиту объективов и запасной аккумулятор. Если нужна съёмка в воде, заранее согласуйте защиту и способ крепления.',
    specifications: {
      'Вес': ['149 г', 'Около 200 г'],
      'Водонепроницаемость': ['До 10 м (с чехлом)', 'До 15 м по паспорту камеры'],
      'Время работы': ['До 250 минут', 'Зависит от режима съёмки и температуры'],
    },
  },
  {
    // https://www.kaercher.com/my/en/home-and-garden/products/sc-4-easyfix-p15126300
    name: 'Karcher SC4',
    legacyDescription: 'убивает 99.99% бактерий, вирусов, грибков',
    description: 'Пароочиститель для подходящих твёрдых поверхностей на кухне и в ванной. Для плитки пригодится ручная насадка с салфеткой, для швов — точечная насадка и небольшая щётка, для пола — напольная насадка. Уточните комплект при бронировании. Перед уборкой проверьте, допускает ли покрытие обработку паром.',
    specifications: {
      'Температура пара': ['До 143°C', null],
      'Время нагрева': ['3 минуты', null],
      'Время работы': ['До 30 минут непрерывно', null],
      'Расход пара': ['До 100 г/мин', null],
      'Защита от накипи': ['Встроенный картридж', null],
      'Уровень шума': ['65 дБ', null],
      'Аксессуары': ['11 насадок в комплекте', null],
    },
  },
]

export async function refreshCatalogModelFacts() {
  for (const correction of corrections) {
    const row = await get(
      'SELECT id, description, specifications FROM equipment WHERE name = ? COLLATE NOCASE',
      [correction.name],
    ) as { id: string; description: string; specifications: string } | undefined
    if (!row?.description.includes(correction.legacyDescription)) continue

    const specifications = JSON.parse(row.specifications || '{}') as Record<string, string>
    for (const [label, [legacyValue, correctedValue]] of Object.entries(correction.specifications)) {
      if (specifications[label] !== legacyValue) continue
      if (correctedValue === null) delete specifications[label]
      else specifications[label] = correctedValue
    }

    await run(`
      UPDATE equipment SET description = ?, specifications = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND description = ? AND specifications IS ?
    `, [correction.description, JSON.stringify(specifications), row.id, row.description, row.specifications])
  }
}
