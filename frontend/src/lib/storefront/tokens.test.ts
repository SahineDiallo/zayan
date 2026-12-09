// Tests des couleurs calculées (spec §3.2), lancés par Node seul :
//   cd frontend && npm run test:storefront
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contrastRatio, mix, themeTokens, type ThemeId } from './tokens.js';

const THEMES: ThemeId[] = ['KARITE', 'BISSAP', 'SALOUM', 'TERANGA', 'THIOURAYE'];
const COLORS = ['#2F5D50', '#B0174F', '#1E2A44', '#9B0762', '#FFFF00', '#F5F5DC', '#777777', '#000000', '#FFFFFF', '#F4E04D', '#0B1F3A', '#E10600', '#708238'];

test('contraste du noir sur blanc', () => {
  assert.ok(Math.abs(contrastRatio('#000000', '#FFFFFF') - 21) < 0.01);
  assert.equal(contrastRatio('#777777', '#777777'), 1);
});

test('mélange de deux couleurs', () => {
  assert.equal(mix('#000000', '#FFFFFF', 0.5).toUpperCase(), '#808080');
  assert.equal(mix('#2F5D50', '#FFFFFF', 0).toUpperCase(), '#2F5D50');
});

for (const theme of THEMES) {
  for (const color of COLORS) {
    test(`${theme} ${color} : tous les seuils tenus`, () => {
      const t = themeTokens(theme, color);
      assert.ok(contrastRatio(t.onBrand, t.brand) >= 4.5, `texte sur la marque ${contrastRatio(t.onBrand, t.brand)}`);
      assert.ok(contrastRatio(t.ink, t.surface) >= 7, 'texte sur le fond');
      assert.ok(contrastRatio(t.ink, t.surfaceAlt) >= 7, 'texte sur le fond alterné');
      assert.ok(contrastRatio(t.muted, t.surface) >= 4.5, 'texte secondaire sur le fond');
      assert.ok(contrastRatio(t.muted, t.surfaceAlt) >= 4.5, 'texte secondaire sur le fond alterné');
      assert.ok(contrastRatio(t.link, t.surface) >= 4.5, 'lien sur le fond');
      assert.ok(contrastRatio(t.link, t.surfaceAlt) >= 4.5, 'lien sur le fond alterné');
      assert.ok(contrastRatio(t.brand, t.surface) >= 1.25, 'bouton visible sur le fond');
      assert.ok(contrastRatio(t.danger, t.surface) >= 4.5, `message d’erreur sur le fond ${t.danger}`);
      assert.ok(contrastRatio(t.danger, t.surfaceAlt) >= 4.5, 'message d’erreur sur le fond alterné');
    });
  }
}

test('lien assombri seulement pour une couleur claire', () => {
  assert.equal(themeTokens('SALOUM', '#FFFF00').linkAdjusted, true);
  assert.equal(themeTokens('SALOUM', '#1E2A44').linkAdjusted, false);
});

test('fond teinté pour Karité, blanc pour Bissap et Saloum', () => {
  assert.notEqual(themeTokens('KARITE', '#2F5D50').surface.toUpperCase(), '#FFFFFF');
  assert.equal(themeTokens('BISSAP', '#2F5D50').surface.toUpperCase(), '#FFFFFF');
  assert.equal(themeTokens('SALOUM', '#2F5D50').surface.toUpperCase(), '#FFFFFF');
});

test('couleur invalide : retombe sur la couleur de Zayan', () => {
  assert.equal(themeTokens('KARITE', 'rouge').brand.toUpperCase(), themeTokens('KARITE', '#9B0762').brand.toUpperCase());
});

test('Teranga : fond blanc, fond alterné gris neutre, boutons visibles', () => {
  for (const color of COLORS) {
    const t = themeTokens('TERANGA', color);
    assert.equal(t.surface, '#FFFFFF');
    const alt = [1, 3, 5].map((i) => parseInt(t.surfaceAlt.slice(i, i + 2), 16));
    const grey = [0xf5, 0xf5, 0xf6];
    assert.ok(alt.every((c, i) => Math.abs(c - grey[i]) <= 8), `fond alterné ${t.surfaceAlt} pour ${color}`);
    assert.ok(contrastRatio(t.brand, t.surface) >= 1.25, `bouton visible pour ${color}`);
  }
});

test('Thiouraye : fond sombre teinté, texte clair, boutons nets sur le fond', () => {
  for (const color of COLORS) {
    const t = themeTokens('THIOURAYE', color);
    assert.ok(contrastRatio(t.surface, '#000000') < 1.4, `fond sombre ${t.surface} pour ${color}`);
    assert.ok(contrastRatio(t.surfaceAlt, '#000000') < 1.6, `fond alterné sombre ${t.surfaceAlt} pour ${color}`);
    assert.ok(contrastRatio(t.ink, '#FFFFFF') < 1.3, `texte clair ${t.ink} pour ${color}`);
    assert.ok(contrastRatio(t.brand, t.surface) >= 3, `bouton ${t.brand} sur ${t.surface} pour ${color}`);
  }
});
