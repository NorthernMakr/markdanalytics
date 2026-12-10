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
<p><strong>Testé sur ce site seulement.</strong> Le vérificateur n’a été testé sur aucun autre site que le mien. Si vous l’essayez sur le vôtre, <a href="/fr/contact/">dites-moi comment ça s’est passé</a>.</p>
</div>

## Le problème qu’il règle

Une [SDR](/fr/mise-en-oeuvre/sdr/) est une promesse. Quelques mois plus tard, personne ne sait si le site la tient encore. Un gabarit de page change, une balise est renommée, une variable cesse d’arriver sans bruit, ou une nouvelle apparaît sans que personne l’ait documentée. Vérifier à la main oblige à ouvrir des centaines de requêtes dans les outils de développement du navigateur, alors on le fait rarement, et la date de la dernière vérification est ce qui indique s’il faut se fier à un chiffre.

## Comment il fonctionne

1. **Charger la SDR.** Soit le fichier JSON de ce site, soit un classeur Excel. Les colonnes sont repérées par leur titre : la SDR d’une autre organisation dont les titres ressemblent à ceux-ci se charge donc aussi. Chaque variable peut porter une règle de vérification facultative, par exemple « sur chaque requête, égale à `page.name` et conforme à ce motif ».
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

- **WARN : `channel` est envoyé mais ne figure pas dans la SDR.** Le script passerelle envoie la section du site dans le champ XDM standard de la page. La SDR la documente sous `eVar3` et `prop3`, mais pas le champ standard. Une lacune de la SDR : à documenter ou à retirer.

**Les exécutions varient.** La première exécution sur la même version a donné FAIL 2, PRIVACY 0, WARN 1, PASS 85 : deux requêtes de défilement sur la page d’accueil de la boutique (`event12` et `event13`) n’ont pas été vues, même si leurs événements de la couche de données avaient été envoyés. Des exécutions antérieures sur des versions antérieures ont plutôt listé `language switched` ou `link clicked` comme envoyés sans requête : un clic qui envoyait aussitôt le visiteur vers une autre page. La première exécution du vérificateur avait trouvé que de telles requêtes se perdaient, et le site a depuis été modifié : chaque événement sauf la page vue est maintenant envoyé avec `documentUnloading: true`, donc le SDK Web utilise `sendBeacon`, et l’Edge de remplacement pose maintenant un témoin d’identité que le SDK sait lire. Il n’est pas démontré que ce changement a réglé le problème. Un test distinct, `npm run test:navhits`, mesure plutôt l’arrivée à un Edge local : avec un chargement de page normal de 100 ms, tous les clics essayés sont arrivés; sans aucun délai, certains ne sont toujours pas arrivés. À confirmer dans un vrai navigateur.

Le vérificateur restreint une règle à un type de page quand une variable n’est envoyée que sur certaines pages (par exemple `every-hit?page.section=media&page.type=article` pour les variables des articles de nouvelles). La règle de la campagne n’est vraiment mise à l’épreuve que si un parcours arrive sur une page qui porte le paramètre (sans cela, elle réussit sans avoir été exercée) : un parcours de campagne fait donc partie de l’exécution.

[Ouvrir le rapport d’exemple complet](/downloads/sdr-check-sample-report.html). Il ne contient que les données de démonstration de ce site (en anglais).

## L’exécuter sur votre propre site

Le vérificateur est offert comme extension (plugin) pour [Claude Code](https://code.claude.com/docs/en/overview) : vous pouvez donc l’exécuter sur votre ordinateur, contre votre propre site. Il fait deux choses :

- **Vérifier un site par rapport à sa SDR.** Donnez-lui votre SDR, quelle que soit sa présentation (Excel, CSV, tableau collé), et une adresse web. L’assistant convertit la SDR, rédige les règles de vérification et les parcours qui manquent en les marquant comme déduits, exécute le vérificateur et explique les constats.
- **Rédiger une SDR quand il n’y en a pas.** Donnez-lui une adresse web. Il balaie le site et rédige une SDR Excel dans la même présentation que [la mienne](/fr/mise-en-oeuvre/sdr/), que vous confirmez ensuite. Voyez la section « Rédiger une SDR à partir d’un balayage » plus bas.

La vérification elle-même est du code ordinaire, sans IA : la même exécution donne les mêmes résultats. L’assistant ne fait que convertir, planifier et expliquer.

Pour l’installer, tapez ceci dans Claude Code (version 2.1.275 ou plus récente) :

```
/plugin install sdr-checker --marketplace NorthernMakr/markdanalytics
```

Avec une version plus ancienne, ajoutez d’abord la place de marché (marketplace), puis installez :

```
/plugin marketplace add NorthernMakr/markdanalytics
/plugin install sdr-checker@markdanalytics
```

Demandez ensuite `/sdr-checker:check` ou `/sdr-checker:draft`, ou décrivez simplement ce que vous voulez. La première exécution demande la permission avant de télécharger ce dont le vérificateur a besoin : Node 20 ou plus récent doit déjà être installé, et il ajoute deux paquets et une copie du navigateur Chromium (environ 150 Mo).

N’exécutez l’outil que sur un site que vous avez le droit de tester. Il n’envoie rien nulle part de lui-même; les balises du site s’exécutent comme pour n’importe quel visiteur, et `--block-collection` empêche les visites de test d’atteindre vos serveurs d’analytique.

### Sans Claude

Le vérificateur fonctionne aussi seul, sans IA, à partir d’une copie du [dépôt de ce site](https://github.com/NorthernMakr/markdanalytics). Il faut Node 20 ou plus récent. Dans `tools/sdr-check/`, lancez une fois `npm install` et `npx playwright install chromium`, puis :

```
node cli.mjs --sdr votre-sdr.xlsx --url https://www.exemple.com --journey vos-parcours.json
node cli.mjs --draft --url https://www.exemple.com --pages 30
```

Sans l’assistant, la SDR doit être en JSON au format du vérificateur ou dans une feuille Excel aux en-têtes ordinaires (Variable, Name, Data layer source, Set on, Status, Check rule). Le fichier README de `tools/sdr-check/` (en anglais) explique les formats, la syntaxe des règles de vérification et la façon d’écrire un fichier de parcours. Sur la démo de ce site, `npm run check:sdr` lance toute la vérification, avec la démo qui tourne en local sur le port 8787.

## Rédiger une SDR à partir d’un balayage

Certains sites ont perdu leur SDR, ou ont cessé de la tenir à jour. Le vérificateur enregistre déjà tout ce qu’un site envoie; le mode ébauche fonctionne donc sans SDR et en rédige une à partir de ce qu’il trouve.

- **Ce qu’il produit.** Un classeur Excel avec une ligne pour chaque variable Adobe observée : quand elle est envoyée (chaque hit, pages vues seulement ou certains événements), le champ de la couche de données qui contenait la même valeur, des exemples de valeurs, le nombre de hits et de pages où elle est apparue, et une règle de vérification quand le balayage était sûr. D’autres feuilles listent les événements et paramètres GA4 observés, et les événements de la couche de données qui n’ont produit aucun hit Adobe.
- **Le modèle le plus fréquent devient la convention.** Pour les noms de pages, les noms de liens et les valeurs semblables, le balayage trouve la forme que suivent la plupart des valeurs (par exemple en minuscules, séparées par des deux-points, de deux à quatre parties), la consigne avec la proportion qui la respecte et liste les valeurs qui s’en écartent.
- **Elle retourne directement dans le vérificateur.** Une fois l’ébauche confirmée, vérifiez le site par rapport à elle. Les valeurs hors convention apparaissent alors comme des échecs, et c’est voulu.
- **Ce qu’un balayage ne peut pas retrouver.** La raison d’être d’une variable; les réglages conservés dans Adobe ou Google, comme l’expiration, l’attribution et les classifications; tout ce qui se trouve sur des pages que le balayage n’a pas atteintes. Et fréquent ne veut pas dire correct : la convention observée n’est peut-être pas celle qui était voulue.

Le résultat est une ébauche qu’une personne doit confirmer, pas une SDR terminée.

## État et limites

Il s’agit d’une première version. Elle est éprouvée sur la boutique et le site de nouvelles de démonstration de ce site. Elle est conçue pour lire les requêtes standard d’Adobe et de GA4, mais elle n’a pas encore fait ses preuves sur d’autres sites.

- Elle voit ce que le navigateur envoie, pas la façon dont Adobe ou Google traitent ensuite les données.
- Seule la doublure de l’Edge Network de ce site a pu être exercée de bout en bout ici. Les lecteurs d’AppMeasurement d’Adobe et de GA4 sont testés avec des exemples de requêtes seulement, et les lignes de la SDR ne sont pas encore comparées aux paramètres GA4.
- Elle ne vérifie que les pages visitées et les parcours exécutés. Une variable que rien n’a déclenchée est déclarée non vérifiée, jamais réussie.
- Un site derrière une bannière de consentement n’affiche rien tant qu’une étape de parcours ne l’accepte pas. Les applications monopages et les connexions exigent des parcours. Une protection contre les robots peut la bloquer.
- Le mode ébauche est nouveau. Il est testé avec des données d’exemple enregistrées, pas encore sur un site en ligne.
- Avec l’extension, l’assistant lit une SDR dans n’importe quelle présentation et explique les constats. Le vérificateur lui-même est du code ordinaire : ses résultats sont reproductibles.

## La suite

Une version hébergée où une personne téléverse une SDR et une adresse web et reçoit le rapport. Des exécutions planifiées avec des alertes quand un élément réussi se met à échouer. La vérification des paramètres GA4 par rapport aux colonnes GA4 de la SDR.
