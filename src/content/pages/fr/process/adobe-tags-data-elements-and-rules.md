---
title: "Adobe Tags (Launch) : créer des éléments de données et des règles"
description: "Comment je crée des éléments de données et des règles dans Adobe Experience Platform Tags pour une mise en œuvre du Web SDK, l’équivalent avec l’extension Analytics classique et les bonnes pratiques que je suis pour les règles, avec la raison de chacune."
pubDate: 2026-12-10
category: Pratique d’analytique
tags: [Adobe Tags, Launch, éléments de données, règles, Web SDK, Adobe Analytics]
platform: Adobe
---

**Les éléments de données disent d’où vient une valeur. Les règles disent quand l’envoyer et quoi envoyer.** Tout le reste d’une propriété Tags sert ces deux pièces. Adobe a renommé Launch en Adobe Experience Platform Tags, et la plupart des praticiens disent encore Launch, donc cette page emploie les deux noms.

Cette page détaille les cases « Éléments de données » et « Règles » du flux 2 de la [carte de mise en œuvre](/fr/processus/carte-de-mise-en-oeuvre/). Le [processus de mise en œuvre du Web SDK](/fr/processus/mise-en-oeuvre-du-sdk-web/) place ces étapes dans l’ordre, des accès jusqu’à la publication. Cette page porte sur la façon de bien les construire.

<div class="panel warn">

**Ce site n’a pas de propriété Tags.** Je n’ai pas de compte Adobe pour ce site, donc un script passerelle fait ce que feraient les règles ci-dessous, et un substitut de l’Edge Network reçoit les requêtes ([comment ça fonctionne](/fr/qualite-des-donnees/tester-adobe-web-sdk-sans-compte-adobe/)). La dernière section de cette page associe chaque règle à ce script. Les règles décrites ici sont celles que je construirais dans une vraie propriété.

</div>

## Trois pièces de base

| Pièce | Répond à | Exemple dans la conception de ce site |
|---|---|---|
| Extension | Quelle bibliothèque et quel outil | Adobe Client Data Layer, Adobe Experience Platform Web SDK |
| Élément de données | D’où vient cette valeur? | `page.name` dans la couche de données |
| Règle | Quand quelque chose se produit-il, et qu’envoie-t-on? | Quand `cart add` est poussé, envoyer un événement de commerce |

Une règle a quatre parties. Les événements sont joints par OU, donc n’importe lequel lance la règle. Les conditions sont jointes par ET. Une exception est une condition NON. Les actions s’exécutent dans l’ordre que vous fixez ([Adobe : règles](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/ui/rules)).

## Éléments de données

Un élément de données est une valeur nommée que les règles et les scripts peuvent réutiliser. Adobe les décrit comme les pièces de base de votre dictionnaire de données ([Adobe : éléments de données](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/ui/data-elements)). Dans un champ de règle, on y fait référence sous la forme `%page name%`. Dans du code personnalisé, on utilise `_satellite.getVar('page name')`.

### Les types que j’utilise

- **Data layer computed state** (extension Adobe Client Data Layer) pour tout ce qui se trouve dans `adobeDataLayer`. Il renvoie l’état fusionné, ou la valeur à un chemin (p. ex. `page.name`) ([Adobe : extension Client Data Layer](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/client-data-layer/overview)). Adobe précise que le type JavaScript Variable de l’extension Core ne peut pas lire la Client Data Layer, donc c’est le type à utiliser.
- **Query string parameter** pour un code de campagne (p. ex. `cid`), et **Constant** pour les valeurs qui ne changent jamais dans un environnement.
- **Variable** (extension Web SDK) pour contenir les données à envoyer : une pour `xdm` et une pour `data`. Les règles la remplissent avec l’action Update variable, et Send event l’envoie ([Adobe : types d’éléments de données du Web SDK](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/web-sdk/data-element-types)).
- **Identity map** (extension Web SDK), quand un identifiant de client connecté entre en jeu.
- **Custom code** seulement quand rien d’autre ne peut le faire. J’y reviens plus bas.

### Comment je les configure, et pourquoi

1. **Un élément de données par clé de la couche de données, nommé d’après sa source.** `dl - page.name`, `qs - cid`, `var - xdm`. N’importe qui peut lire le nom et savoir d’où vient la valeur, et il correspond au champ « source dans la couche de données » de la [fiche de variable](/fr/processus/#documentation-des-variables). La liste des éléments de données se trie par source, donc en trouver un parmi 150 prend quelques secondes.
2. **Lire la couche de données, jamais le HTML de la page.** Un élément de données qui lit le troisième `<span>` de `.price` brise à la prochaine refonte de la page, et rien ne vous avertit. La couche de données est le contrat avec les développeurs ([pourquoi une couche de données](/fr/notions-de-base/quest-ce-quune-couche-de-donnees/)).
3. **Laisser la durée de stockage à None, sauf si le SDR dit autre chose.** Adobe offre None, Page view, Session (stockage de session jusqu’à la fermeture de l’onglet) et Visitor (stockage local, sans date de fin). La durée pendant laquelle une valeur reçoit le crédit relève de l’expiration de l’[eVar](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/evar) dans la suite de rapports, que le [SDR](/fr/mise-en-oeuvre/sdr/) consigne. La stocker aussi dans le navigateur donne deux règles de persistance qui peuvent se contredire, et le stockage Session ou Visitor écrit dans le navigateur du visiteur, ce qui est une question de [consentement](/fr/processus/gestion-du-consentement/).
4. **Fixer une valeur par défaut seulement quand le SDR en nomme une.** Adobe souligne que les outils traitent une valeur vide de façons différentes, et que certaines équipes envoient une valeur de remplacement (p. ex. « none »). Ce site le fait volontairement pour la sous-section (`none` dans [eVar4](/fr/mise-en-oeuvre/sdr/#evar4) et [prop4](/fr/mise-en-oeuvre/sdr/#prop4)), pour qu’un appel ne garde pas la valeur d’une page précédente. Quand le SDR ne nomme aucune valeur par défaut, une valeur vide reste vide, pour qu’une valeur manquante paraisse comme un trou et ne se cache pas derrière une valeur de remplacement.
5. **Corriger la casse à la source.** L’option qui force les minuscules fonctionne, mais une valeur qui arrive dans la mauvaise casse est un défaut de la couche de données. Si la balise la corrige en silence, le défaut atteint quand même tous les autres outils qui lisent la couche de données, GTM compris.
6. **Garder le code personnalisé court, et toujours renvoyer une valeur.** Sans `return`, un élément de données en code personnalisé donne `undefined`, et Tags se rabat sur une valeur stockée, puis sur la valeur par défaut (même page d’Adobe). Le code personnalisé cache aussi de la logique à quiconque lit la spécification, donc chacun reçoit un commentaire qui dit pourquoi il existe et quelle ligne du SDR il sert.
7. **Supprimer ce que rien n’utilise.** Adobe note qu’un élément de données auquel aucune règle ne fait référence n’est chargé sur aucune page. Il encombre quand même la liste et mêle la personne suivante, donc il passe dans la revue périodique avec les variables retirées.

## Règles pour une propriété Web SDK

Avec le Web SDK, la plupart des règles suivent un même modèle : un événement de la couche de données lance la règle, Update variable construit les données, et Send event les envoie.

| Règle | Événement | Actions |
|---|---|---|
| `websdk - page loaded - send page view` | Data layer push : `page loaded` | Update variable : `web.webPageDetails` (nom, URL, section du site) et les eVars et props de la page dans `data`. Send event, type `web.webpagedetails.pageViews` |
| `websdk - product viewed - send` | Data layer push : `product viewed` | Update variable : `commerce.productViews.value` = 1, `productListItems`, un type d’interaction web, `prodView` dans la liste d’événements. Send event |
| `websdk - cart add - send` | Data layer push : `cart add` | Même forme : `commerce.productListAdds`, `scAdd` |
| `websdk - link clicked - send` | Data layer push : `link clicked` | Update variable : nom et emplacement du lien ([prop22](/fr/mise-en-oeuvre/sdr/#prop22)/[eVar22](/fr/mise-en-oeuvre/sdr/#evar22), [prop23](/fr/mise-en-oeuvre/sdr/#prop23)/[eVar23](/fr/mise-en-oeuvre/sdr/#evar23)), [`event5`](/fr/mise-en-oeuvre/sdr/#event5). Send event avec **Document will unload** coché |
| `websdk - consent choice - set consent` (prévue) | Le choix fait dans le bandeau | Set consent, puis l’événement de choix de consentement |

L’action Send event prend un type d’événement, des données `xdm` et des données `data`. Les données `data` servent aux outils qui n’ont pas besoin d’un schéma XDM (p. ex. Adobe Analytics). **Document will unload** fait en sorte que l’événement atteigne le serveur même si l’utilisateur quitte la page, et Adobe prévient que DevTools peut afficher ces requêtes comme annulées alors qu’elles sont bien arrivées ([Adobe : Send event](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/web-sdk/actions/send-event)).

Les trois règles d’Adobe sur [la construction des appels](/fr/qualite-des-donnees/tester-adobe-web-sdk-sans-compte-adobe/#correspondance-xdm) s’appliquent à chaque règle ici : une seule liste d’événements par appel, un type d’interaction sur chaque appel qui n’est pas une consultation de page, et des produits seulement avec un événement.

### L’extension Analytics classique

Une propriété qui fait encore tourner AppMeasurement par l’extension Adobe Analytics a la même structure, avec trois actions au lieu de deux :

1. **Set Variables :** nom de page, eVars, props, événements et produits, à partir des éléments de données.
2. **Send Beacon :** `s.t()` compte une consultation de page et `s.tl()` non; un appel de lien demande aussi un type (personnalisé, téléchargement ou sortie) et un nom ([Adobe : extension Analytics](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/analytics/overview)).
3. **Clear Variables :** en dernier, dans chaque règle qui envoie un appel. Sans cette action, un appel de lien plus tard sur la même page porte les variables que la règle précédente a fixées. Pour les pages qui envoient plus d’un appel, Adobe conseille de compter sur les règles pour fixer et effacer les variables.

## Bonnes pratiques pour les règles

Chacune vient de quelque chose qui a mal tourné dans une vraie propriété.

1. **Nommer les règles pour que la liste se lise comme une table des matières.** J’utilise `plateforme - déclencheur - ce qu’elle fait`, comme dans le tableau plus haut, avec des noms en anglais comme toutes les valeurs d’analytique de ce site. Une propriété de 100 règles donne une longue liste, la revue d’une bibliothèque montre les noms et peu d’autre chose, et en mode débogage la console du navigateur affiche chaque règle par son nom. Un bon nom est la façon de trouver la règle qui s’est déclenchée.
2. **Un événement d’affaires, une règle, un envoi.** Si deux règles écoutent le même déclencheur et envoient toutes les deux, l’événement est compté deux fois. Quand un nouveau besoin touche un événement déjà envoyé, ajoutez-le à la règle existante au lieu d’en écrire une deuxième.
3. **Déclencher sur les événements de la couche de données, pas sur les clics ni sur le HTML de la page.** Le développeur sait quand les données sont prêtes, et l’envoi dans la couche de données le dit. Une règle de clic peut se déclencher avant que les données du produit existent, et un sélecteur CSS brise à la refonte de la page. Une règle d’appel direct (`_satellite.track('nom')`, avec un objet de détail facultatif) est un plan de secours pour un site sans couche de données, mais elle lie le code du site à Tags ([Adobe : objet satellite](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/client-side/satellite-object)).
4. **Garder les règles minces.** Les valeurs viennent des éléments de données, donc une règle dit quand et quoi, pas comment calculer une valeur. Les conditions décident de la portée (p. ex. quel type de page, quel site, etc.) et ne reconstruisent jamais une valeur.
5. **Utiliser l’ordre des règles seulement quand il compte, et rester simple.** Chaque règle a l’ordre 50 par défaut, et les numéros plus bas s’exécutent d’abord. Les règles qui ont le même numéro s’exécutent sans ordre particulier, et les règles se déclenchent dans l’ordre sans forcément finir dans le même ordre. Adobe recommande de rester entre 1 et 100 ([Adobe : règles](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/ui/rules)). Je donne un petit numéro à la règle de consentement, pour qu’elle s’exécute avant tout envoi, et je laisse les autres à 50.
6. **Activer l’exécution séquentielle des composants.** Avec l’option « Run rule components in sequence » activée dans les réglages de la propriété, les conditions et les actions d’une règle s’exécutent l’une après l’autre, et si l’une échoue ou dépasse son délai (2 000 ms par défaut), le reste de cette règle s’arrête. Sans elle, les actions asynchrones peuvent s’exécuter en parallèle (même page d’Adobe). L’exécution séquentielle fait qu’une règle se comporte comme elle se lit.
7. **Éviter les actions en code personnalisé.** Quand l’une est inévitable, elle reçoit un commentaire, une personne qui la révise et une ligne dans la spécification. Le code personnalisé, c’est là que finit la logique que personne n’a documentée.
8. **Ne pas se servir de conditions d’environnement pour garder les données de test hors de la production.** Chaque environnement Tags pointe vers son propre flux de données ([flux de données](/fr/processus/flux-de-donnees/#6-brancher-tags)), et c’est ce réglage qui tient les données de test à part.
9. **Chaque règle renvoie à une ligne du SDR.** Quand une variable est retirée, sa règle est désactivée, puis supprimée dans la bibliothèque suivante. Une règle qu’aucune ligne n’explique est un défaut.
10. **Publier par le flux des bibliothèques, et tester chaque version.** Développement, puis préproduction, puis production, avec les vérifications du [processus](/fr/processus/mise-en-oeuvre-du-sdk-web/#12-soumettre-la-bibliothèque-et-vérifier-la-préproduction). Le rappel d’Adobe s’applique : les changements ne prennent effet qu’une fois publiés.

## Tester une règle

1. Dans la console du navigateur, lancez `_satellite.setDebug(true)` et rechargez la page. La console affiche alors les événements, les conditions et les actions de chaque règle au moment où ils s’exécutent ([vérifier les appels dans DevTools](/fr/qualite-des-donnees/verifier-les-appels-danalytique-dans-devtools/#utiliser-la-console)).
2. Faites l’action une fois. Vérifiez que la règle s’est déclenchée une seule fois et qu’une seule requête a quitté la page.
3. Lisez les données envoyées en regard de la ligne du SDR : le type d’événement, la liste d’événements et chaque variable.
4. Faites une deuxième action sur la même page, et vérifiez qu’elle ne porte pas les valeurs de la première.
5. Lancez `_satellite.setDebug(false)` quand vous avez terminé, puisque le réglage reste actif dans ce navigateur.

## Sur ce site

Il n’y a pas de propriété Tags ici, donc les règles ci-dessus sont du code dans un seul script passerelle, `/lab/websdk-bridge.js`. L’utilitaire de la page pousse chaque événement dans `adobeDataLayer` et remet le même événement à la passerelle, qui construit les données `xdm` et `data` et appelle elle-même `alloy("sendEvent")`.

| Règle dans une propriété Tags | Sur ce site |
|---|---|
| Événement Data layer push | L’utilitaire `lab.adobe()` de la page, qui pousse dans `adobeDataLayer` et passe le même événement à la passerelle |
| Éléments de données | `labPage` (l’objet de page) et l’événement poussé |
| Update variable | Les fonctions de correspondance qui construisent `xdm` et `data` |
| Send event, Document will unload | `alloy("sendEvent")`, avec `documentUnloading` sur chaque appel sauf la consultation de page |
| Ordre des règles et exécution séquentielle | L’ordre du code dans un seul script |

C’est pourquoi les cases « Éléments de données » et « Règles » de la [carte de mise en œuvre](/fr/processus/carte-de-mise-en-oeuvre/) sont marquées comme simulées. Le script prouve les données envoyées; il ne peut pas montrer les réglages d’une propriété Tags, la génération de ses bibliothèques ni son flux de publication.

## Sources

- Adobe Experience League : [Éléments de données](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/ui/data-elements) · [Règles](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/ui/rules) · [Types d’éléments de données du Web SDK](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/web-sdk/data-element-types) · [Update variable](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/web-sdk/actions/update-variable) · [Send event](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/web-sdk/actions/send-event) · [Extension Client Data Layer](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/client-data-layer/overview) · [Extension Adobe Analytics](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/extensions/client/analytics/overview) · [Objet satellite](https://experienceleague.adobe.com/fr/docs/experience-platform/tags/client-side/satellite-object)
