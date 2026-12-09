'use client';
// Onglet Réglages du site : barre d'annonce, menu (6 liens au plus) et
// pied de page avec les réseaux sociaux.

import type { SiteSettings, StorefrontDocument } from '@/src/lib/storefront/types';
import ItemList from './fields/ItemList';
import LinkPicker from './fields/LinkPicker';
import TextField from './fields/TextField';

export default function SiteSettingsTab({
  document,
  errors,
  onChange,
}: {
  document: StorefrontDocument;
  errors: Record<string, string>;
  onChange: (document: StorefrontDocument) => void;
}) {
  const site = document.site;
  const set = (next: Partial<SiteSettings>) => onChange({ ...document, site: { ...site, ...next } });
  const error = (path: string) => errors[`site.${path}`];
  const { announcement, footer } = site;

  return (
    <div className="space-y-8">
      <section aria-labelledby="site-announcement" className="space-y-3">
        <h2 id="site-announcement" className="text-sm font-bold text-cockpit-on-surface">Barre d’annonce</h2>
        <label className="flex items-center gap-2.5 text-sm text-cockpit-on-surface">
          <input
            type="checkbox"
            checked={announcement.enabled}
            onChange={(event) => set({ announcement: { ...announcement, enabled: event.target.checked } })}
            className="h-4 w-4 accent-[var(--color-cockpit-primary-container)]"
          />
          Afficher une barre en haut du site
        </label>
        {announcement.enabled && (
          <>
            <TextField
              label="Texte"
              value={announcement.text}
              max={90}
              placeholder="Livraison offerte à Dakar dès 25 000 FCFA"
              error={error('announcement.text')}
              onChange={(text) => set({ announcement: { ...announcement, text } })}
            />
            <LinkPicker
              label="Lien"
              optional
              value={announcement.link}
              error={error('announcement.link')}
              onChange={(link) => set({ announcement: { ...announcement, link } })}
            />
          </>
        )}
      </section>

      <section aria-labelledby="site-menu" className="space-y-3">
        <h2 id="site-menu" className="text-sm font-bold text-cockpit-on-surface">Menu</h2>
        <ItemList
          items={site.menu}
          onChange={(menu) => set({ menu })}
          min={0}
          max={6}
          itemName="Lien"
          addLabel="Ajouter un lien"
          error={error('menu')}
          onAdd={(): SiteSettings['menu'][number] => ({ label: '', link: { kind: 'page', value: '/boutique' } })}
          render={(item, index, update) => (
            <>
              <TextField label="Libellé" value={item.label} max={24} error={error(`menu[${index}].label`)} onChange={(label) => update({ ...item, label })} />
              <LinkPicker
                label="Destination"
                value={item.link}
                error={error(`menu[${index}].link`)}
                onChange={(link) => link && update({ ...item, link })}
              />
            </>
          )}
        />
      </section>

      <section aria-labelledby="site-footer" className="space-y-3">
        <h2 id="site-footer" className="text-sm font-bold text-cockpit-on-surface">Pied de page</h2>
        <TextField
          label="Texte"
          optional
          multiline
          value={footer.text}
          max={280}
          hint="Sans texte, le pied de page reprend la description de votre boutique."
          error={error('footer.text')}
          onChange={(text) => set({ footer: { ...footer, text } })}
        />
        {(['instagram', 'tiktok', 'facebook', 'snapchat'] as const).map((network) => (
          <TextField
            key={network}
            label={{ instagram: 'Instagram', tiktok: 'TikTok', facebook: 'Facebook', snapchat: 'Snapchat' }[network]}
            optional
            value={footer[network] ?? ''}
            max={300}
            placeholder={network === 'snapchat' ? 'https://www.snapchat.com/add/…' : `https://www.${network}.com/…`}
            error={error(`footer.${network}`)}
            onChange={(value) => set({ footer: { ...footer, [network]: value.trim() } })}
          />
        ))}
      </section>
    </div>
  );
}
