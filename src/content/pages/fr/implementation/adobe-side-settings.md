---
title: "Réglages du côté d’Adobe : ce qui se passe après l’envoi du hit"
description: "Les réglages qui vivent dans Adobe Analytics et n’apparaissent jamais dans le navigateur : règles de traitement, canaux marketing, classifications, règles relatives aux robots et plus, avec la décision pour chacun et sa raison."
pubDate: 2026-11-29
updatedDate: 2026-11-29
category: Livrables de mise en œuvre
tags: [SDR, Adobe Analytics, règles de traitement, canaux marketing, classifications, robots, gouvernance]
platform: Adobe
order: 4.5
---

| Propriété | Valeur |
|---|---|
| Version | 0.1 |
| État | <span class="lozenge yellow">Ébauche</span> |
| Mise à jour | 29 novembre 2026 |
| Accompagne | [Référence de conception de la solution (SDR)](/fr/mise-en-oeuvre/sdr/) 1.6 |

**La SDR dit ce que le site envoie. Cette page dit ce qu’Adobe en fait ensuite.** Certains réglages vivent dans Adobe Analytics et n’apparaissent jamais dans le navigateur. Ils peuvent changer les données sans qu’une seule ligne du site change; il faut donc les consigner au même endroit que les variables.

<div class="panel warn">

**C’est une conception, pas une configuration.** Je n’ai pas de compte Adobe pour ce site : il n’y a pas de suite de rapports et aucun de ces réglages n’existe. Chaque ligne indique ce que je réglerais, et pourquoi. Le côté Adobe du site est une solution de rechange décrite dans [Tester l’Adobe Web SDK sans compte Adobe](/fr/qualite-des-donnees/tester-adobe-web-sdk-sans-compte-adobe/).

</div>

## Pourquoi cette page existe

- **Un balayage ne voit pas ces réglages.** Le [vérificateur de conformité à la SDR](/fr/qualite-des-donnees/verificateur-de-conformite-sdr/) lit ce que le navigateur envoie. Il ne peut pas savoir si une règle de traitement a ensuite remplacé une valeur ou si une règle sur les robots a retiré le hit.
- **C’est là que les données changent sans bruit.** Une règle ajoutée dans les écrans d’administration change les rapports à partir de ce jour, et aucune note de version ne le dit.
- **Le silence ressemble à un oubli.** Une SDR qui ne dit rien des règles de traitement laisse le lecteur deviner. « Aucune, et voici pourquoi » est une réponse.

## Les réglages

| Réglage | Décision | Pourquoi |
|---|---|---|
| **Règles de traitement** | Aucune. | Les règles de traitement servent surtout à copier des données contextuelles dans les [props](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/prop) et les [eVars](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/evar) ([Adobe : aperçu des règles de traitement](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/processing-rules/pr-overview)). Ce site nomme chaque prop, eVar et événement directement dans le hit, ce qu’Adobe prend en charge pour le SDK Web ([Adobe : mappage des champs de l’objet data](https://experienceleague.adobe.com/fr/docs/analytics/implementation/aep-edge/data-var-mapping)). Une règle n’aurait donc rien à mapper. |
| **Flux de données** | Un seul flux de données avec le service Adobe Analytics activé, pointant vers la suite de rapports. Aucun mappage de champs dans le flux. | Le flux de données est l’endroit où les données du SDK Web sont acheminées vers les produits Adobe ([Adobe : configurer les flux de données](https://experienceleague.adobe.com/fr/docs/experience-platform/datastreams/configure)). Sans mappage à cet endroit, le hit que le navigateur envoie est celui qu’Analytics reçoit. |
| **Expiration et attribution des eVars** | Telles qu’indiquées pour chaque eVar dans la [SDR](/fr/mise-en-oeuvre/sdr/). | Ce sont des réglages de la suite de rapports; ils ne font pas partie du hit ([Adobe : variables de conversion](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/conversion-variables/conversion-var-admin)). La SDR fait foi; l’écran d’administration doit lui correspondre. |
| **Types d’événements de succès** | Compteur pour tous les événements, sauf [event8](/fr/mise-en-oeuvre/sdr/#event8) et [event15](/fr/mise-en-oeuvre/sdr/#event15), qui sont numériques. | Un événement numérique additionne la valeur envoyée avec lui, ce dont les deux événements de secondes de vidéo ont besoin ([Adobe : événements de succès](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/conversion-variables/success-event)). Le site envoie maintenant les deux, sous la forme `event8=12` dans la chaîne d’événements (secondes de vidéo regardées, et durée de la vidéo au démarrage); les tests vérifient ce qu’envoie le navigateur, pas la façon dont une suite de rapports les additionne. |
| **eVar de marchandisage** | [eVar26](/fr/mise-en-oeuvre/sdr/#evar26) (liste de produits) : marchandisage activé, syntaxe du produit, expiration à l’achat. | Elle lie la liste au produit qu’on y a trouvé, jusqu’à l’achat de ce produit ([Adobe : eVars de marchandisage](https://experienceleague.adobe.com/fr/docs/analytics/components/dimensions/evar-merchandising)). Proposée, pas encore envoyée. |
| **Canaux marketing** | Une règle par canal; chacune vérifie par quoi commence le code de suivi. Le courriel est `em`. | Le code de suivi place le canal en premier (`em-1234-2026-fall-sale`); une règle peut donc utiliser « commence par » plutôt que « contient ». Les canaux sont définis par les règles de traitement des canaux marketing ([Adobe : premiers pas avec les canaux marketing](https://experienceleague.adobe.com/fr/docs/analytics/components/marketing-channels/c-getting-started-mchannel)). |
| **Classifications** | Le code de suivi est classé en canal, nom de campagne et création, à partir d’un fichier téléversé. | On recueille un seul code court et le détail lisible est ajouté après coup; on peut donc le corriger sans toucher au site ([Adobe : aperçu des classifications](https://experienceleague.adobe.com/fr/docs/analytics/components/classifications/classifications-overview)). |
| **Règles relatives aux robots** | Filtrage standard des robots de l’IAB activé. | Adobe le recommande comme minimum ([Adobe : règles relatives aux robots](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/bot-removal/bot-rules)). Adobe Analytics filtre lui-même les robots et n’utilise pas le score que l’Edge Network ajoute ([Adobe : détection des robots pour les flux de données](https://experienceleague.adobe.com/fr/docs/experience-platform/datastreams/bot-detection)); le réglage se fait donc dans la suite de rapports. |
| **Filtres d’URL internes** | `markdanalytics.ca`. | Ils indiquent à Adobe quels référents sont le site lui-même, pour que les rapports sur les sources de trafic ne se remplissent pas de clics internes ([Adobe : filtres d’URL internes](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/internal-url-filter-admin)). |
| **Commandes en double** | On s’en remet à `purchaseID`, que le site envoie avec chaque commande. | Adobe retire une commande répétée qui porte le même identifiant ([Adobe : purchaseID](https://experienceleague.adobe.com/fr/docs/analytics/implementation/vars/page-vars/purchaseid)). Le site refuse aussi d’envoyer deux fois la même commande. |
| **Règles VISTA** | Aucune. | Une règle VISTA est une logique côté serveur écrite sur mesure par Adobe ([Adobe : règles VISTA](https://experienceleague.adobe.com/fr/docs/analytics/technotes/vista)). Rien ici n’en demande. |
| **Devise** | Dollars canadiens. | Les prix de la boutique démo sont en CAD. Se règle dans les paramètres généraux de la suite de rapports ([Adobe : paramètres généraux du compte](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/general-acct-settings-admin)). |

## Encore à décider

- **Les autres codes de canal.** Seul le courriel (`em`) est fixé. La recherche payante, les médias sociaux, l’affichage et les affiliés ont besoin de leur propre code court avant qu’on puisse écrire les règles de canal.
- **Exclusion par adresse IP.** Exclure ou non mes propres visites ([Adobe : exclure par adresse IP](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/exclude-ip)).
- **Détection de la recherche payante.** Nécessaire seulement si le site achète un jour des annonces de recherche ([Adobe : détection de la recherche payante](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/paid-search-detection/paid-search-detection)).
- **Fuseau horaire de la suite de rapports.**

## Si une règle de traitement est ajoutée un jour

Elle obtient d’abord une ligne sur cette page : ce qu’elle change, pourquoi le site ne peut pas envoyer la valeur lui-même, et la date. Adobe conseille de tester une règle de traitement dans une suite de rapports de développement avant de l’activer en production ([Adobe : aperçu des règles de traitement](https://experienceleague.adobe.com/fr/docs/analytics/admin/admin-tools/manage-report-suites/edit-report-suite/report-suite-general/processing-rules/pr-overview)).

## Du côté de Google

GA4 a ses propres réglages, en dehors du site et du conteneur :

- **Dimensions personnalisées.** Un paramètre d’événement (p. ex. `link_name`) apparaît dans les rapports seulement après avoir été enregistré comme dimension personnalisée ([Google : dimensions et métriques personnalisées](https://support.google.com/analytics/answer/14240153?hl=fr)).
- **Dimensions personnalisées à enregistrer pour les paramètres d’article, de vidéo et de promotion.** Toutes ont la portée événement, sauf `promotion_name`, qui a la portée article (la SDR donne chaque portée). Article : `content_title`, `content_name`, `content_id`, `content_title_length`, `content_character_count` (`content_author`, `content_section` et `content_publish_date` étaient déjà envoyés). Vidéo : `video_name`, `video_id`, `video_author`, `video_subject`, `video_publish_date`, `video_title_length`, `video_length_type` (`video_title`, `video_duration`, `video_current_time` et `video_percent` étaient déjà envoyés). Promotions : `promotion_name` (portée article). Demande : `form_topic`. Noms de liens : `link_name`, `link_region`. L’enregistrement se fait dans les écrans d’administration de GA4, pas dans le site.
- **Mesure améliorée.** GA4 peut envoyer certains événements de lui-même. Sur ce site, il envoie ses propres `scroll` et `view_search_results` à côté des `page_scroll` et `search` du site ([Google : événements de mesure améliorée](https://support.google.com/analytics/answer/9216061?hl=fr)). Le conteneur envoie aussi des événements nommés `file_download` et `form_start`, et la mesure améliorée peut envoyer ces deux mêmes noms : une même action pourrait donc être comptée deux fois, selon les réglages du flux. Les désactiver ou non reste à décider.

## Comment cette page reste exacte

À chaque audit périodique, chaque ligne est comparée à la main aux écrans d’administration, et tout écart est corrigé ou consigné. C’est la seule partie de la [carte de mise en œuvre](/fr/processus/carte-de-mise-en-oeuvre/) qu’une vérification dans le navigateur ne peut pas couvrir.
