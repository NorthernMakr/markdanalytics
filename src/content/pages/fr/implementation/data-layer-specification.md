---
title: "Spécification type : couche de données"
description: "La spécification de la couche de données de markdanalytics.ca et de ses sites démo : chaque objet, clé, type et valeur permise, avec l’ordre de chargement, les règles de nommage et la façon dont la spécification est appliquée."
pubDate: 2026-11-02
updatedDate: 2026-12-08
category: Livrables de mise en œuvre
tags: [spécifications, couche de données, dataLayer, ACDL, développeurs]
platform: Both
order: 6
---

| Propriété | Valeur |
|---|---|
| **Document** | Spécification de la couche de données, markdanalytics.ca |
| **Version** | 1.9, 8 décembre 2026 |
| **Statut** | En production; la section 6.11 (application mobile) est proposée |
| **Responsable** | Mark Dykeman, responsable de l’analytique |
| **Public** | Développeurs qui construisent les pages; analystes qui configurent les balises |
| **Voir aussi** | [SDR](/fr/mise-en-oeuvre/sdr/), [SDR pour les développeurs](/fr/mise-en-oeuvre/sdr-developpeurs/), [spécification de la fiche produit](/fr/mise-en-oeuvre/specification-fiche-produit/) |

## 1. Objet

Ce document définit ce que chaque page de markdanalytics.ca, de la boutique démo Taiga Supply Co. et du site de nouvelles démo Balsam Daily doit exposer à l’analytique. Il est rédigé uniquement en fonction de la couche de données. La façon dont chaque valeur atteint Adobe Analytics ou GA4 se trouve dans la [SDR](/fr/mise-en-oeuvre/sdr/) : un changement d’outil d’analytique ne change donc pas ce document.

## 2. Les deux tableaux

| Tableau | Lu par | Forme |
|---|---|---|
| `window.dataLayer` | Google Tag Manager | Objets avec une clé `event`; noms d’événements et paramètres recommandés par GA4 |
| `window.adobeDataLayer` | Adobe Client Data Layer, Adobe Tags, la passerelle du Web SDK | Objets avec une clé `event`; noms d’événements à la façon d’Adobe et objets de forme XDM |

Les deux tableaux sont créés dans le `<head>` de la page, avant tout gestionnaire de balises. Les deux reçoivent le même objet de page. Les événements d’interaction sont envoyés dans les deux, chacun selon les conventions de sa plateforme.

## 3. Ordre de chargement

1. Créer `dataLayer` et `adobeDataLayer` s’ils n’existent pas.
2. Envoyer l’objet de page : `page_data_ready` dans `dataLayer`, `page loaded` dans `adobeDataLayer`.
3. Charger Adobe Tags (ou la passerelle du Web SDK), puis GTM.

L’objet de page doit être en place avant l’étape 3, pour qu’aucune balise ne se déclenche avant que ses données existent. Les pages ne doivent pas renvoyer l’objet de page plus tard.

## 4. Règles pour chaque champ

- **Noms :** clés en camelCase, regroupées par objet (`page.*`, `user.*`, `content.*`, `product.*`, `checkout.*`). Les paramètres d’événement GA4 utilisent les noms snake_case de Google.
- **Types :** les nombres sont des nombres (`129`, pas `"129"`); les dates suivent ISO 8601 (`2026-10-29`); les booléens valent `true` ou `false`.
- **Langue :** chaque valeur est en anglais, quelle que soit la langue de la page, sauf `page.path`, qui est la vraie adresse. Ne jamais utiliser un texte affiché traduit comme valeur.
- **Casse :** les valeurs tirées de listes fixes sont en minuscules (`product detail`, `shop`).
- **Rien qui identifie directement une personne :** ni nom, ni adresse courriel, ni numéro de téléphone, ni adresse postale, ni texte libre tapé par un visiteur. Les identifiants pseudonymes (p. ex. l’ECID, un identifiant client, etc.) sont permis dans les outils d’analytique, et ne doivent pas y être associés à des données identifiantes (BR-10). Les clés nommées `email`, `phone`, `address`, `message`, `firstName`, `lastName`, `fullName` ou `password` sont rejetées (section 9).
- **Absente plutôt que vide :** omettre une clé qui ne s’applique pas. Ne pas envoyer `""` ni `null` comme valeur de remplissage.

## 5. Objet de page (chaque page)

Envoyé une fois par page, avant le chargement des gestionnaires de balises.

| Clé | Type | Oblig. | Valeurs permises / format | Exemple | Source |
|---|---|---|---|---|---|
| `page.name` | chaîne | Oui | Minuscules, séparées par des deux-points, commence par la section (le site), donc les pages du wiki commencent par `wiki:` | `shop:product:tidepool-daypack`, `wiki:implementation:sdr` | Gabarit + slug |
| `page.type` | chaîne | Oui | `home`, `article list`, `article`, `section front`, `contact`, `error`, `product listing`, `product detail`, `cart`, `checkout`, `order confirmation`, `search results` | `product detail` | Gabarit |
| `page.section` | chaîne | Oui | Le site auquel appartient la page : `wiki` (les pages de markdanalytics.ca), `shop`, `media` | `shop` | Gabarit |
| `page.subsection` | chaîne | Sur le wiki | Le niveau sous le site. Wiki : `home`, `basics`, `process`, `implementation`, `data-quality`, `case-studies`, `about`, `contact`, `error`, `site`. Boutique : la catégorie de produits (`packs`, `apparel`, `camp`), sur les fiches produit seulement. Médias : la rubrique de l’article en anglais, en minuscules (`local`, `transportation`, `weather`, `food`, `sports`), sur les pages d’article seulement. Omise quand une page n’en a pas | `packs` | Gabarit |
| `page.siteName` | chaîne | Oui | Une valeur par site | `Taiga Supply Co. (demo)` | Configuration du site |
| `page.path` | chaîne | Oui | Le vrai chemin, dans la langue de la page | `/fr/boutique/produit/sac-de-jour-tidepool/` | URL |
| `page.language` | chaîne | Oui | `en-CA`, `fr-CA` | `fr-CA` | URL (`/fr/` = français) |
| `page.environment` | chaîne | Oui | `production`, `development` | `production` | Construction |
| `page.urlClean` | chaîne | Oui | L’adresse sans chaîne de requête ni ancre `#` : site et chemin seulement | `https://markdanalytics.ca/mise-en-oeuvre/sdr/` | `location.origin + location.pathname`, au chargement |
| `user.loginStatus` | chaîne | Oui | `guest` (aucune connexion sur ce site) | `guest` | Fixe |
| `user.browserLanguage` | chaîne | Oui | Telle que le navigateur la donne (BCP 47) | `en-US` | `navigator.languages[0]`, au chargement |
| `user.languageMatch` | booléen | Oui | La langue de la page et celle du navigateur partagent-elles la même langue principale? | `false` | Calculé au chargement |

`page.name` est la clé de rapport : les deux versions linguistiques d’une page envoient le même nom. La section est le site (`wiki`, `shop`, `media`) et, sur le wiki, la sous-section la suit : ce qui était la section (`implementation:sdr`) devient `wiki:implementation:sdr`. L’adresse complète, avec termes de recherche et codes de campagne, n’est pas une clé de la couche de données : les balises la lisent dans le navigateur (`location.href`; `page_location` dans GA4).

Exemple, fiche produit française :

```json
{
  "event": "page_data_ready",
  "page": { "name": "shop:product:tidepool-daypack", "type": "product detail", "section": "shop",
            "subsection": "packs", "siteName": "Taiga Supply Co. (demo)", "path": "/fr/boutique/produit/sac-de-jour-tidepool/",
            "language": "fr-CA", "environment": "production" },
  "user": { "loginStatus": "guest", "browserLanguage": "en-US", "languageMatch": false },
  "product": { "sku": "TG-PK-101", "name": "Tidepool daypack", "category": "packs",
               "subcategory": "daypacks", "price": 129, "currency": "CAD" }
}
```

## 6. Objets propres aux types de pages

Ajoutés à l’objet de page sur les types de pages indiqués. Les valeurs sont en anglais dans les deux versions linguistiques.

### 6.1 `content` sur les pages des sections de contenu (`page.type` = `article`, `section front`)

| Clé | Type | Oblig. | Format | Exemple |
|---|---|---|---|---|
| `content.id` | chaîne | Oui | Slug anglais | `how-this-sites-data-layer-works` |
| `content.title` | chaîne | Oui | Titre anglais | `How This Site's Data Layer Works` |
| `content.category` | chaîne | Oui | Texte libre tiré de l’en-tête de la page | `Data layer design` |
| `content.publishDate` | chaîne | Oui | Date ISO | `2026-10-29` |
| `content.author` | chaîne | Oui | Nom public de l’auteur | `Mark Dykeman` |

### 6.2 `content` sur les articles de nouvelles (`page.name` = `media:article:*`)

| Clé | Type | Oblig. | Format | Exemple |
|---|---|---|---|---|
| `content.id` | chaîne | Oui | Slug anglais | `ferry-schedule-shakeup` |
| `content.title` | chaîne | Oui | Titre anglais | `Island ferry schedule shakeup adds early sailings, drops late-night run` |
| `content.name` | chaîne | Oui | Nom interne court de l’article, en anglais | `Ferry schedule rewrite` |
| `content.section` | chaîne | Oui | `Local`, `Transportation`, `Weather`, `Food`, `Sports` | `Transportation` |
| `content.author` | chaîne | Oui | Signature | `Dana Layer` |
| `content.publishDate` | chaîne | Oui | Date ISO | `2026-10-28` |
| `content.hasVideo` | booléen | Oui | | `true` |
| `content.videoId` | chaîne | Si vidéo | Identifiant de la vidéo | `vid-ferry-001` |
| `content.wordCount` | nombre | Oui | Nombre de mots en anglais | `128` |
| `content.characterCount` | nombre | Oui | Caractères du texte du corps de l’article en anglais (paragraphes joints par une espace), comptés à la construction de la page. Le même nombre dans les deux langues | `770` |

Les variables de longueur d’article et de longueur du titre de la SDR viennent de ces clés. La longueur du titre ([`eVar37`](/fr/mise-en-oeuvre/sdr/#evar37)) est comptée à partir de `content.title` dans la gestion des balises; elle n’est pas stockée dans la couche de données.

### 6.3 `product` sur les fiches produits (`page.type` = `product detail`)

| Clé | Type | Oblig. | Format | Exemple |
|---|---|---|---|---|
| `product.sku` | chaîne | Oui | SKU | `TG-PK-101` |
| `product.name` | chaîne | Oui | Nom anglais du produit | `Tidepool daypack` |
| `product.category` | chaîne | Oui | `packs`, `apparel`, `camp` | `packs` |
| `product.subcategory` | chaîne | Oui | Minuscules | `daypacks` |
| `product.price` | nombre | Oui | Prix unitaire, deux décimales au plus | `129` |
| `product.currency` | chaîne | Oui | ISO 4217 | `CAD` |

### 6.4 `checkout` sur les pages de caisse et de confirmation

| Clé | Type | Oblig. | Valeurs |
|---|---|---|---|
| `checkout.step` | nombre | Oui | `1` livraison, `2` paiement, `3` confirmation |
| `checkout.stepName` | chaîne | Oui | `shipping`, `payment`, `confirmation` |

### 6.5 `previousPage` sur chaque page après la première d’un onglet

Notre version Web SDK du module [getPercentPageViewed](https://experienceleague.adobe.com/en/docs/analytics/implementation/vars/plugins/getpercentpageviewed) d’Adobe, qui, selon Adobe, n’est pas pris en charge dans le Web SDK. `src/scripts/scroll.ts` consigne la part de chaque page qui a été à l’écran; la page suivante la lit au chargement. C’est la page précédente dans cet onglet du navigateur. Elle n’a pas de délai de visite : après une longue inactivité, elle peut donc être une page d’une visite antérieure (Adobe : [une visite ne coïncide pas nécessairement avec une session de navigateur](https://experienceleague.adobe.com/fr/docs/analytics/components/metrics/visits)). Absent sur la première page d’un onglet ou quand le stockage est bloqué.

| Clé | Type | Requis | Format | Exemple |
|---|---|---|---|---|
| `previousPage.name` | chaîne | Oui | Le `page.name` de la page précédente | `wiki:implementation:sdr` |
| `previousPage.percentViewed` | nombre | Oui | Pourcentage le plus élevé de la page à l’écran, de 0 à 100 | `55` |
| `previousPage.initialPercentViewed` | nombre | Oui | Pourcentage à l’écran au chargement, de 0 à 100 | `11` |

### 6.6 Recherche sur le site (`page.type` = `search results`)

Le wiki, la boutique et le site de nouvelles ont chacun une page de recherche (`wiki:site:search`, `shop:search`, `media:search`). Chaque recherche envoie un événement, `search` / `search performed`, une fois les résultats affichés.

| Clé (GA4 / Adobe) | Type | Format | Exemple |
|---|---|---|---|
| `search_term` / `search.term` | chaîne | Ce que le visiteur a tapé : sans espaces superflus, en minuscules, 100 caractères au plus, dans la langue utilisée. Envoyé sous la forme `[redacted]` si ça ressemble à une adresse courriel ou à un numéro de téléphone ou de carte | `rain shell` |
| `search_results` / `search.results` | nombre | Nombre de résultats | `2` |
| `search_site` / `search.site` | chaîne | `wiki`, `store` ou `media` | `store` |

Un terme masqué est aussi remplacé dans l’adresse de la page (`?q=[redacted]`) avant le chargement de toute balise, parce qu’Adobe et GA4 enregistrent tous deux l’adresse de la page. La page cherche quand même ce qui a été tapé.

Le terme est la seule valeur qui n’est pas toujours en anglais : ce sont les mots du visiteur. `page.language` distingue les langues. Le nom de l’événement GA4 suit l’[événement `search` recommandé](https://developers.google.com/analytics/devguides/collection/ga4/reference/events#search) par Google.

### 6.7 `campaign` sur une page d’arrivée qui porte un code de suivi

| Clé | Type | Oblig. | Format | Exemple |
|---|---|---|---|---|
| `campaign.trackingCode` | chaîne | Non | La valeur du paramètre `cid` de l’adresse, seulement si elle est faite de lettres minuscules, de chiffres et de traits d’union, 100 caractères au plus, sans suite de 6 chiffres ou plus. Toute autre valeur est omise | `em-1234-2026-fall-sale` |

Elle s’ajoute à l’objet de page : elle se trouve donc dans les deux tableaux, sur la page vue d’arrivée seulement. Le pont du SDK Web l’envoie comme variable Adobe `campaign`, sur cette page vue seulement. Le conteneur ne s’en sert pas : les paramètres `utm_*` restent dans l’adresse, que la page ne modifie jamais. Une valeur de `cid` qui ressemble à une donnée personnelle (un arobase, ou 6 chiffres ou plus de suite) est remplacée par `[redacted]` dans l’adresse avant le chargement de toute balise, comme un terme de recherche (section 6.6).

### 6.8 Événements vidéo

Envoyés à chaque événement vidéo, avec les mêmes champs descriptifs dans les deux tableaux. Toutes les valeurs sont en anglais.

| Clé (GA4 / Adobe) | Type | Format | Exemple |
|---|---|---|---|
| `video_title` / `media.name` | chaîne | Titre anglais | `What the new ferry schedule means for commuters` |
| `video_name` / `media.producerName` | chaîne | Le nom que le producteur donne à la version | `ferry-schedule-explainer-final` |
| `video_id` / `media.id` | chaîne | Identifiant de la vidéo | `vid-ferry-001` |
| `video_author` / `media.author` | chaîne | Signature | `Dana Layer` |
| `video_subject` / `media.subject` | chaîne | La rubrique de l’article, en anglais | `Transportation` |
| `video_publish_date` / `media.publishDate` | chaîne | Date ISO | `2026-10-28` |
| `video_duration` / `media.length` | nombre | Durée en secondes | `30` |
| `video_current_time` / `media.playhead` | nombre | Position de lecture en secondes | `12` |
| `video_percent` / `media.milestone` | nombre | GA4 : pourcentage atteint à chaque événement vidéo. Adobe : `media.milestone` n’est que sur `media milestone` (10, 25, 50, 75, 90) et `media complete` (100) | `50` |
| non envoyé / `media.secondsWatched` | nombre | Adobe seulement. Secondes réellement lues depuis le dernier événement vidéo qui les rapporte (démarrage, jalon, pause, fin). Un saut avec la barre de lecture ne compte pas. Omis s’il arrondit à 0 | `12` |

La longueur du titre et le type de durée (`short` sous 360 secondes, sinon `long`) sont calculés dans la gestion des balises à partir de `media.name` et `media.length`; ils ne sont pas stockés dans la couche de données.

### 6.9 Promotions

L’accueil de la boutique envoie `view_promotion` / `promotion viewed` pour chaque promotion affichée, et `select_promotion` / `promotion clicked` quand on en clique une. Les valeurs sont en anglais dans les deux langues.

| Clé (GA4 / Adobe) | Type | Exemple |
|---|---|---|
| `ecommerce.promotion_id` / `promotion.id` | chaîne | `P-FALL-SHIP` |
| `ecommerce.promotion_name` / `promotion.name` | chaîne | `Free shipping on fall orders` |
| `ecommerce.creative_name` / `promotion.creative` | chaîne | `home_strip_text` |
| `ecommerce.creative_slot` / `promotion.slot` | chaîne | `home_top` |

### 6.10 Demande par le formulaire de contact

`generate_lead` / `form submitted` est envoyé une fois, après que le serveur a accepté le message. Il ne porte que le nom du formulaire (`contact`) et le sujet choisi dans la liste : `form_name`, `form_topic` (GA4) et `form.name`, `form.topic` (Adobe). Jamais le nom, l’adresse courriel ni le message.

### 6.11 `app` pour une application mobile (proposé, pas envoyé par ce site)

Ce site est une mise en œuvre Web. Ces clés sont conçues pour une application mobile qui n’existe pas encore : rien ici n’est envoyé, vérifié ni appliqué aujourd’hui. Ce sont les clés derrière [eVar15](/fr/mise-en-oeuvre/sdr/#evar15) à [eVar18](/fr/mise-en-oeuvre/sdr/#evar18), [event19](/fr/mise-en-oeuvre/sdr/#event19) et [event20](/fr/mise-en-oeuvre/sdr/#event20) dans la [SDR](/fr/mise-en-oeuvre/sdr/#application-mobile-proposée). Tout le reste de cette spécification garde son nom dans l’application : `page.name`, `page.type`, `page.section` et `page.subsection` sont définies pour chaque écran, `page.language` est la langue affichée par l’application, `user.browserLanguage` reçoit la langue de l’appareil, et `link.name` et `link.region` sont définis dans le code au toucher d’un lien.

| Clé | Type | Req. | Format | Exemple |
|---|---|---|---|---|
| `app.platform` | chaîne | Oui, dans l’application | `ios`, `android`. Une constante par version compilée. Le Web enverrait `web`, pour qu’un même rapport sépare le Web de l’application | `ios` |
| `app.version` | chaîne | Oui, dans l’application | La version de l’application, en nombres séparés par des points. À envoyer sur chaque hit, car les anciennes versions restent en usage | `4.12.1` |
| `app.osVersion` | chaîne | Oui, dans l’application | La version du système d’exploitation, lue sur l’appareil | `17.2` |
| `app.deviceType` | chaîne | Oui, dans l’application | `phone`, `tablet` | `phone` |

Deux événements s’ajouteraient aussi (proposés; ils ne figurent pas dans la liste de la section 8 et n’y entreront qu’une fois construits) :

- **`push notification opened`** quand l’application s’ouvre à partir d’une notification push. Il porte `campaign.messageId` (l’identifiant de message du service de notifications) et la valeur `cid` de la notification, selon les mêmes règles que `campaign.trackingCode` à la section 6.7. Adobe : event19.
- **`deep link opened`** quand l’application s’ouvre à partir d’un lien. Il porte `link.url`, lu par l’application, et la valeur `cid` de ce lien selon les mêmes règles. Adobe : event20.

Une application n’a pas d’adresse à lire : c’est le code de l’application qui doit lire le lien ou la notification et transmettre ces valeurs. Selon la règle de la section 9, il faut d’abord les ajouter aux listes permises, puis les utiliser.

## 7. Formats d’article communs

Chaque événement de commerce utilise la même forme d’article : un produit est identique dans tous les événements.

**Article GA4** (dans `ecommerce.items[]`) :

| Clé | Type | Exemple | Notes |
|---|---|---|---|
| `item_id` | chaîne | `TG-PK-101` | SKU |
| `item_name` | chaîne | `Tidepool daypack` | En anglais |
| `item_brand` | chaîne | `Taiga` | |
| `item_category` | chaîne | `packs` | |
| `item_category2` | chaîne | `daypacks` | |
| `item_variant` | chaîne | `Buoy` | Couleur, en anglais |
| `price` | nombre | `129` | Prix unitaire |
| `quantity` | nombre | `1` | |
| `index` | nombre | `0` | Événements de liste seulement, à partir de zéro |
| `item_list_id`, `item_list_name` | chaîne | `catalog_packs`, `Catalog: Packs & bags` | Événements de liste seulement |

**Article Adobe** (dans `productListItems[]`) :

| Clé | Type | Exemple |
|---|---|---|
| `SKU` | chaîne | `TG-PK-101` |
| `name` | chaîne | `Tidepool daypack` |
| `quantity` | nombre | `1` |
| `priceTotal` | nombre | `129` (prix unitaire × quantité) |
| `currencyCode` | chaîne | `CAD` |
| `productCategories` | tableau | `[{ "categoryID": "packs" }, { "categoryID": "daypacks" }]` |
| `selectedOptions` | tableau | `[{ "attribute": "colour", "value": "Buoy" }]` |

## 8. Événements

La liste complète des événements permis. Les données, déclencheurs et moments d’envoi pour la fiche produit sont dans la [spécification de la fiche produit](/fr/mise-en-oeuvre/specification-fiche-produit/); les spécifications des autres pages suivent le même format.

| Domaine | `dataLayer` (GA4) | `adobeDataLayer` | Spécification |
|---|---|---|---|
| Page | `page_data_ready` | `page loaded` | Ce document |
| Listes de produits | `view_item_list`, `select_item` | `product list viewed`, `product clicked` | Boutique |
| Fiche produit | `view_item`, `add_to_cart`, `add_to_wishlist` | `product viewed`, `cart add`, `wishlist add` | [Fiche produit](/fr/mise-en-oeuvre/specification-fiche-produit/) |
| Panier | `view_cart`, `add_to_cart`, `remove_from_cart` | `cart viewed`, `cart add`, `cart remove` | Boutique |
| Caisse | `begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase` | `checkout started`, `checkout step`, `purchase` | Boutique |
| Promotions | `view_promotion`, `select_promotion` | `promotion viewed`, `promotion clicked` | Boutique |
| Filtre du catalogue | `filter_applied` | `search filtered` | Boutique |
| Recherche sur le site | `search` | `search performed` | Chaque site (section 6.6) |
| Vidéo | `video_start`, `video_progress`, `video_pause`, `video_seek`, `video_complete` | `media start`, `media milestone`, `media pause`, `media seek`, `media complete` | Médias |
| Lecture | `scroll_depth` | `content scrolled` | Médias |
| Défilement de la page (25/50/75/100 %) | `page_scroll` (`percent_scrolled`) | `page scrolled` (`scroll.depth`) | Chaque page |
| Clics sur les accroches | `content_click` | `content clicked` | Médias |
| Liens nommés | `link_click` (`link_name`, `link_region`, `link_url`) | `link clicked` (`link.name`, `link.region`, `link.url`) | Wiki et boutique ([fiche produit](/fr/mise-en-oeuvre/specification-fiche-produit/)) |
| Téléchargements | `file_download` (`file_name`, `file_extension`, `link_url`, `link_name`, `link_region`) | `file downloaded` (`file.name`, `file.extension`, `link.name`, `link.region`, `link.url`) | Wiki |
| Liens vers d’autres sites | `outbound_click` (`link_domain`, `link_url`, `link_name`, `link_region`) | `exit link clicked` (`link.name`, `link.region`, `link.url`) | Wiki |
| Formulaire de contact | `form_start`, `generate_lead`, `form_error` | `form started`, `form submitted`, `form error` | Page de contact |
| Langue | `language_switch` | `language switched` | Chaque page |

Avant chaque envoi dans `dataLayer` qui contient un objet `ecommerce`, envoyer `{ ecommerce: null }` pour vider le précédent, comme le [recommande Google](https://developers.google.com/analytics/devguides/collection/ga4/ecommerce?client_type=gtm&hl=fr).

Les éléments qui envoient déjà leur propre événement (ajout au panier, ajout aux favoris, produits suggérés, changement de langue) ajoutent plutôt `link_name` et `link_region` (GA4) ou `link: { name, region }` (Adobe) à cet événement. Les noms sont construits par `src/scripts/link-names.ts`; voir la [SDR pour les développeurs](/fr/mise-en-oeuvre/sdr-developpeurs/).

Un lien vers un fichier (une adresse sous `/downloads/`, ou se terminant par xlsx, pdf, json, csv ou zip) envoie `file_download` / `file downloaded` au lieu de `link_click` / `link clicked`, et un lien vers un autre site envoie `outbound_click` / `exit link clicked`. Les deux portent le même nom de lien et la même zone que tout lien nommé. Pour un autre site, `link_url` n’a ni chaîne de requête ni #ancre. Les liens vers un endroit de la même page (#ancre) ne sont pas suivis.

## 9. Comment cette spécification est appliquée

- **À la construction,** le `page.type`, le `page.section`, le `page.subsection`, le `page.name` et le `page.language` de chaque page sont vérifiés par rapport aux listes permises de `src/config/analytics.ts`. Une page qui enfreint une règle fait échouer la construction.
- **Dans le navigateur, hors production,** chaque envoi est vérifié : un nom d’événement absent de la section 8, ou une clé interdite de la section 4, affiche un avertissement dans la console.
- **Sur tout le site,** un test charge chaque page dans les deux langues et vérifie que chaque page française envoie le même `page.name` et le même `content.title` que sa jumelle anglaise.

Pour ajouter une valeur ou un événement : l’ajouter d’abord à la liste permise, puis à ce document et à la SDR, puis l’utiliser.

## 10. Historique des modifications

| Version | Date | Modification |
|---|---|---|
| 1.9 | 2026-12-08 | Nouvelle section 6.11 : les clés proposées pour une application mobile `app.platform`, `app.version`, `app.osVersion`, `app.deviceType` et deux événements proposés, `push notification opened` et `deep link opened`. Rien n’y est envoyé par le site |
| 1.8 | 2026-11-29 | Les articles de nouvelles gagnent `content.name` et `content.characterCount`. Les événements vidéo gagnent `video_name`, `video_id`, `video_author`, `video_subject`, `video_publish_date` (GA4) et `media.producerName`, `media.author`, `media.subject`, `media.publishDate`, `media.secondsWatched`; `media complete` porte maintenant `media.milestone` 100. Nouveau `campaign.trackingCode`, tiré du paramètre d’adresse `cid`. Les promotions et la demande par le formulaire de contact sont décrites (sections 6.9 et 6.10); elles étaient déjà envoyées |
| 1.7 | 2026-11-29 | Les noms de liens viennent maintenant aussi du wiki (en-tête, pied de page, page d’accueil, texte des pages de contenu; zones `home` et `body`). Ajout de `file_download` / `file downloaded` et de `outbound_click` / `exit link clicked` |
| 1.6 | 2026-11-29 | `page.section` dit maintenant de quel site il s’agit (`wiki`, `shop`, `media`); nouvelle `page.subsection` (sur le wiki, l’ancienne section); les noms de page du wiki commencent par `wiki:`; nouvelle `page.urlClean`. [Props](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/prop) et eVars Adobe renumérotées par blocs thématiques (voir la SDR) |
| 1.5 | 2026-11-28 | Ajout de `page_scroll` / `page scrolled` sur chaque page, de `previousPage` (pourcentage vu de la page précédente) et de la recherche sur le site |
| 1.4 | 2026-11-24 | Ajout de `link_click` / `link clicked` et des champs de nom de lien sur les événements existants |
| 1.3 | 2026-11-02 | Sections renommées (basics, process, implementation, data-quality, case-studies, about) |
| 1.2 | 2026-11-02 | `page.path` est la vraie adresse, dans la langue de la page; adresses françaises introduites |
| 1.1 | 2026-10-29 | Ajout de `page.language`, `user.browserLanguage`, `user.languageMatch` et de l’événement du sélecteur de langue |
| 1.0 | 2026-10-29 | Première version |
