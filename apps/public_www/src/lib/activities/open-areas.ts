import { homeWizardChoices, type WizardNeighbourhoodOption } from '@/lib/home-wizard/choices';

/**
 * Neighbourhood ids from the home wizard. The founder adds an id here
 * when that area opens. Listings in any other area stay off the public
 * area pages.
 */
export const OPEN_NEIGHBOURHOOD_IDS = ['southern-stanley'] as const;

export type OpenNeighbourhoodId = (typeof OPEN_NEIGHBOURHOOD_IDS)[number];

export function neighbourhoodById(id: string): WizardNeighbourhoodOption | null {
  return homeWizardChoices.neighbourhoods.find((item) => item.id === id) ?? null;
}

export function isOpenNeighbourhood(id: string): boolean {
  return (OPEN_NEIGHBOURHOOD_IDS as readonly string[]).includes(id);
}

/** Every wizard neighbourhood, open ones first, then by district and name. */
export function neighbourhoodsForOpenPage(): readonly WizardNeighbourhoodOption[] {
  return [...homeWizardChoices.neighbourhoods].sort((left, right) => {
    const leftOpen = isOpenNeighbourhood(left.id) ? 0 : 1;
    const rightOpen = isOpenNeighbourhood(right.id) ? 0 : 1;
    return (
      leftOpen - rightOpen
      || left.district.localeCompare(right.district)
      || left.labels.en.localeCompare(right.labels.en)
    );
  });
}
