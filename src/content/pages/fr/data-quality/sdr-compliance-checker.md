---
title: Vérificateur de conformité à la SDR
description: Un outil qui vérifie un site web par rapport à sa référence de conception de la solution (SDR) et dresse la liste de ce qui reste à corriger. Première version, éprouvée sur la boutique et le site de nouvelles de démonstration de ce site.
pubDate: 2026-11-29
category: Surveillance de la qualité des données
tags: [assurance qualité, SDR, qualité des données, automatisation, Adobe Analytics, GA4]
platform: Both
---

**Une SDR dit ce qu’un site doit envoyer. Cet outil vérifie ce qu’il envoie réellement.** Vous lui donnez une SDR et une adresse web. Il ouvre le site dans un navigateur, enregistre ce que le site pousse dans ses couches de données et ce qu’il envoie à Adobe et à GA4, puis dresse la liste de ce qui reste à corriger. Il fait partie du volet 4, le plan de maintenance, de la [carte de mise en œuvre](/fr/processus/carte-de-mise-en-oeuvre/).

<div class="panel warn">
<p><strong>Testé sur ce site seulement.</strong> Le vérificateur n’a été testé sur aucun autre site que le mien. Si vous aimeriez l’essayer sur le vôtre, <a href="/fr/contact/">écrivez-moi</a>.</p>
</div>

## Le problème qu’il règle

Une [SDR](/fr/mise-en-oeuvre/sdr/) est une promesse. Quelques mois plus tard, personne ne sait si le site la tient encore. Un gabarit de page change, une balise est renommée, une variable cesse d’arriver sans bruit, ou une nouvelle apparaît sans que personne l’ait documentée. Vérifier à la main oblige à ouvrir des centaines de requêtes dans les outils de développement du navigateur, alors on le fait rarement, et la date de la dernière vérification est ce qui indique s’il faut se fier à un chiffre.

## Comment il fonctionne

1. **Charger la SDR.** Soit le fichier JSON de ce site, soit un classeur Excel. Les colonnes sont repérées par leur titre : la SDR d’une autre organisation dont les titres ressemblent à ceux-ci se charge donc aussi. Chaque variable peut porter une règle de vérification facultative, p. ex. « sur chaque requête, égale à `page.name` et conforme à ce motif ».
2. **Visiter le site.** Un navigateur ouvre la page de départ, suit les liens internes jusqu’à une limite de pages et fait défiler chaque page jusqu’en bas. Un fichier de parcours ajoute ce qu’un robot ne peut pas faire : ajouter au panier et passer à la caisse, lire une vidéo, faire une recherche, changer de langue.
3. **Enregistrer.** Chaque ajout à `window.dataLayer` et à `window.adobeDataLayer`, ainsi que chaque requête du Web SDK d’Adobe, d’AppMeasurement d’Adobe et de GA4, est enregistré et converti dans une forme commune.
4. **Comparer.** Chaque requête est associée à l’ajout à la couche de données qui l’a causée, puis vérifiée selon les règles.
5. **Rapporter.** Un sommaire, les éléments à corriger par ordre de priorité, un tableau de toutes les variables, les pages et les parcours couverts, et les limites. Le rapport est offert en JSON, en Markdown et en un seul fichier HTML autonome.

## Ce qu’il vérifie

| Résultat | Ce que ça signifie |
|---|---|
| **FAIL** (échec) | Une variable qui doit être envoyée est absente. Une valeur diffère de sa source dans la couche de données ou ne respecte pas son motif. Une variable est envoyée là où elle ne doit pas l’être. Une variable documentée comme en production n’a jamais été vue. |
| **PRIVACY** (vie privée) | Une valeur dans un ajout à la couche de données, une requête ou une adresse de page ressemble à un courriel, à un numéro de téléphone ou à une longue suite de chiffres. Le rapport indique où, et masque la valeur. |
| **WARN** (avertissement) | Une variable est envoyée mais ne figure pas dans la SDR. Une variable marquée Proposée est envoyée. Une variable de contexte change au sein d’une même page vue. Une variable n’a pas pu être vérifiée parce qu’aucun parcours n’a déclenché son événement. Un événement de la couche de données n’a produit aucune requête. |
| **PASS** (réussite) | La variable était présente et correcte partout où sa règle s’applique. Le rapport liste les pages et jusqu’à trois exemples de valeurs. |
| **Observée seulement** | La SDR ne donne aucune règle pour la variable : le rapport indique seulement si elle a été vue, et où. |

Tout résultat FAIL ou PRIVACY fait sortir la commande avec le code 1, ce qui peut bloquer une mise en production.

## Une vraie exécution sur ce site

Voici la deuxième de deux exécutions faites sur la même version, sur une copie locale de ce site (29 novembre 2026, SDR 1.7) : 15 pages explorées et 15 parcours (achat en boutique, retrait du panier, article de nouvelles avec vidéo, une recherche sur chacun des trois sites, une recherche sans résultat, un changement de langue, un clic sur un lien de la fiche produit, une série de clics sur des liens du wiki : un lien du menu, un lien dans le texte, un téléchargement de fichier et un lien vers un autre site, un article de nouvelles défilé jusqu’au bas avec sa vidéo lue en entier, le même article en français, une arrivée par un lien de courriel avec un code de campagne, un clic sur une promotion de la boutique, et le formulaire de contact envoyé, où le vérificateur répond lui-même à la requête du formulaire : le serveur du site ne reçoit rien et aucun courriel n’est envoyé), 237 requêtes Adobe vues. On a aussi vu 209 requêtes vers GA4 quitter le navigateur; elles sont analysées pour y repérer des données personnelles, mais pas comparées à la SDR (voir les limites plus bas), et je n’ai pas vérifié si Google les a reçues.

| Résultat | Nombre |
|---|---|
| FAIL | 0 |
| PRIVACY | 0 |
| WARN | 1 |
| PASS (variables) | 87 |
| Proposées et non envoyées, comme documenté | 5 |

Éléments à corriger :

- **WARN : `channel` est envoyé mais ne figure pas dans la SDR.** Le script passerelle envoie la section du site dans le champ XDM standard de la page. La SDR la documente sous [`eVar3`](/fr/mise-en-oeuvre/sdr/#evar3) et [`prop3`](/fr/mise-en-oeuvre/sdr/#prop3), mais pas le champ standard. Une lacune de la SDR : à documenter ou à retirer.

**Les exécutions varient.** La première exécution sur la même version a donné FAIL 2, PRIVACY 0, WARN 1, PASS 85 : deux requêtes de défilement sur la page d’accueil de la boutique ([`event12`](/fr/mise-en-oeuvre/sdr/#event11-event12-event13-event14) et [`event13`](/fr/mise-en-oeuvre/sdr/#event11-event12-event13-event14)) n’ont pas été vues, même si leurs événements de la couche de données avaient été envoyés. Des exécutions antérieures sur des versions antérieures ont plutôt listé `language switched` ou `link clicked` comme envoyés sans requête : un clic qui envoyait aussitôt le visiteur vers une autre page.

La première exécution du vérificateur avait trouvé que de telles requêtes se perdaient, et le site a depuis été modifié : chaque événement sauf la page vue est maintenant envoyé avec `documentUnloading: true`, donc le SDK Web utilise `sendBeacon`, et l’Edge de remplacement pose maintenant un témoin d’identité que le SDK sait lire. Il n’est pas démontré que ce changement a réglé le problème. Un test distinct, `npm run test:navhits`, mesure plutôt l’arrivée à un Edge local : avec un chargement de page normal de 100 ms, tous les clics essayés sont arrivés; sans aucun délai, certains ne sont toujours pas arrivés. À confirmer dans un vrai navigateur.

Le vérificateur restreint une règle à un type de page quand une variable n’est envoyée que sur certaines pages (p. ex. `every-hit?page.section=media&page.type=article` pour les variables des articles de nouvelles). La règle de la campagne n’est vraiment mise à l’épreuve que si un parcours arrive sur une page qui porte le paramètre (sans cela, elle réussit sans avoir été exercée) : un parcours de campagne fait donc partie de l’exécution.

[Ouvrir le rapport d’exemple complet](/downloads/sdr-check-sample-report.html). Il ne contient que les données de démonstration de ce site (en anglais).

## L’exécuter vous-même

Il faut Node et une copie du dépôt de ce site. Avec le site de démonstration qui tourne en local sur le port 8787 (le vérificateur transmet les appels du SDK Web à l’Edge de remplacement du site en http, puisque rien n’écoute à l’adresse https que le SDK utilise) :

```
npm run check:sdr
```

Pour un autre site :

```
node tools/sdr-check/cli.mjs --sdr sa-sdr.xlsx --url https://www.exemple.com --journey ses-parcours.json
```

N’exécutez l’outil que sur un site que vous avez le droit de tester. Il n’envoie rien nulle part de lui-même; les balises du site s’exécutent comme pour n’importe quel visiteur. Le fichier README de `tools/sdr-check/` (en anglais) explique les formats de SDR, la syntaxe des règles de vérification et la façon d’écrire un fichier de parcours. Le même dossier contient des tests unitaires, dont une exécution contre une SDR volontairement fautive, qui doit être détectée.

Il existe aussi un agent (`sdr-auditor`) pour Claude Code. Il lit une SDR dans n’importe quelle présentation (p. ex. CSV, tableau collé, autre classeur, etc.), la convertit, propose des règles de vérification en les marquant comme déduites, exécute le vérificateur et rédige un court résumé des constats pour une personne qui n’est pas développeuse. Le vérificateur lui-même est du code ordinaire, sans IA : ses résultats sont donc reproductibles. L’agent ne fait que convertir et expliquer.

## État et limites

Il s’agit d’une première version. Elle est éprouvée sur la boutique et le site de nouvelles de démonstration de ce site. Elle est conçue pour lire les requêtes standard d’Adobe et de GA4, mais elle n’a pas encore fait ses preuves sur d’autres sites.

- Elle voit ce que le navigateur envoie, pas la façon dont Adobe ou Google traitent ensuite les données.
- Seule la doublure de l’Edge Network de ce site a pu être exercée de bout en bout ici. Les lecteurs d’AppMeasurement d’Adobe et de GA4 sont testés avec des exemples de requêtes seulement, et les lignes de la SDR ne sont pas encore comparées aux paramètres GA4.
- Elle ne vérifie que les pages visitées et les parcours exécutés. Une variable que rien n’a déclenchée est déclarée non vérifiée, jamais réussie.
- Un site derrière une bannière de consentement n’affiche rien tant qu’une étape de parcours ne l’accepte pas. Les applications monopages et les connexions exigent des parcours. Une protection contre les robots peut la bloquer.
- La partie agent lit une SDR dans n’importe quelle présentation et explique les constats. Le vérificateur lui-même est du code ordinaire : ses résultats sont reproductibles.

## La suite

Une version hébergée où une personne téléverse une SDR et une adresse web et reçoit le rapport. Des exécutions planifiées avec des alertes quand un élément réussi se met à échouer. La vérification des paramètres GA4 par rapport aux colonnes GA4 de la SDR.

### Prochaine étape : rédiger une SDR à partir d’un balayage

Certains sites ont perdu leur SDR, ou ont cessé de la tenir à jour. Le vérificateur enregistre déjà tout ce qu’un site envoie; le prochain mode fonctionnera donc sans SDR et en rédigera une à partir de ce qu’il trouve. C’est prévu, pas encore construit.

- **Ce qu’il produirait.** Une ligne provisoire pour chaque variable observée : où elle est définie (chaque hit, pages vues seulement ou certaines actions), des exemples de valeurs, le format que suivent les valeurs et les types de pages où elle apparaît.
- **Le modèle le plus fréquent devient la norme.** Pour les noms de liens, les noms de pages et les valeurs semblables, le balayage trouve la forme que suivent la plupart d’entre eux et la consigne comme convention, avec la proportion qui la respecte. Tout le reste est listé comme exception, avec les pages concernées.
- **Ce qu’un balayage ne peut pas retrouver.** La raison d’être d’une variable; les réglages conservés dans Adobe ou Google (p. ex. l’expiration, l’attribution, les classifications, etc.); tout ce qui se trouve sur des pages que le balayage n’a pas atteintes. Et fréquent ne veut pas dire correct : la convention observée n’est peut-être pas celle qui était voulue.

Le résultat est une ébauche qu’une personne doit confirmer, pas une SDR terminée.
