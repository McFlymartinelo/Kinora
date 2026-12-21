# Kinora, kit d'identité visuelle 1.0

Le guide complet est dans `03-guide/kinora-guide-de-marque.pdf`.

| Dossier | Contenu |
| --- | --- |
| `01-logos` | Logos SVG (horizontal, empilé, symbole, nom seul) ; `png` contient des exports transparents |
| `02-icons` | Icône iOS et Android, icônes PWA, favicons |
| `03-guide` | Guide de marque PDF, planche d'aperçu PNG et PDF |
| `04-tokens` | Variables CSS et JSON, thèmes sombre et clair |
| `05-fonts` | Bricolage Grotesque et Inter Tight, avec leurs licences SIL OFL 1.1 |

## Quel fichier choisir

- Fond sombre : suffixe `-dark`. Fond clair : sans suffixe. Une seule encre : `-mono-black` ou `-mono-white`.
- App Store et Google Play : `kinora-app-icon.png` (1024 × 1024, opaque, sans coins arrondis).
- Android adaptatif : `kinora-android-foreground` sur un fond uni `#0F1217`, et `kinora-android-monochrome` pour les icônes thématiques.
- Symbole affiché à moins de 24 px : `kinora-favicon.svg`.

## Intégration web et PWA

```html
<link rel="icon" href="/icons/kinora-favicon.ico" sizes="any">
<link rel="icon" href="/icons/kinora-favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icons/kinora-apple-touch-icon-180.png">
<meta name="theme-color" content="#0F1217">
```

```json
{
  "name": "Kinora",
  "short_name": "Kinora",
  "background_color": "#0F1217",
  "theme_color": "#0F1217",
  "icons": [
    { "src": "/icons/kinora-pwa-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any" },
    { "src": "/icons/kinora-pwa-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any" },
    { "src": "/icons/kinora-pwa-maskable-192.png", "sizes": "192x192", "type": "image/png", "purpose": "maskable" },
    { "src": "/icons/kinora-pwa-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

Les films, affiches et personnes visibles dans le guide sont fictifs.
