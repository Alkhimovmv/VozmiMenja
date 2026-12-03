import selection from './catalogSelection.json'

export type CatalogSelectionPath = keyof typeof selection

const models = Object.values(selection).flatMap((groups) => groups.flatMap((group) => group.models))
const selectionBySlug = new Map(models.map((model) => [model.slug, model]))

export const catalogSelection = selection

export function getCatalogSelectionModel(slug?: string) {
  return slug ? selectionBySlug.get(slug) : undefined
}
