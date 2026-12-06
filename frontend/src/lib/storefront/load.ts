// Page résolue d'une boutique, lue une seule fois par rendu (layout et
// accueil la partagent).

import { cache } from 'react';
import { getShopStorefront } from '@/src/lib/api';

export const loadStorefront = cache((slug: string) => getShopStorefront(slug).catch(() => null));
