'use client';
// Accueil d'une boutique : les sections dans l'ordre du document, avec un
// séparateur dessiné (vague, biais ou courbe selon le thème) entre deux fonds
// différents. Dans l'aperçu de l'éditeur (onSelect fourni), un clic choisit
// une section au lieu de suivre ses liens.

import { Fragment, type ComponentType, type KeyboardEvent, type MouseEvent } from 'react';
import { THEME_META } from '@/src/lib/storefront/themes';
import type { ResolvedPage, ResolvedSection } from '@/src/lib/storefront/types';
import type { SectionProps } from './parts';
import Separator from './Separator';
import { SECTION_COMPONENTS } from './sections';
import { useShopName } from './ShopName';

type Props = { page: ResolvedPage; selectedId?: string; onSelect?: (id: string) => void };

/** Le titre de la première diapositive sert de h1 quand la page s'ouvre sur la grande bannière. */
function heroCarriesH1(sections: ResolvedSection[]): boolean {
  const first = sections[0];
  return first?.type === 'hero' && Boolean(first.settings.slides[0]?.title);
}

export default function StorefrontPageView({ page, selectedId, onSelect }: Props) {
  const shopName = useShopName();
  const meta = THEME_META[page.theme];
  const heroH1 = heroCarriesH1(page.sections);

  const select = (id: string) => (event: MouseEvent | KeyboardEvent) => {
    if ('key' in event && event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onSelect?.(id);
  };

  return (
    <>
      {!heroH1 && <h1 className="sr-only">{shopName}</h1>}
      {page.sections.map((section, index) => {
        const background = meta.backgrounds[section.type];
        const previous = page.sections[index - 1];
        const previousBackground = previous ? meta.backgrounds[previous.type] : null;
        const Component = SECTION_COMPONENTS[section.type] as ComponentType<SectionProps<typeof section.settings>>;
        const selected = selectedId === section.id;
        return (
          <Fragment key={section.id}>
            {previousBackground && previousBackground !== background && (
              <Separator kind={meta.separator} from={previousBackground} to={background} />
            )}
            <div
              data-section-id={section.id}
              {...(onSelect && {
                role: 'button',
                tabIndex: 0,
                'aria-label': `Modifier la section ${index + 1}`,
                'aria-pressed': selected,
                onClickCapture: select(section.id),
                onKeyDown: select(section.id),
                className: `relative cursor-pointer outline-offset-[-3px] ${
                  selected ? 'outline outline-[3px] outline-[#2563EB]' : 'hover:outline hover:outline-2 hover:outline-[#2563EB]/50'
                }`,
              })}
            >
              <Component
                settings={section.settings}
                theme={page.theme}
                background={background}
                headingId={`section-${section.id}-titre`}
                asH1={index === 0 && heroH1}
              />
            </div>
          </Fragment>
        );
      })}
    </>
  );
}
