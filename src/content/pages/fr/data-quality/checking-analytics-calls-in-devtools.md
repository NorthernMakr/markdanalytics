---
title: "Vérifier les appels d’analytique dans les outils du navigateur"
description: "Comment voir ce qu’une page envoie à Google Analytics 4 et à Adobe : les filtres à saisir dans le panneau Réseau, les quelques paramètres à lire en premier et les commandes de console qui activent le débogage d’Adobe Tags et du Web SDK."
pubDate: 2026-12-04
updatedDate: 2026-12-10
category: Surveillance de la qualité des données
tags: [AQ, DevTools, GA4, Adobe Analytics, Web SDK, tests]
platform: Both
order: 3
---

**Avant tout outil, regardez la requête.** Le panneau Réseau du navigateur montre exactement ce qui a quitté la page, peu importe ce que le gestionnaire de balises croit avoir envoyé. Il prouve ce que le navigateur a envoyé, pas ce que Google ou Adobe en ont fait ensuite.

## Préparer le panneau

1. Ouvrez les outils de développement (F12, ou Cmd+Option+I sur Mac) et choisissez **Network** (Réseau) ([Chrome : référence des fonctions du panneau Réseau](https://developer.chrome.com/docs/devtools/network/reference?hl=fr)). Selon la langue du navigateur, le panneau peut s’appeler « Réseau ».
2. Cochez **Preserve log** (Conserver le journal). Sans cela, la liste se vide à chaque chargement, et un clic qui quitte la page perd justement l’appel que vous vouliez voir.
3. Laissez **Disable cache** décoché, sauf si vous testez aussi ce qu’une première visite charge.
4. Rechargez la page, pour que la page vue soit dans la liste, puis saisissez dans la case **Filter** (Filtrer).

## Filtres à saisir

| Vous voulez | Saisir dans Filtrer | Ce que vous verrez |
|---|---|---|
| Les appels GA4 | `collect?v=2` (ou `g/collect`) | Une ligne par requête GA4, nommée `collect?v=2&tid=G-…`. Une requête peut contenir plusieurs événements : ouvrez Payload pour les voir |
| Les appels Adobe Web SDK, sur ce site | `/ee/` | Des lignes `interact` et `collect`. L’Edge factice de ce domaine y répond |
| Les appels Adobe Web SDK, ailleurs | `configId` | Chaque requête du Web SDK porte l’ID du flux de données dans son adresse |
| Les deux à la fois | `collect` | Attrape aussi les lignes `collect` d’Adobe : distinguez-les par l’adresse |

Sur un vrai site, l’adresse d’Adobe est le domaine Edge du site, ou `edge.adobedc.net`, et non `/ee/` sur le domaine de la page. `configId` fonctionne dans les deux cas. Si le site envoie GA4 par un gestionnaire de balises côté serveur, l’adresse est un sous-domaine du site : cherchez `v=2` et `tid=`.

## GA4 : quoi lire

Cliquez sur une ligne `collect?v=2…`, ouvrez **Payload** (Données utiles) et regardez sous **Query string parameters** (Paramètres de la chaîne de requête). Google ne publie pas le format de ces requêtes du navigateur : ce qui suit décrit leur allure sur ce site, et non une spécification de Google.

| Paramètre | Signifie | Vérifier |
|---|---|---|
| `tid` | ID de mesure | C’est la propriété attendue, pas une propriété d’essai |
| `en` | Nom de l’événement | `page_view`, `link_click`, `search`, `purchase`, orthographiés comme dans la [SDR](/fr/mise-en-oeuvre/sdr/) |
| `dl` | Adresse de la page | L’adresse réelle, dans la langue de la page |
| `dt` | Titre de la page | Le nom de page anglais, le même dans les deux langues (voir la note ci-dessous) |
| `ep.<nom>` | Paramètre texte | `ep.page_type`, `ep.link_name` : les valeurs de la SDR, en anglais dans les deux langues |
| `epn.<nom>` | Paramètre numérique | `epn.value`, `epn.percent_scrolled` |

**Les paramètres communs.** La balise Google du conteneur de ce site est configurée pour ajouter `page_title`, `page_name`, `page_type`, `site_section`, `site_subsection`, `page_language` et d’autres à chaque événement. Un appel qui ne porte que `dl` et `dt` n’en a aucun. Cela veut dire que le conteneur publié est plus ancien que celui du dépôt, ou que la balise s’est déclenchée avant que les données de page soient dans la couche de données. Vérifiez la version du conteneur dans Tag Manager avant de soupçonner la page.

**Le titre de la page.** GA4 lit le titre d’une page vue dans l’onglet du navigateur : une page française afficherait donc un titre français. La balise Google de ce site fixe `page_title` au nom de page anglais, et il voyage dans `dt` : `dt` devrait donc ressembler à `wiki:process:google-analytics-approach` dans les deux langues. Si `dt` montre le titre de l’onglet, le conteneur est plus ancien que celui du dépôt. Le rapport Pages et écrans a alors une ligne par page, et non une par langue.

Pour les événements avec une liste `items` (la boutique), les produits apparaissent sous forme de paramètres numérotés (p. ex. `pr1`, `pr2`, etc.). Le mode aperçu de Tag Manager et DebugView de GA4 les affichent en liste lisible : servez-vous-en quand la vue Réseau devient difficile à lire ([Google : prévisualiser et déboguer les conteneurs](https://support.google.com/tagmanager/answer/6107056?hl=fr), [Google : DebugView](https://support.google.com/analytics/answer/7201382?hl=fr)).

## Adobe : quoi lire

Cliquez sur une ligne `interact` ou `collect` et ouvrez **Payload**. Le corps est en JSON, et la partie utile se trouve sous `events[0]`.

| Où | Signifie | Vérifier |
|---|---|---|
| `events[0].xdm.eventType` | Le genre d’appel | `web.webpagedetails.pageViews` pour une page vue; un type de lien, de fichier ou de commerce pour les autres |
| `events[0].xdm.web.webPageDetails` | Nom de page, adresse, section | Le nom et la section correspondent à la couche de données |
| `events[0].xdm.web.webInteraction` | Nom et type du lien | Présent sur tout appel qui n’est pas une page vue. Un appel avec un nom de page et sans type d’interaction compte comme une page vue ([Adobe : types d’appels](https://experienceleague.adobe.com/fr/docs/analytics/implementation/aep-edge/hit-types)) |
| `events[0].data.__adobe.analytics` | [eVars](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/evar), [props](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/prop) et événements | Chaque variable a le numéro que lui donne la SDR. Une seule liste d’événements contient tous les événements de l’appel ([Adobe : correspondance des variables](https://experienceleague.adobe.com/fr/docs/analytics/implementation/aep-edge/data-var-mapping)) |

L’extension d’Adobe, [Experience Platform Debugger](https://experienceleague.adobe.com/fr/docs/experience-platform/debugger/home), énumère les mêmes appels dans une présentation plus conviviale. La mise en place de l’Edge factice de ce site est décrite dans [Tester l’Adobe Web SDK sans compte Adobe](/fr/qualite-des-donnees/tester-adobe-web-sdk-sans-compte-adobe/).

### Requête et réponse

Chaque requête du Web SDK va à l’Edge Network, qui y répond. Le point d’accès que le SDK appelle détermine ce que vous voyez dans cette réponse :

- **`interact` :** le SDK attend la réponse, parce qu’elle peut renvoyer quelque chose à la page (p. ex. l’identité, de la personnalisation, etc.). Sur ce site, la réponse contient aussi un bloc `lab:received` qui reprend ce que l’Edge simulé a reçu, pour comparer ce que la page a envoyé avec ce qui est arrivé.
- **`collect` :** le SDK envoie l’événement sans attendre. Il utilise ce point d’accès pour un événement marqué « document will unload » une fois l’identité du visiteur établie, et l’envoie avec `sendBeacon`, qui remet la requête au navigateur même si la page se ferme. Sur ce site, c’est le cas de chaque événement sauf la consultation de page, et l’Edge simulé répond par un 204 vide.

En production, la réponse vient d’Adobe, pas de ce site, et elle peut être différente : le point d’accès collect d’Adobe renvoie un 204 sans contenu quand la requête demande une réponse silencieuse, et sinon un court contenu avec un identifiant de requête ([Adobe : point d’accès collect](https://developer.adobe.com/data-collection-apis/docs/endpoints/collect/), en anglais). Dans les deux cas, une réponse réussie veut seulement dire que l’Edge Network a accepté la requête. Elle ne prouve pas que les données ont atteint une suite de rapports : le flux de données, l’association à la suite de rapports et le traitement d’Adobe viennent tous après, donc confirmez les chiffres dans les rapports d’Analytics, pas dans le navigateur.

## Utiliser la console

Le panneau Réseau montre ce qui a quitté la page. Le panneau **Console** montre pourquoi : quelle règle s’est déclenchée, ce qu’on a demandé au SDK et ce que contenait la couche de données à ce moment-là. Activez d’abord la journalisation des outils eux-mêmes, pour qu’ils vous en disent plus que les erreurs.

### Adobe Tags (Launch) : `_satellite.setDebug(true)`

Sur un site qui charge une bibliothèque Adobe Tags, tapez ceci dans la console, puis rechargez la page :

```js
_satellite.setDebug(true);
```

La console affiche alors chaque règle au moment où elle se déclenche, avec ses événements, ses conditions et ses actions, ainsi que les messages des extensions. C’est la façon la plus rapide de savoir si votre règle a roulé, et laquelle. Trois choses à savoir ([Adobe : activer la journalisation de débogage](https://experienceleague.adobe.com/fr/docs/experience-platform/collection/debugging/logging)) :

- **Le réglage reste actif.** Adobe enregistre le mode débogage de Tags dans le stockage local du navigateur pour ce site, donc il survit aux rechargements et aux redémarrages. Désactivez-le avec `_satellite.setDebug(false)` quand vous avez terminé.
- **Il ne touche que votre navigateur.** Les visiteurs ne voient rien.
- **Le Web SDK peut le contourner.** Adobe précise qu’un réglage du Web SDK (plus bas) peut couper les messages du SDK même si le mode débogage de Tags est actif. Pour les ravoir, lancez `_satellite.setDebug(false)`, puis `_satellite.setDebug(true)`.

Quelques autres commandes du même objet `_satellite` sont utiles en même temps ([Adobe : objet satellite](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/client-side/satellite-object)) :

| Tapez | Vous apprenez |
|---|---|
| `_satellite.buildInfo` | Quand la bibliothèque a été générée. Si elle est plus vieille que votre dernière publication, vous testez une bibliothèque en cache ou la mauvaise |
| `_satellite.environment` | Quelle bibliothèque d’environnement est chargée : développement, préproduction ou production |
| `_satellite.getVar('page name')` | La valeur actuelle d’un élément de données, par son nom |

### Adobe Web SDK : `alloy("setDebug")` ou `?alloy_debug=true`

Le Web SDK a sa propre journalisation, avec ou sans Tags :

```js
alloy("setDebug", { enabled: true });
```

Vous pouvez aussi ajouter `alloy_debug=true` à l’adresse de la page (`?alloy_debug=true`, ou `&alloy_debug=true` si l’adresse a déjà des paramètres). La console affiche alors ce que le SDK fait de chaque commande, y compris les requêtes qu’il envoie. Le réglage dure le temps de la session de l’onglet sur ce site : retirer le paramètre de l’adresse ne le désactive donc pas. Utilisez `alloy("setDebug", { enabled: false })` ou chargez la page avec `alloy_debug=false` (même page d’Adobe).

### Les couches de données

- **Adobe :** `adobeDataLayer` énumère chaque envoi dans l’ordre. Là où la bibliothèque Adobe Client Data Layer est chargée, `adobeDataLayer.getState()` renvoie l’état fusionné, et `adobeDataLayer.getState('page.name')` renvoie une seule valeur ([Adobe Client Data Layer](https://github.com/adobe/adobe-client-data-layer/wiki), en anglais).
- **Google :** `dataLayer` énumère chaque envoi dans l’ordre. Le mode Aperçu de Tag Manager montre les valeurs que chaque balise a lues, ce qui est plus simple que de lire le tableau ([Google : prévisualiser et déboguer des conteneurs](https://support.google.com/tagmanager/answer/6107056?hl=fr)).

### Sur ce site

Ce site n’a pas de bibliothèque Tags (un script passerelle la remplace), donc `_satellite` n’y est pas défini. Les commandes du Web SDK fonctionnent toutefois : ouvrez n’importe quelle page avec `?alloy_debug=true`, et la console affiche chaque requête que le SDK prépare. `window.labEdgeLog` contient les mêmes contenus que le Journal, et `adobeDataLayer` est un simple tableau, donc `getState()` n’y est pas offert.

## Une courte routine

1. Filtrez, rechargez et comptez : une page vue par page, pas deux.
2. Cliquez sur un lien, faites une recherche et défilez. Chaque ligne du réseau est une requête, et une requête GA4 peut contenir plusieurs événements. Ouvrez Payload et comptez les noms d’événements attendus pour chaque geste.
3. Pour chaque ligne, lisez le nom (`en` ou `eventType`), puis deux ou trois paramètres de la ligne de la SDR pour cet événement.
4. Passez la page en français. Le nom de la page, l’identifiant du produit et le nom du lien devraient être identiques à ceux de l’anglais, et `page_language` devrait passer de `en-CA` à `fr-CA`. L’adresse change, et un terme de recherche reste dans la langue saisie par le visiteur.
5. Cherchez tout ce qui identifie une personne. Une adresse, un nom ou du texte saisi dans un formulaire ne devrait jamais apparaître.

Pour les mêmes vérifications sur chaque page, de façon planifiée, servez-vous du [vérificateur de conformité à la SDR](/fr/qualite-des-donnees/verificateur-de-conformite-sdr/) : il fait à votre place ce que cette routine fait à la main.
