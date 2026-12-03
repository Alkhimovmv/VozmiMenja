import { Link } from 'react-router-dom'
import { catalogSelection, type CatalogSelectionPath } from '../../content/catalogSelection'
import { trackEvent } from '../../lib/analytics'

interface Props {
  path: CatalogSelectionPath
  equipment?: readonly { slug?: string }[]
}

export default function CatalogSelectionGuide({ path, equipment }: Props) {
  const slugs = new Set(equipment?.map((item) => item.slug))
  const groups = catalogSelection[path]
    .map((group) => ({ ...group, models: group.models.filter((model) => slugs.has(model.slug)) }))
    .filter((group) => group.models.length > 0)

  if (!groups.length) return null

  return (
    <section id="vybor-modeli" aria-label="Выбор модели для аренды" className="scroll-mt-24 border-b border-line bg-white py-8 md:py-12">
      <div className="container mx-auto space-y-8 px-4">
        {groups.map((group) => (
          <div key={group.title}>
            <h2 className="text-xl font-extrabold text-ink md:text-2xl">{group.title}</h2>
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">{group.description}</p>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {group.models.map((model) => (
                <li key={model.slug} className="flex min-w-0 flex-col items-start gap-2 rounded-xl border border-line bg-slate-50 p-4">
                  <Link to={`/equipment/${model.slug}`} className="font-bold text-ink underline decoration-blue-200 underline-offset-4 hover:text-primary">
                    {model.label}
                  </Link>
                  <p className="flex-1 text-sm leading-5 text-muted">{model.fit}</p>
                  <Link
                    to={`/booking?equipment=${model.slug}`}
                    onClick={() => trackEvent('booking_cta_click', { source: 'catalog_selection', equipment: model.slug, page_path: path })}
                    aria-label={`Выбрать даты для ${model.label}`}
                    className="inline-flex min-h-10 items-center text-sm font-bold text-primary hover:underline"
                  >
                    Выбрать даты →
                  </Link>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
              {group.links.map((link) => (
                <Link key={link.href} to={link.href} className="text-sm font-semibold text-primary hover:underline">
                  {link.label} →
                </Link>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
