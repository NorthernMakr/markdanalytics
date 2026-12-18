---
title: Tester l’Adobe Web SDK sans compte Adobe
description: Comment ce site fait tourner le vrai Web SDK d’Adobe contre une doublure de l’Edge Network, pour construire, envoyer et inspecter chaque requête XDM sans qu’aucune donnée n’atteigne Adobe.
pubDate: 2026-10-29
updatedDate: 2026-11-29
category: Web SDK
tags: [Web SDK, alloy.js, XDM, Edge Network, Adobe Analytics]
platform: Adobe
---

Pour s’exercer à une implémentation Web SDK, il faut normalement une organisation Adobe et un flux de données (datastream) avant d’envoyer le moindre événement, plus un schéma si les données vont vers Experience Platform ou CJA. Pour Adobe Analytics seulement, aucun schéma personnalisé n’est nécessaire ([Adobe : configurer Analytics avec le Web SDK](https://experienceleague.adobe.com/fr/docs/platform-learn/implement-web-sdk/applications-setup/setup-analytics)).

Ce site se passe de tout cela. Il exécute la vraie bibliothèque Web SDK d’Adobe, mais la pointe vers une petite doublure de l’Edge Network d’Adobe hébergée sur ce domaine. Le SDK se comporte exactement comme en production : il construit les données XDM, gère l’identité, dépose ses témoins et fait de vraies requêtes réseau. Ces requêtes ne quittent simplement jamais markdanalytics.ca.

C’est une solution de rechange, faute d’accès à un compte Adobe, et non une architecture recommandée. La [carte de mise en œuvre](/fr/processus/carte-de-mise-en-oeuvre/#le-côté-adobe-de-ce-site-est-une-solution-de-rechange) montre quelles parties d’une vraie mise en œuvre Adobe elle remplace.

## Les pièces

| Pièce | Emplacement | Rôle |
|---|---|---|
| Web SDK (`alloy.js` 2.36.1) | `/vendor/alloy-2.36.1.min.js` | La bibliothèque d’Adobe, hébergée ici, non modifiée |
| Script passerelle | `/lab/websdk-bridge.js` | Transforme les événements `adobeDataLayer` en appels `sendEvent` avec XDM, le travail que ferait normalement une règle Adobe Tags |
| Edge Network simulé | `markdanalytics.ca/ee/*` (un Cloudflare Worker) | Répond aux requêtes du SDK comme le ferait l’Edge d’Adobe |
| Journal, onglet Web SDK | En bas à droite de chaque page | Affiche chaque requête construite par le SDK et sa destination |

## Le parcours d’une requête

1. Une page envoie un événement dans l’Adobe Client Data Layer, p. ex. `adobeDataLayer.push({ event: "cart add", productListItems: [...] })`.
2. La passerelle le convertit en XDM et appelle `alloy("sendEvent", { xdm, data })`.
3. Le SDK enrichit les données de ses champs automatiques (`device`, `environment`, `placeContext`, `timestamp`, `implementationDetails`) et exécute `onBeforeEventSend`, qui copie le contenu final dans le journal.
4. Le SDK fait un POST vers `https://markdanalytics.ca/ee/v1/interact`, parce que `edgeDomain` désigne ce site plutôt que le domaine par défaut d’Adobe, `edge.adobedc.net`.
5. Le Worker répond par une réponse Edge minimale : un ECID dans un handle `identity:result`, et un handle `state:store` pour que le SDK écrive son témoin `kndctr_…_identity`, comme il le ferait avec Adobe. Il renvoie aussi ce qu’il a reçu.

Du point de vue du SDK, il parle à l’Edge Network.

## La configuration

```js
alloy("configure", {
  datastreamId: "lab-mock-datastream-0000",   // valeur fictive, jamais vérifiée
  orgId: "MARKDLAB000000000000000@AdobeOrg",  // valeur fictive
  edgeDomain: location.hostname,              // envoyer à ce site, pas à Adobe
  defaultConsent: "in",
  clickCollectionEnabled: false,              // seulement les événements envoyés par le site
  onBeforeEventSend: (content) => {
    // copier content.xdm et content.data dans le journal
  },
});
```

Les identifiants sont fictifs parce que rien ne les valide. L’Edge simulé accepte n’importe quel flux de données.

## Correspondance XDM

Les événements de commerce utilisent les champs XDM `commerce` standards, et trois règles d’Adobe déterminent la façon de construire chaque hit :

- **Une seule liste d’événements.** Quand l’objet data contient `events`, Adobe écarte les événements qu’il aurait tirés de XDM ([Adobe : événements](https://experienceleague.adobe.com/fr/docs/analytics/implementation/vars/page-vars/events/events-overview)). Un ajout au panier nommé envoie donc `scAdd,event5` ensemble dans cette seule liste. Le champ de commerce XDM est quand même envoyé, pour un jeu de données Platform.
- **Une action de commerce est un événement de lien.** Un hit qui porte un nom de page sans type d’interaction compte comme une page vue ([Adobe : types de hits](https://experienceleague.adobe.com/fr/docs/analytics/implementation/aep-edge/hit-types)). Les consultations de produit, les ajouts au panier et les achats sont envoyés après la page vue; chacun porte donc un type d’interaction et n’ajoute aucune page vue.
- **Les produits ne voyagent jamais sans événement.** Des produits envoyés sans événement comptent une consultation de produit ([Adobe : produits](https://experienceleague.adobe.com/fr/docs/analytics/implementation/vars/page-vars/products)). Une liste affichée, une étape de la caisse et un ajout à la liste de souhaits n’ont pas d’événement Adobe; la variable des produits est donc vidée pour Analytics sur ces hits.

Une révision externe a montré qu’une version antérieure enfreignait ces trois règles. Les tests en navigateur avaient réussi, parce qu’ils vérifient ce qui est envoyé, pas la façon dont Adobe le compte. `npm run test:adoberules` applique maintenant ces règles à chaque hit de la boutique.

| Événement adobeDataLayer | `eventType` XDM | Équivalent Analytics |
|---|---|---|
| `page loaded` | `web.webpagedetails.pageViews` | page vue |
| `product viewed` | `commerce.productViews` | `prodView` |
| `cart add` | `commerce.productListAdds` | `scAdd` |
| `cart remove` | `commerce.productListRemovals` | `scRemove` |
| `cart viewed` | `commerce.productListViews` | `scView` |
| `checkout started` | `commerce.checkouts` | `scCheckout` |
| `purchase` | `commerce.purchases` + `commerce.order` | `purchase` avec `purchaseID` |
| `wishlist add` | `commerce.saveForLaters` | aucun événement de succès Analytics (la variable des produits est vidée, voir les règles ci-dessus) |
| tout le reste | `web.webinteraction.linkClicks` | appel de lien nommé d’après l’événement |

Les produits voyagent dans `productListItems` (`SKU`, `name`, `quantity`, `priceTotal`, `productCategories`). Chaque requête fixe aussi des variables Analytics directement dans `data.__adobe.analytics`, pour illustrer cette voie.

Les [eVars](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/evar) décrivent le contexte et accompagnent **chaque** requête, pages vues comme interactions : [`eVar1`](/fr/mise-en-oeuvre/sdr/#evar1) nom de page, [`eVar2`](/fr/mise-en-oeuvre/sdr/#evar2) type de page, [`eVar3`](/fr/mise-en-oeuvre/sdr/#evar3) section du site (`wiki`, `shop` ou `media`), [`eVar4`](/fr/mise-en-oeuvre/sdr/#evar4) sous-section du site (`none` quand la page n’en a pas, pour que la valeur de la page précédente ne soit pas conservée), [`eVar6`](/fr/mise-en-oeuvre/sdr/#evar6) langue de la page, [`eVar9`](/fr/mise-en-oeuvre/sdr/#evar9) adresse de la page sans décoration, [`eVar10`](/fr/mise-en-oeuvre/sdr/#evar10) adresse complète de la page, [`eVar11`](/fr/mise-en-oeuvre/sdr/#evar11) langue du navigateur. Les [props](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/prop) comptent des choses sur le hit où elles surviennent : sur les pages vues, [`prop1`](/fr/mise-en-oeuvre/sdr/#prop1) nom de page, [`prop2`](/fr/mise-en-oeuvre/sdr/#prop2) type de page, [`prop3`](/fr/mise-en-oeuvre/sdr/#prop3) section du site, [`prop4`](/fr/mise-en-oeuvre/sdr/#prop4) sous-section du site et [`prop9`](/fr/mise-en-oeuvre/sdr/#prop9) adresse de la page; sur toutes les autres requêtes, [`prop21`](/fr/mise-en-oeuvre/sdr/#prop21) (et [`eVar21`](/fr/mise-en-oeuvre/sdr/#evar21)) l’interaction (`cart add`, `media start`…), [`prop41`](/fr/mise-en-oeuvre/sdr/#prop41) le titre de la vidéo, [`prop22`](/fr/mise-en-oeuvre/sdr/#prop22) le nom du lien. Une prop et son eVar partagent un numéro partout où les deux existent. Comme chaque requête porte son propre contexte, aucun rapport ne dépend d’une valeur reportée d’un hit précédent.

## Le voir fonctionner

- **Journal → onglet Web SDK.** Chaque entrée est le contenu tel que le SDK l’a préparé juste avant l’envoi ([Adobe : onBeforeEventSend](https://experienceleague.adobe.com/fr/docs/experience-platform/collection/js/commands/configure/onbeforeeventsend)), après son propre enrichissement, étiqueté avec sa destination prévue. Ce n’est pas la preuve que quoi que ce soit a été reçu.
- **Outils de développement → Réseau**, filtré sur `/ee/` ([pas à pas, pour GA4 et Adobe](/fr/qualite-des-donnees/verifier-les-appels-danalytique-dans-devtools/)), ce qui montre les requêtes `interact` et `collect`. Ce sont les vraies requêtes POST. Le corps de la requête est le contenu du SDK. La réponse à une requête `interact` est celle de l’Edge simulé, y compris un handle `lab:received` qui renvoie ce qui est arrivé; une requête `collect` reçoit une réponse vide (204).
- **Adobe Experience Platform Debugger.** L’extension de navigateur voit les appels de la même façon.
- **Témoins.** Après la première requête, cherchez `kndctr_MARKDLAB000000000000000_AdobeOrg_identity` sous Application → Cookies. Sa valeur est encodée dans le format qu’attend le SDK Web, ce qui permet au SDK de considérer le visiteur comme identifié et d’utiliser `sendBeacon`; l’ECID qu’elle contient est un faux, inventé par la simulation.

## Modes

Le comportement est réglé par la variable de construction `PUBLIC_WEBSDK_MODE` :

| Mode | Comportement |
|---|---|
| `mock` (par défaut) | Vrai SDK, requêtes traitées par la doublure Edge du site |
| `cancel` | Le vrai SDK construit et consigne chaque requête, puis `onBeforeEventSend` renvoie `false` : rien n’est envoyé |
| `live` | Vrais identifiants de flux et d’organisation; les données vont chez Adobe |
| `off` | Web SDK non chargé |

## Ce que ça ne peut pas montrer

Un Edge simulé valide le côté client d’une implémentation : la forme des données, le moment des événements, le comportement de l’identité et la correspondance entre la couche de données et XDM. Tout ce qui se passe du côté d’Adobe reste hors de portée :

- **Aucun traitement du flux de données.** Les correspondances Data Prep, les remplacements de flux et la validation du schéma ne s’exécutent pas : un champ XDM absent de votre schéma ne sera pas signalé.
- **Aucun rapport.** Rien n’atteint Analytics, Customer Journey Analytics ou Platform.
- **Aucune personnalisation.** Les décisions de Target et de Journey Optimizer exigent le vrai Edge.
- **Fausse identité.** L’ECID est aléatoire et n’a de sens que pour ce site.
- **Réglages des variables.** L’expiration et l’attribution des eVars, le cheminement des props et les classifications sont des réglages de la suite de rapports. La simulation montre ce que porte chaque requête, pas comment Adobe l’attribue ou en fait rapport. Les réglages visés (eVars de contexte : n’expirent jamais, attribution à la plus récente; les eVars de page précédente, d’interaction et de lien ont leurs propres réglages dans la SDR) restent à vérifier dans une vraie suite de rapports.
- **La vidéo est simplifiée.** Les événements média partent comme appels de lien, pas par la collecte Streaming Media d’Adobe.

Pour tout cela, la même passerelle fonctionne telle quelle en mode `live`, dès qu’un vrai flux de données existe.

## Pour aller plus loin

- [Installer le Web SDK avec la bibliothèque JavaScript](https://experienceleague.adobe.com/fr/docs/experience-platform/collection/js/install/library)
- [Configuration de `edgeDomain`](https://experienceleague.adobe.com/fr/docs/experience-platform/collection/js/commands/configure/edgedomain)
- [Configuration de `onBeforeEventSend`](https://experienceleague.adobe.com/fr/docs/experience-platform/collection/js/commands/configure/onbeforeeventsend)
