---
title: "Gestion du consentement : ce que font les balises avant et après le choix du visiteur"
description: "La mécanique du consentement dans une mise en œuvre d’analytique : un seul choix enregistré, une valeur par défaut définie avant le chargement de toute balise, et ce que font le Web SDK d’Adobe et les balises Google quand un visiteur accepte, refuse ou n’a pas encore choisi. Et ce que fait ce site aujourd’hui."
pubDate: 2026-11-15
updatedDate: 2026-11-29
category: Pratique d’analytique
tags: [consentement, confidentialité, Web SDK, mode Consentement, Google Tag Manager, GA4, AQ]
platform: Both
order: 3
---

**Le consentement est un comportement des balises, pas un bandeau.** Le bandeau ne fait que recueillir une réponse. La mise en œuvre, c’est ce que chaque balise fait de cette réponse, et ce qu’elle fait avant d’en avoir une. Cette page couvre cette mécanique pour le Web SDK d’Adobe et les balises Google. C’est la dernière étape du volet 2 de la [carte de mise en œuvre](/fr/processus/carte-de-mise-en-oeuvre/).

<div class="panel info">

Je suis un praticien de l’analytique, pas un avocat. La règle de consentement qui s’applique à un site est une décision qui revient à la personne responsable de la confidentialité, avec un avis juridique. Cette page part de cette décision et montre comment la réaliser. La décision pour ce site se trouve dans [la règle que ce site suivra](#la-règle-que-ce-site-suivra); la mécanique qui suit vaut pour n’importe quelle règle.

</div>

## La conception en un coup d’œil

| Moment | Web SDK d’Adobe | Balises Google (mode Consentement) |
|---|---|---|
| Avant le choix du visiteur | `defaultConsent` décide : `in` envoie, `pending` retient les événements, `out` les rejette | L’état de consentement par défaut décide; il est défini avant le chargement de toute balise |
| Le visiteur accepte | `setConsent` avec `general: "in"` | Mise à jour du consentement à `granted` |
| Le visiteur refuse | `setConsent` avec `general: "out"` | Le consentement reste à `denied`, ou y est mis à jour |
| Le visiteur revient | Rappeler `setConsent` à chaque page | Envoyer la mise à jour le plus tôt possible à chaque page |

Les deux outils suivent le même modèle en deux temps : une valeur par défaut pour le visiteur inconnu, puis une mise à jour une fois que le visiteur a répondu.

## D’abord, décider de la règle

Les balises peuvent faire ce que l’organisation décide. La décision, elle, découle des lois et des politiques sur la protection des renseignements personnels; sa place est donc dans le registre de gouvernance et de confidentialité décrit à la page [Processus](/fr/processus/#lensemble-documentaire), pas dans le gestionnaire de balises.

Pour la loi fédérale canadienne, les lignes directrices du Commissariat à la protection de la vie privée donnent les questions auxquelles répondre. Le consentement doit être valable : les gens comprennent quels renseignements sont recueillis, avec qui ils sont partagés, à quelles fins, et quel est le risque de préjudice. Toute collecte qui n’est pas nécessaire pour fournir le service exige un choix clair et facile d’accès.

Le consentement explicite est généralement exigé quand les renseignements sont sensibles, quand la collecte dépasse ce à quoi une personne s’attendrait raisonnablement, ou quand elle crée un risque résiduel important de préjudice grave. Les gens doivent pouvoir retirer leur consentement ([CPVP : lignes directrices pour l’obtention d’un consentement valable](https://www.priv.gc.ca/en/privacy-topics/collecting-personal-information/consent/gl_omc_201805/), en anglais; une version française est offerte sur le site du Commissariat)..

Les lois provinciales et étrangères peuvent ajouter des exigences; le registre devrait donc consigner la règle pour chaque endroit où le site exerce ses activités. Ce dont la mise en œuvre a besoin tient en peu de mots : pour chaque finalité (analytique, publicité), la valeur par défaut avant un choix est-elle **recueillir**, **retenir** ou **ne pas recueillir**?

## La règle que ce site suivra

<div class="panel warn">

**Conçue, pas construite.** Il n’y a pas encore de bandeau de consentement. Cette section est la règle selon laquelle il sera construit. [Ce que fait ce site aujourd’hui](#ce-que-fait-ce-site-aujourdhui) dit ce qui se passe maintenant.

</div>

### Trois catégories

Les outils de consentement (p. ex. OneTrust) classent les balises d’un site en catégories que le visiteur peut accepter ou refuser. Ce site en utilise trois.

| Catégorie | Ce qu’elle couvre | Le visiteur peut-il la refuser? |
|---|---|---|
| Obligatoire (strictement nécessaire) | Ce dont le site a besoin pour fonctionner, y compris un identifiant client sur le site lui-même quand les visiteurs pourront ouvrir une session | Non |
| Analytique | Adobe Analytics par le Web SDK, GA4, l’ECID, et la copie d’un identifiant client envoyée à ces outils | Oui |
| Marketing | Les balises de publicité et de personnalisation | Oui |

### Ce qui se charge

- **Le visiteur refuse l’analytique et le marketing :** ni Adobe Tags (Launch) ni Google Tag Manager (GTM) ne se charge.
- **Le visiteur accepte l’analytique seulement :** les gestionnaires de balises se chargent, et seules les balises d’analytique se déclenchent.
- **Le visiteur accepte les deux :** tout se déclenche.

Comme les gestionnaires de balises peuvent ne jamais se charger, le bandeau ne peut pas se trouver dans l’un d’eux. Il vit dans le code de la page elle-même, qui garde l’unique choix enregistré et décide s’il faut charger les gestionnaires de balises.

### Avant que le visiteur choisisse

Ce qui se passe avant un choix dépend de l’endroit où se trouve le visiteur et de la catégorie.

| Lieu du visiteur | Analytique avant un choix | Marketing avant un choix |
|---|---|---|
| Québec, UE, ailleurs ou inconnu | Désactivée jusqu’à l’acceptation | Désactivé jusqu’à l’acceptation |
| Reste du Canada, États-Unis | Activée jusqu’au refus | Activé jusqu’au refus |
| Royaume-Uni | Activée jusqu’au refus | Désactivé jusqu’à l’acceptation |

- **Le lieu vient de la plateforme d’hébergement.** Cloudflare, qui héberge ce site, fournit la région du visiteur au site avec chaque requête. On ne demande rien au visiteur.
- **C’est un choix de politique du propriétaire du site, pas un avis juridique.** Savoir si une règle satisfait la loi qui s’applique à un visiteur revient à la personne responsable de la confidentialité, avec un avis juridique. Les lignes peuvent changer sans que la mécanique ci-dessous change.
- **Quand la réponse est inconnue, la ligne la plus stricte s’applique** : un visiteur dont le lieu est illisible est donc traité comme dans les régions où il faut accepter d’abord.

### Global Privacy Control

Un signal Global Privacy Control (GPC) est un réglage du navigateur qui indique à tous les sites que le visiteur ne veut pas que ses données soient vendues ou partagées ([globalprivacycontrol.org](https://globalprivacycontrol.org/)). Ce site le traite comme un refus de la catégorie **marketing**, partout.

- **Le marketing est désactivé pour un visiteur dont le navigateur envoie le signal,** où qu’il se trouve. Pour le marketing, le tableau par lieu ne s’applique pas à lui.
- **Pour le marketing, il l’emporte aussi sur le bandeau.** Tant que le signal est actif, un clic sur Accepter n’active pas le marketing. Le bandeau indique au visiteur que le marketing est désactivé parce que son navigateur l’a demandé.
- **L’analytique n’est pas touchée.** Le GPC porte sur la vente et le partage de données personnelles, ce que couvre la catégorie marketing. L’analytique suit le tableau par lieu et le choix du visiteur dans le bandeau, avec ou sans le signal.
- **La catégorie obligatoire n’est pas touchée.** Le site fonctionne quand même.
- **Il est respecté partout, pas seulement là où une loi l’exige.** Sa force juridique vient de lois de certains États américains, dont la Californie; à ma connaissance, aucune loi canadienne ne l’exige. Le respecter dans toutes les régions permet de garder une seule règle.
- **Tous les navigateurs ne peuvent pas l’envoyer.** Safari, p. ex., ne prend pas en charge le GPC au moment d’écrire ces lignes (le tableau des navigateurs de la page MDN ci-dessous indique lesquels le font). L’absence de signal n’est pas un consentement : ces visiteurs voient le tableau par lieu et le bandeau, comme tout le monde.
- **Comment le tester :** quand le signal est actif, `navigator.globalPrivacyControl` vaut `true` dans le navigateur et chaque requête porte l’en-tête `Sec-GPC: 1` ([MDN : globalPrivacyControl](https://developer.mozilla.org/fr/docs/Web/API/Navigator/globalPrivacyControl)). Chargez une page avec le signal actif et confirmez qu’aucune balise marketing ne se déclenche pendant que l’analytique se comporte comme le dit le tableau; refaites le test sans le signal.

### L’événement de choix de consentement

Le nom de la page est consigné là où un visiteur accepte ou refuse, pour que les analystes voient quelles pages attirent des refus.

- **Un refus est envoyé comme un seul événement d’analytique avec la page vue de cette page,** puis le suivi cesse pour les événements et les pages suivants.
- **Cela n’est possible que là où le suivi était actif avant le choix.** Dans les régions du tableau où il faut accepter d’abord, rien n’est chargé avant l’acceptation : un visiteur qui refuse là-bas ne peut donc pas être compté.
- L’événement est proposé sous le nom [`event16`](/fr/mise-en-oeuvre/sdr/#event16) (« Consent choice ») dans la [SDR](/fr/mise-en-oeuvre/sdr/). Il n’est pas encore envoyé.

### Identifiants

- **L’ECID relève de la catégorie analytique.** Un visiteur qui refuse l’analytique avant le chargement de tout gestionnaire de balises n’en reçoit jamais. Là où le suivi est actif jusqu’au refus, un ECID peut exister dès la première page; après un refus, plus rien n’est envoyé, ce qui veut dire que les balises sont bloquées, comme décrit plus bas.
- **Un identifiant client est obligatoire sur le site lui-même,** et sa copie dans les outils d’analytique relève de la catégorie analytique. Il n’est envoyé aux outils que tant que l’analytique est activée.
- Aucun des deux ne doit être associé à des données identifiantes dans les outils d’analytique ([BR-10](/fr/mise-en-oeuvre/besoins-d-affaires/)).

### Comment cela s’applique aux deux outils

- **Web SDK d’Adobe.** Là où l’analytique est activée jusqu’au refus, le SDK démarre avec `defaultConsent: "in"` et le bandeau appelle `setConsent` avec `out` en cas de refus. Là où elle est désactivée jusqu’à l’acceptation, le SDK n’est pas chargé avant que le visiteur accepte.
- **Balises Google.** La règle : plus rien n’est envoyé après un refus. Ce que cela demande dépend du moment où le visiteur refuse :
  - **Refus avant tout chargement** (les régions où l’analytique est inactive jusqu’à l’acceptation). Les balises ne se chargent jamais; rien n’est donc envoyé. C’est le mode Consentement de base de Google.
  - **Refus après le chargement des balises** (les régions où l’analytique est active jusqu’au refus). Le seul événement de choix de consentement est envoyé, puis il faut empêcher les balises de se déclencher, pour le reste de cette page et sur toutes les pages suivantes. Mettre à jour l’état du consentement ne suffit pas : Google indique qu’une fois le consentement refusé, une balise déjà en marche peut encore envoyer des mesures sans témoins ([Google : mode Consentement](https://developers.google.com/tag-platform/security/concepts/consent-mode?hl=fr)).
  - **C’est une conception qui reste à prouver.** Le test consiste à observer le réseau avant le choix, après le choix et sur la page suivante.

  La mécanique ci-dessous précise ce que fait chaque réglage.

## Web SDK d’Adobe

Le Web SDK a un réglage pour le visiteur inconnu et une commande pour la réponse du visiteur.

**`defaultConsent`** se définit à la configuration du SDK et accepte trois valeurs ([Adobe : defaultConsent](https://experienceleague.adobe.com/en/docs/experience-platform/collection/js/commands/configure/defaultconsent), en anglais) :

| Valeur | Avant le choix du visiteur |
|---|---|
| `in` | La collecte fonctionne normalement jusqu’à ce que le visiteur refuse |
| `pending` | Les événements sont retenus dans le navigateur jusqu’à ce que le visiteur accepte |
| `out` | Les événements sont rejetés jusqu’à ce que le visiteur accepte |

**`setConsent`** transmet au SDK la réponse du visiteur ([Adobe : setConsent](https://experienceleague.adobe.com/en/docs/experience-platform/collection/js/commands/setconsent), en anglais) :

```js
alloy("configure", { datastreamId: "…", orgId: "…", defaultConsent: "pending" });

// Quand le visiteur accepte (utiliser "out" quand il refuse) :
alloy("setConsent", {
  consent: [{ standard: "Adobe", version: "1.0", value: { general: "in" } }]
});
```

Trois détails comptent en pratique :

- **Le SDK ne peut pas vous dire quel choix est enregistré.** Il n’offre aucun moyen de récupérer le consentement; Adobe suggère donc d’appeler `setConsent` à chaque chargement de page pour qu’il reste en phase avec votre bandeau. Il ne fait un appel au serveur que lorsque le choix change (même page setConsent).
- **`in` avec un bandeau recueille avant la réponse.** Avec `defaultConsent: "in"`, un ECID est généré et au moins une requête est envoyée avant qu’un visiteur puisse refuser. Si le consentement est exigé d’abord, Adobe recommande `pending` ([Adobe : consentement et identité dans la collecte de données](https://experienceleague.adobe.com/en/docs/experience-platform/collection/identity/consent), en anglais).
- **Dans Adobe Tags, c’est un réglage, pas du code.** L’extension Web SDK comporte une section de consentement où le consentement par défaut se règle à Out ou à Pending ([Adobe : configurer le consentement avec le Web SDK](https://experienceleague.adobe.com/en/docs/platform-learn/implement-web-sdk/consent-management/setup-consent), en anglais).

## Balises Google

La version de Google s’appelle le mode Consentement. Elle comporte les deux mêmes étapes : définir un état de consentement par défaut avant que le visiteur donne son consentement, puis le mettre à jour quand il interagit avec le bandeau ([Google : configurer le mode Consentement sur les sites Web](https://developers.google.com/tag-platform/security/guides/consent?hl=fr)). L’exemple ci-dessous est au niveau de la page (gtag.js). Dans Google Tag Manager, l’état du consentement se définit avec un modèle de consentement sur le déclencheur Initialisation du consentement (même page de Google).

```js
window.dataLayer = window.dataLayer || [];
function gtag(){ dataLayer.push(arguments); }

// Avant l’extrait de Google Tag Manager :
gtag("consent", "default", {
  ad_storage: "denied", ad_user_data: "denied",
  ad_personalization: "denied", analytics_storage: "denied"
});

// Quand le visiteur accepte l’analytique :
gtag("consent", "update", { analytics_storage: "granted" });
```

- **L’ordre est capital.** Dans l’exemple au niveau de la page, la valeur par défaut doit s’exécuter avant le chargement du gestionnaire de balises. L’exemple de Google prévient que si le code de consentement est appelé dans le désordre, les valeurs par défaut ne fonctionneront pas (même page de Google).
- **Quatre types de consentement couvrent la mesure et la publicité.** GA4 dépend d’`analytics_storage` : quand il est refusé, Google Analytics ne lit ni n’écrit de témoins d’analytique propriétaires ([Google : aperçu du mode Consentement](https://developers.google.com/tag-platform/security/concepts/consent-mode?hl=fr)).
- **De base ou avancé, c’est un choix de politique.** En mode Consentement de base, les balises Google ne se chargent pas tant que le visiteur n’a pas interagi avec le bandeau, et rien n’est envoyé avant le consentement. En mode avancé, les balises se chargent avec les valeurs par défaut et, tant que le consentement est refusé, elles envoient des mesures sans témoins (même page d’aperçu). Le registre devrait préciser lequel l’organisation a choisi, parce que « rien n’est envoyé » et « des mesures sans témoins sont envoyées » sont deux promesses différentes faites au visiteur. Pour ce site, la règle ci-dessus correspond au mode de base en cas de refus.

## Règles pour la mise en œuvre

Voici les normes que j’inscrirais dans la spécification de la couche de données et dans le gestionnaire de balises.

1. **Un seul choix enregistré alimente tous les outils.** Le bandeau consigne une seule fois la réponse du visiteur. Adobe et Google la lisent tous les deux. Deux outils ne doivent jamais se contredire au sujet du même visiteur.
2. **Les valeurs par défaut se chargent en premier.** L’ordre de chargement devient : valeurs par défaut du consentement, puis couche de données, puis gestionnaires de balises. L’[ordre de chargement](/fr/mise-en-oeuvre/specification-couche-de-donnees/#3-ordre-de-chargement) de ce site gagnerait une étape au début.
3. **Refuser est aussi facile qu’accepter,** et un visiteur peut changer sa réponse plus tard à partir d’un lien présent sur chaque page.
4. **Le choix n’est pas un renseignement personnel dans la couche de données.** On consigne l’état du consentement par finalité (`granted` ou `denied`), jamais quoi que ce soit qui identifie le visiteur.
5. **Les états de consentement sont des cas de test.** Chaque version est vérifiée dans chacun des états ci-dessous.

## Ce que l’AQ vérifie

| État | Le Web SDK d’Adobe devrait | Les balises Google devraient |
|---|---|---|
| Aucun choix encore | Ne rien envoyer si la valeur par défaut est `pending` ou `out` | Ne rien envoyer (de base), ou seulement des mesures sans témoins (avancé) |
| Accepté | Envoyer les événements retenus, s’il y en a, puis recueillir normalement | Envoyer toutes les données de mesure et écrire les témoins |
| Refusé | N’envoyer aucun événement | Ne lire ni écrire aucun témoin d’analytique |
| Passage d’accepté à refusé | Cesser de recueillir à partir de ce moment | Recevoir une mise à jour à `denied` |
| Visiteur qui revient | Se comporter selon le choix enregistré, sans bandeau | Même chose |

Pour Google, Tag Assistant montre la valeur par défaut et la mise à jour comme des événements de consentement, et indique si chaque paramètre a été défini ([Google : dépanner le mode Consentement](https://developers.google.com/tag-platform/security/guides/consent-debugging?hl=fr)). Pour Adobe, le panneau réseau du navigateur montre si une requête a quitté la page. Le « consentement refusé » figure déjà dans la liste des [cas limites d’AQ](/fr/processus/#normes-dassurance-qualité) de ce site.

## Ce que fait ce site aujourd’hui

<div class="panel warn">

**Ce site n’a pas encore de bandeau de consentement, et il devrait en avoir un.** La conception ci-dessus est celle selon laquelle il sera construit, et rien de la règle de la section précédente n’est construit. D’ici là, voici exactement ce qui se passe.

</div>

| Outil | Aujourd’hui | Ce que la conception change |
|---|---|---|
| Web SDK d’Adobe | Configuré avec `defaultConsent: "in"` pour tous les visiteurs. Les requêtes vont à une doublure de l’Edge Network sur ce domaine et n’atteignent jamais Adobe. Le témoin d’identité du SDK contient un identifiant inventé | `in` jusqu’au refus, ou pas chargé avant l’acceptation, selon le lieu du visiteur, et `setConsent` à partir du bandeau |
| Google Tag Manager et GA4 | Le conteneur se charge sur chaque page pour tous les visiteurs, sans valeurs par défaut de consentement, et envoie ses données à une vraie propriété GA4 | Chargé ou non selon le lieu et le choix du visiteur, des valeurs par défaut de consentement avant le conteneur, et une mise à jour à partir du bandeau |
| Couches de données | Rien qui identifie directement une personne dans aucun champ, vérifié à la compilation | Inchangé, plus un état de consentement par finalité |
| Lieu, Global Privacy Control, événement de choix de consentement | Rien de tout cela n’existe. Tous les visiteurs sont traités pareil | La règle ci-dessus |

Le côté Adobe ne recueille donc rien de réel, mais le côté Google, oui, sans demander d’abord. C’est à cause de cet écart que cette page porte l’état « en partie construit » sur la carte : la norme est rédigée, et la construction est la prochaine étape.
