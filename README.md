## V0.17.3 — archivage automatique des coûts EDF Tempo

- **Nouveau :** Solvya Home archive dans le stockage local Home Assistant (`.storage/solvya_home.tempo_archive`) les six compteurs journaliers Tempo existants après leur remise à zéro, en utilisant les attributs `last_period` des compteurs `utility_meter` (plus contrôle de la catégorie `inconnu`).
- Un contrôle automatique se lance au démarrage de l'intégration et toutes les 5 minutes, **indépendamment du navigateur**. La donnée ne sera sauvegardée que si les sept compteurs indiquent une remise à zéro cohérente au minuit local, des valeurs valides et aucune énergie non classée. Aucun compteur ni automatisation n'est créé ou modifié.
- Dans **Bilan journalier 2026**, les journées archivées peuvent afficher leur coût historique calculé avec les tarifs TTC de la période. Si le relevé EDF est absent, le montant reste explicitement **non rapproché EDF** ; les écarts importants bloquent le calcul si le relevé est présent.
- Archive **non rétroactive** : les anciennes journées sans `last_period` accessible ne sont pas inventées ; la première journée peut être partielle. L'archivage ne peut pas récupérer un changement de compteur raté lors d'une indisponibilité de Home Assistant dépassant un cycle de remise à zéro.
- Le stockage est local à Home Assistant et se conserve après redémarrage. La page affiche le statut et le nombre de journées sauvegardées dans « Détail du coût EDF Tempo ».
- Aucune modification du pilotage Zendure HEMS / Deye ou des fichiers EDF et Deye existants.

## V0.11.5 Premium — répartition EDF Tempo par six tarifs

- Deux exemples de configuration Home Assistant prêts à copier : [compteur à sept catégories](examples/solvya-tempo-utility-meter.yaml) à ajouter **dans** le `utility_meter:` existant, et [automatisation tarifaire](examples/solvya-tempo-automations.yaml) à ajouter à `automations.yaml`. Les catégories sont `inconnu`, `bleu_hc`, `bleu_hp`, `blanc_hc`, `blanc_hp`, `rouge_hc`, `rouge_hp`; l'automatisation lit uniquement `sensor.rte_tempo_couleur_actuelle` et `binary_sensor.rte_tempo_heures_creuses` et ne commande que `select.solvya_tempo_achat_jour`, sans lien avec les contrôleurs HEMS.
- Solvya Home affiche une nouvelle carte **Finances · suivi Tempo HC/HP** avec l'énergie classée et, lorsque les sept compteurs sont présents, le volume non classé et la cohérence par rapport au compteur quotidien EDF.
- La carte « coût d'achat EDF » calcule un coût variable TTC indicatif pour les six catégories au tarif Home Assistant correspondant **uniquement** lorsque les sept entités sont disponibles, que la fraction inconnue est nulle et que la somme correspond au compteur journalier. Sinon, elle reste en mode fourchette, sans montant artificiellement précis.
- Les tarifs peuvent changer lors d'une mise à jour contractuelle; la carte n'est pas une facture officielle ni un calcul de taxe fixe ou abonnement. Une automatisation n'assure pas une attribution parfaite lors de micro-coupures, de changements simultanés ou de retards de capteurs. Le premier jour de mesure est partiel.
- **Installation manuelle nécessaire dans Home Assistant** : un commit GitHub n'écrit pas automatiquement les deux extraits YAML sur le serveur de l'utilisateur.
- Préservation intégrale de la photo, de l'interface Premium, des compteurs journaliers déjà installés, des 14 batteries, du suivi Zendure et des automatismes de pilotage HEMS.

## V0.11.4 — finitions d'affichage des coûts

- La carte « Coût d'achat EDF » indique désormais **« Moins de 0,01 € »** lorsque l'estimation positive est inférieure à un centime au lieu de « 0,00 € à 0,00 € ». Un coût nul reste affiché à 0,00 €. Les montants supérieurs utilisent les deux décimales habituelles. La distinction fourchette HC/HP est conservée.
- « Injection valorisable » présente ses kWh à **trois décimales**, en cohérence avec le compteur journalier du Shelly.
- Aucune modification du calcul de consommation, du design Premium, de la photo, des capteurs ni du pilotage Zendure HEMS.

## V0.11.3 — retrait de la carte non configurée

- Retrait de la carte « Économies estimées aujourd'hui / Calcul non configuré » dans « Prévisions & conseils », à la demande de l'utilisateur.
- Conservation de « Coûts & économies · Tempo » et de ses mesures réelles, sans calcul de gain fictif.
- Aucun changement de la photo, des autres cartes, des capteurs, ni des automatisations Zendure HEMS.

## V0.11.2 Premium — suivi financier Tempo sans extrapolation abusive

- Nouveau bloc **Coûts & économies · Tempo** dans Intelligence énergie, connecté au compteur journalier réel d'achat EDF et aux tarifs Tempo TTC actuels.
- Sans sous-comptage HC/HP, présente une **fourchette indicative** TTC : kWh achetés × min/max des tarifs de la couleur du jour. Aucun montant de facture exact n'est revendiqué, aucun coût d'abonnement ajouté.
- Affiche les deux tarifs Tempo HC/HP réellement lus dans Home Assistant et le volume d'injection en kWh, sans supposer de contrat d'achat ni de rémunération.
- Si `sensor.solvya_achat_edf_hc_jour` et `sensor.solvya_achat_edf_hp_jour` sont créés ultérieurement, utilise leurs valeurs pour un calcul indicatif séparé HC/HP aux tarifs affichés, tout en rappelant la limite des transitions tarifaires. Ces deux compteurs n'existent **pas encore** dans la configuration actuelle.
- La carte « Économies estimées » n'affiche toujours pas de gain fictif : établir un gain exige une référence de comparaison, une mesure de production solaire vérifiée et une allocation des kWh à leur période Tempo.
- **La maison/photo, le design V0.11.1, les 14 batteries, les contrôleurs et les automatismes Zendure HEMS ne sont pas modifiés.**

## V0.11.1 — trois compteurs journaliers réels raccordés

- La section **Compteurs d'énergie · aujourd'hui** de l'onglet Intelligence énergie affiche les entités Home Assistant réellement disponibles : `sensor.solvya_achat_edf_jour`, `sensor.solvya_injection_edf_jour` et `sensor.solvya_production_solaire_jour`.
- Ces valeurs sont des mesures d'énergie journalières **kWh**, via des compteurs `utility_meter` à partir des index Shelly. Le premier jour peut être partiel à compter de l'initialisation des compteurs, et la direction du Shelly solaire reste à confirmer par mesure en production.
- Les prévisions Forecast.Solar ne sont **jamais** utilisées comme production réelle ni comme montant économisé.
- La carte « Économies estimées » n'invente pas de montant : pour un calcul exact, il faudra les index par période tarifaire Tempo (six combinaisons couleur/HC-HP) et un scénario de référence permettant de chiffrer l'énergie réellement évitée.
- L'ensemble du design premium V0.11.0, la photo originale, les 14 batteries, les contrôleurs Zendure et **toutes les automatisations HEMS** restent inchangés.

## V0.11.0 Premium — disposition fidèle à la maquette validée

- L'onglet « Intelligence énergie » a été repensé selon la capture choisie : **quatre grands indicateurs en haut**, suivis d'un panneau **Tempo & tarifs** à gauche et d'un grand panneau **Stockage & batteries** à droite.
- Au centre, **jauge circulaire dynamique du SOC global pondéré sur les 14 batteries**, énergie nominale, réserve Tempo et **cinq petits indicateurs H1, H2, H3, H4, SolarFlow AC+**. Pour H4, son pack individuel 264 est utilisé si le SOC du contrôleur manque ; SolarFlow AC+ affiche la moyenne des quatre packs du groupe. Les données détaillées et le diagnostic des capteurs restent dépliables.
- En bas, trois sections **Prévisions & conseils**, **Maison & HEMS** et **Surveillance des données**. L'aperçu utilise **la même photo originale** `/local/solvya-v06-scene.jpg` avec des étiquettes d'énergie en direct (production solaire, Enedis, Zendure et voiture).
- La présentation Tempo conserve ses couleurs Blanc, Bleu et Rouge en fonction des capteurs RTE réellement disponibles. Les valeurs illustrées dans la maquette ne sont pas figées : SOC, prévisions, consommation, tarifs et états sont alimentés par Home Assistant.
- Responsive : les blocs se réorganisent selon la largeur de l'écran. Les diagnostics sont accessibles dans une section repliable.
- **Aucun changement des automatisations Zendure HEMS, de la régulation des batteries, des flux Home Assistant ni des onglets Maison, Stockage et Appareils.** La version reste en lecture seule et ne calcule pas de gains financiers sans données énergétiques exploitables.

## V0.10.9 Premium — cockpit énergétique réorganisé

- Implémente la maquette de l'onglet « Intelligence énergie » validée : **4 indicateurs principaux** (SOC global pondéré des 14 batteries, énergie nominale stockée en kWh, couleur Tempo de demain et prévision photovoltaïque totale du lendemain).
- Quatre zones thématiques séparées avec cartes et en-têtes : **Tempo & tarifs**, **Stockage & réserve**, **Solaire & recharge**, **Conseils & surveillance**. Les couleurs Bleu/Blanc/Rouge des cartes Tempo sont conservées et restent dynamiques.
- Les détails techniques des contrôleurs et les identifiants de packs H4/SolarFlow AC+ se trouvent dans « **Diagnostics détaillés des contrôleurs et batteries** », dépliable pour ne pas encombrer la vue. L'ouverture est préservée pendant les mises à jour Home Assistant.
- Mise en page responsive sur ordinateur/tablette/téléphone ; pas de valeurs inventées lorsque les capteurs sont indisponibles.
- Les calculs de puissance, énergie nominale DC, objectif de recharge et conseils Tempo restent identiques à la V0.10.8. Aucune commande automatique ajoutée.
- **La photo d'origine** `/local/solvya-v06-scene.jpg`, les onglets Maison, Stockage et Appareils, les 14 batteries, les cinq contrôleurs et les automatisations Zendure HEMS demeurent **inchangés**.

## V0.10.8 — SOC global unifié des 14 batteries

- Un **SOC global unique** des **14 batteries externes**, pondéré par leurs capacités nominales, est désormais affiché dans **Intelligence énergie** et sur l'onglet **Maison** (y compris les étiquettes sur la photo). Le calcul utilise directement les 14 capteurs individuels (et non les cinq SOC contrôleurs).
- Formule : **SOC global (%) = 100 × somme(capacité nominale batterie × SOC batterie/100) / somme(capacité nominale batterie)**. Capacités retenues après validation : 9 × AB2000/AB2000S à 1,92 kWh, AB3000X (264, H4) à 2,88 kWh et 4 × AB3000L (326/071/279/950, AC+) à 2,88 kWh. Total externe nominal : **31,68 kWh**.
- Un SOC de contrôleur H4 indisponible **n'empêche plus** la préparation Tempo ni le SOC global de fonctionner, tant que les **14 SOC individuels** restent disponibles. La mesure manquante reste visible dans une carte diagnostic indépendante, sans être considérée comme une batterie absente.
- Le bilan nominal stocké en kWh et l'énergie théorique pour atteindre le SOC cible Tempo s'appuient sur les mêmes mesures, en lecture seule. Pas de calcul de capacité AC utilisable ni de commande de recharge.
- En cas de capteur individuel indisponible ou de capacité non confirmée, le SOC global est **masqué sur la maison** et signalé comme **partiel** dans Intelligence énergie, sans inventer des mesures.
- Photo existante `/local/solvya-v06-scene.jpg`, cinq contrôleurs, couleurs et tarifs Tempo, automatisations HEMS et entités sources Home Assistant **inchangés**.

## V0.10.7 — capacité nominale complète des 14 batteries confirmées

- **Association confirmée H4 · SolarFlow 2400 AC** : une seule batterie **AB3000X (264)** de **2,88 kWh** nominale.
- **Association confirmée SolarFlow 2400 AC+** : **4 × AB3000L (326 Master, 071 Slave 1, 279 Slave 2, 950 Slave 3)**, chacune de **2,88 kWh**, soit **11,52 kWh** au total.
- **Trois Hyper 2000** : **9 × AB2000/AB2000S**, à **1,92 kWh**, soit **17,28 kWh** nominaux.
- **Total des 14 packs externes** : **31,68 kWh nominaux** ; addition uniquement des SOC individuels disponibles et des capacités attribuées aux packs identifiés, sans double comptage. Si l'une des mesures disparaît, le total devient « partiel ».
- Nouvel affichage H4 dans « Stockage Zendure » et « Intelligence énergie », libellés de batteries AC+ confirmés, et calcul de l'énergie nominale théorique contenue à l'instant ainsi que de la quantité à ajouter jusqu'au SOC cible Tempo.
- **Limite importante** : les 31,68 kWh sont la capacité nominale DC des batteries externes identifiées ; la batterie interne éventuelle du SolarFlow AC+ et la disponibilité réelle sur le réseau AC ne sont **pas** ajoutées. Il ne faut pas utiliser la valeur de 12,28 indiquée « kW » comme capacité de ces quatre packs.
- Les couleurs Tempo, la photo `/local/solvya-v06-scene.jpg`, les cinq contrôleurs et le pilotage Zendure HEMS demeurent inchangés. **Lecture seule**.

## V0.10.6 — Bloc SolarFlow 2400 AC+ (association provisoire)

- Identifie provisoirement le groupe de **quatre batteries empilées** à partir de la capture SolarFlow : Master **326**, Slave 1 **071**, Slave 2 **279**, Slave 3 **950**.
- Ajoute dans **Stockage Zendure** le regroupement explicite et un récapitulatif de leurs SOC réels, plus une carte **SolarFlow 2400 AC+ · groupe** dans **Intelligence énergie**.
- Le titre « SOLARFLOW 2400 12.28 kW » ne suffit **pas** à confirmer une capacité totale en kWh : **aucune valeur de capacité n'est assignée aux quatre packs** dans le calcul d'énergie nominale, même si certains identifiants semblent évoquer « AB3000L ». Le calcul restant est présenté comme **partiel**.
- La batterie **264** n'est pas rattachée arbitrairement à un contrôleur et sa capacité reste à confirmer.
- Le panneau conserve tous les SOC, les mesures en W, les cinq contrôleurs et les 14 batteries, les cartes Tempo colorées et les conseils en lecture seule.
- La photo originale `/local/solvya-v06-scene.jpg` et les automatisations Zendure HEMS ne sont pas modifiées.

## V0.10.5 — Énergie des batteries (kWh) et préparation Tempo, design coloré

### Nouveautés
- Les cartes **Tempo aujourd'hui**, **Tempo demain**, **tarifs aujourd'hui/demain** et **Plan demain** reflètent la couleur réelle fournie par Home Assistant : **Bleu** = fond bleu, **Blanc** = fond gris clair contrasté, **Rouge** = fond rouge ; couleur inconnue = présentation neutre. Le texte des mesures reste accessible sur fond sombre.
- Corrige le titre intérieur du cockpit et de la scène en **V0.10.5** et le diagnostic SOC H4 : si le SOC des cinq contrôleurs est disponible, il n'affiche plus l'ancienne explication comme si H4 manquait encore.
- **Énergie nominale théorique stockée** = somme, pour chaque batterie identifiable avec capacité vérifiée, de capacité nominale (kWh) × SOC (%) / 100. Le résultat est **partiel** si un pack n'a pas de capacité renseignée ou de SOC. Les chiffres ne sont **pas** assimilés à l'énergie AC réellement utilisable et n'incluent pas une éventuelle batterie interne SolarFlow AC+.
- Capacités nominales documentées chez Zendure : **AB2000 = 1,92 kWh**, **AB2000S = 1,92 kWh**, **AB3000L = 2,88 kWh**. L'entité `sensor.ab3000_...` reste « modèle à vérifier », de même que les entités `sensor.unknown_...`. Ces modèles **ne sont pas devinés**.
- Deux nouveaux champs facultatifs dans Solvya → Configurer : `capacity_ab3000_kwh` et `capacity_unknown_kwh` pour saisir la capacité **confirmée par l'utilisateur** de chacun de ces deux groupes. La valeur s'applique à tous les packs du groupe ; si les modèles sont mélangés, laisser le champ vide.
- Champ `tempo_soc_target` : objectif de SOC nominal par batterie pour la **simulation consultative**, 80 % par défaut (20 à 100 %). La carte « Préparer une réserve Tempo » estime l'énergie nominale à ajouter pour rejoindre cet objectif. Elle n'affiche pas un total complet tant que tous les packs ne sont pas exploitables.
- Le conseil Tempo rouge utilise toujours la couleur RTE de demain et les prévisions solaires des deux installations. Aucune charge n'est programmée et aucune consigne réelle Zendure modifiée.

### Précautions et limites
- Capacité nominale DC et énergie disponible sur prise AC **ne sont pas équivalentes** ; les pertes, la température, la réserve minimale, l'état de santé et les restrictions HEMS ne sont pas estimés. Les batteries internes intégrées n'ont pas de capacité ajoutée automatiquement.
- Les SOC des batteries individuelles sont distincts des SOC des contrôleurs ; aucun rattachement pack/contrôleur n'est inventé.
- **Invariants** : photo `/local/solvya-v06-scene.jpg`, cinq contrôleurs, 14 batteries, tableaux historiques et régulation Home Assistant HEMS restent inchangés.

## V0.10.4 — Diagnostic SOC H4 et couverture des 14 batteries individuelles

- Deux indicateurs **distincts** dans le tableau de bord : **couverture SOC par contrôleurs** (pondérée selon 3+3+3+1+4 packs attendus) et **SOC des batteries individuelles** observées via leurs capteurs d'origine.
- Ajoute dans **Intelligence énergie** « SOC individuel · batteries » (nombre de capteurs individuels valides et moyenne des SOC visibles) et « Diagnostic SOC contrôleurs », qui désigne explicitement **H4 · SolarFlow 2400 AC** lorsque son `electric_level` est indisponible.
- L'onglet **Stockage Zendure** distingue le nombre de capteurs individuels détectés et disponibles des cinq SOC contrôleurs. La présence des 14 SOC individuels ne sert **pas** à inventer le SOC du contrôleur H4 : aucune attribution pack→contrôleur n'est inférée à partir des identifiants.
- En cas d'absence de mesure, signale le **contrôleur concerné**, pas une batterie prétendument manquante.
- **Aucune estimation d'énergie restante en kWh** avant confirmation des capacités utiles de chaque modèle.
- Photo `/local/solvya-v06-scene.jpg`, cinq contrôleurs Zendure, automatisations HEMS et Tempo inchangés. Toutes les cartes sont en lecture seule.

## V0.10.3 — Intégration de vos vrais capteurs RTE Tempo et tarifs TTC

- **Tempo demain** : détection directe via `sensor.rte_tempo_prochaine_couleur`, et en secours `sensor.tarif_tempo_couleur_demain`. Le sélecteur manuel `tempo_color_tomorrow` demeure prioritaire.
- **HC/HP** : priorité au capteur réellement disponible `binary_sensor.rte_tempo_heures_creuses`, plutôt qu'aux anciens capteurs restaurés mais indisponibles.
- **Tarifs Tempo TTC** : deux nouvelles cartes « Tarifs Tempo · aujourd'hui » et « Tarifs Tempo · demain », reposant sur les six capteurs `sensor.tarif_{bleu,blanc,rouge}_tempo_heures_{creuses,pleines}_ttc` et leurs unités réelles EUR/kWh.
- **09/12/2026, exemple d'état communiqué** : couleur du jour Blanc, couleur annoncée demain Bleu. L'affichage réel reste dynamique et se base sur Home Assistant, jamais sur une date codée en dur.
- Les capteurs Forecast.Solar distincts sont conservés ; la surveillance de couverture SOC (13/14 ou 14/14) reste stricte.
- La photo maison, les 14 packs Zendure, les cinq contrôleurs et les automatisations HEMS ne sont pas modifiés. Lecture seule : aucune commande envoyée.

## V0.10.2 — deux prévisions Forecast.Solar

- Additionne les prévisions solaires **de demain** de deux groupes photovoltaïques distincts, confirmés par l'utilisateur : `sensor.energy_production_tomorrow` et `sensor.energy_production_tomorrow_3`.
- D'après les dernières valeurs communiquées, l'exemple est **0,790 + 0,782 = 1,572 kWh**. Ce sont des valeurs instantanées fournies par les capteurs, **pas** des prévisions figées dans le code : elles évoluent avec Home Assistant.
- Évite le double comptage avec une déduplication des identifiants ; n'affiche aucun total si un des capteurs sélectionnés est indisponible, au lieu de compter arbitrairement 0 kWh.
- Nouveau champ optionnel `solar_forecast_sources` dans **Solvya Home → Configurer**, permettant de choisir les sources Forecast.Solar à sommer. Les deux identifiants confirmés sont pris par défaut en l'absence de sélection, tout en préservant un éventuel capteur personnalisé différent.
- Les conseils Tempo de la V0.10.1 utilisent maintenant cette prévision totale lorsqu'elle est complète.
- La photo maison, les 14 batteries, les contrôleurs Zendure et toutes les automatisations HEMS restent **inchangés**. Lecture seule, aucune commande envoyée.

## V0.10.1 — Anticipation Tempo rouge et prévision solaire de demain

- Dans **Intelligence énergie**, une nouvelle carte **Tempo · demain** détecte la couleur de demain via le capteur optionnel `tempo_color_tomorrow` (sélectionné dans **Solvya Home → Configurer**) ou les identifiants courants de Home Assistant, s'ils existent. La couleur n'est jamais inventée.
- Ajoute **Plan demain · Tempo & solaire** : aide à la préparation des batteries Zendure avant un jour rouge, selon le SOC des 14 packs, la couleur de demain, les heures creuses et la prévision solaire du lendemain lorsqu'elle est configurée. La faible prévision de production (< 4 kWh) est un seuil purement indicatif, pas un dimensionnement.
- Si Tempo demain, le SOC ou la production prévue sont indisponibles, le tableau le signale explicitement. Les recommandations ne prétendent pas calculer des kWh ou un SOC cible, faute de capacité utile, pertes et besoin de consommation validés.
- Le panneau de surveillance signale une couleur Tempo demain manquante ou une annonce de jour rouge.
- Aucun déclenchement de recharge, aucun changement de consigne, aucun capteur HEMS modifié. La scène photographique existante `/local/solvya-v06-scene.jpg` reste **strictement inchangée**.

### Configuration après installation
1. Aller dans **Paramètres → Appareils et services → Solvya Home → Configurer**.
2. Sélectionner **tempo_color_tomorrow** : un capteur donnant la couleur Tempo du lendemain (bleu, blanc ou rouge).
3. Sélectionner **solar_forecast** : un capteur prédisant réellement l'énergie de **demain**, en kWh ou Wh (Forecast.Solar ou Solcast, selon les entités installées).
4. Recharger le panneau, vérifier la carte et la pertinence des données. Si ces capteurs ne sont pas disponibles, les installer/configurer séparément dans Home Assistant.

## V0.10.0 — Intelligence énergie (étape 1, lecture seule)

### Livré
- Nouvel onglet **Intelligence énergie**, totalement séparé de la scène photo originale.
- **Tempo** : couleur du jour et HC/HP, si les capteurs existants sont disponibles.
- **Zendure** : niveau SOC pondéré selon les 14 packs déclarés, disponibilité par appareil et recharge batterie mesurée. Conseil **indicatif**, jamais un ordre de recharge.
- **Solaire de demain** : affiche un capteur de prévision explicitement sélectionné dans les options, sinon « Prévision à configurer ».
- **Économies** : affiche un capteur de gains en euros explicitement fourni si disponible, sinon « Calcul non configuré ». Aucun montant artificiel à partir des watts.
- **Alertes de qualité des données** : couleur Tempo absente, état HC/HP inconnu, SOC partiel, charge incomplète et prévision non configurée. Pas de notification automatique.
- **Appareils** : affichage optionnel du cumul d'énergie du jour en kWh/Wh pour les trois prises, sous les icônes existantes. Sources sélectionnables dans Solvya → Configurer.

### Étapes de la feuille de route
1. **V0.10.0 (présente)** : cockpit d'aide à la décision et collecte des sources en lecture seule.
2. **Étape 2** : configurer/vérifier la couleur Tempo de demain et la prévision solaire ; enrichir le conseil de recharge avant un jour rouge.
3. **Étape 3** : historique kWh/jour des appareils et bilans énergétiques, selon les capteurs d'énergie réellement disponibles.
4. **Étape 4** : modèle d'économies avec tarif bleu/blanc/rouge HC/HP, import et export en kWh, prix explicitement renseignés ; éviter les économies non vérifiables.
5. **Étape 5** : alertes optionnelles, seuils et présentation Premium sur les cartes existantes ; aucune commande de batteries sans demande explicite et vérification des sécurités.

**Invariants :** aucune modification aux automatisations Home Assistant, au pilotage HEMS, à la photo `/local/solvya-v06-scene.jpg`, aux capteurs historiques, ni aux réglages de charge Zendure. La version d'entrée de configuration reste 1 pour assurer la compatibilité des installations.

## V0.9.7 — Cartes appareils Premium avec icônes et puissance

- Nouvel onglet **Appareils · Buanderie** avec cartes visuelles : icônes Home Assistant `mdi:washing-machine`, `mdi:tumble-dryer` et `mdi:power-socket-eu`.
- Chaque carte affiche l'état **Allumée / Éteinte / Indisponible** avec une indication visuelle et, si elle existe, la **puissance réelle en W**. Une mesure absente est affichée `— W`, jamais 0 W inventé.
- Sources auto-détectées uniquement lorsque le capteur de puissance porte exactement le préfixe de la prise associée et un suffixe standard. Un capteur ne sera jamais attribué à un autre appareil par correspondance approximative.
- Dans **Solvya Home → Configurer**, sélectionnez si nécessaire les entités `laundry_power`, `dryer_power`, `test_power` ainsi que `test_plug`. La configuration existante reste compatible et les champs sont optionnels.
- Les prises connues sont conservées : sèche-linge `switch.maison_villers_shellyplusplugs_d48afc589048`, prise test `switch.maison_villers_shellyplusplugs_d48afc478a04` et machine à laver déjà configurée.
- Aucun bouton de commande : **lecture seule**. La photo maison, Tempo, la recharge VE, le stockage et le pilotage HEMS ne sont pas modifiés.

## V0.9.6 — prise test Shelly dans la buanderie

- Ajoute « Prise test 1 » dans l'onglet « Appareils », à partir de l'entité confirmée `switch.maison_villers_shellyplusplugs_d48afc478a04`.
- Sèche-linge : `switch.maison_villers_shellyplusplugs_d48afc589048`.
- Machine à laver : réglage existant conservé.
- Affiche les états on/off disponibles sans envoyer de commandes aux prises.
- Conserve les mesures Zendure, Tempo, la photo de la maison et les automatisations HEMS.

## V0.9.5 — bonne prise Shelly pour le sèche-linge

- L'onglet « Appareils · Buanderie » utilise désormais `switch.maison_villers_shellyplusplugs_d48afc589048` comme entité de commande du sèche-linge, confirmée par le propriétaire.
- Corrige automatiquement l'ancien placeholder erroné `switch.lampe_bureau_prise_1`, s'il est encore enregistré dans la configuration de Solvya.
- Respecte les autres sélections personnalisées effectuées dans Solvya > Configurer.
- Affichage de l'état allumé/éteint en **lecture seule** : aucune commande envoyée au sèche-linge.
- La machine à laver, la photo de la maison, Tempo, la régulation Zendure et les historiques restent inchangés.

## V0.9.4 — correctif de superposition des panneaux

- Corrige les règles CSS trop générales qui plaçaient les sections Recharge batteries · Tempo, Historique énergétique et Diagnostic des capteurs dans des lignes identiques de la grille.
- Attribue une ligne distincte à chaque section en grand écran et conserve la mise en page fluide sur mobile.
- Les mesures, la recharge Tempo, les cinq contrôleurs Zendure, les graphiques et la photo maison sont inchangés.
- Pas de commande envoyée aux batteries, pas de modification des automatismes HEMS.

## V0.9.3 — affichage recharge batterie + Tempo HC/HP

- **Recharge des batteries Zendure** affichée sur l'écran Maison et dans la zone Stockage de la photo dès qu'une puissance de charge est détectée.
- Détail individuel des cinq contrôleurs, avec puissances de **charge** (`output_pack_power`) et de **décharge** (`pack_input_power`). Ces noms correspondent au référentiel de l'intégration Zendure-HA ; les valeurs ne distinguent pas recharge secteur et recharge solaire.
- Statut **Tempo heures creuses/heures pleines** lu depuis `binary_sensor.tempo_heures_creuses` ou variantes prévues ; indique « non disponible » si absent, sans inventer l'horaire.
- Couleur Tempo affichée si un capteur connu remonte son état, sinon couleur non renseignée.
- Indicateur neutre si aucun chargeur ne charge ou si des données manquent. Aucun automatisme de recharge créé, aucune commande envoyée au matériel ni à HEMS.
- La photo, la recharge VE en pause, la courbe et l'estimation de maison sont conservées.

## V0.9.2 — diagnostic fiable des capteurs et de H4

- Dans **Diagnostic des capteurs**, nouvelle section **Diagnostic des flux · lecture seule** : mesures instantanées du Shelly Linky et du Shelly solaire, conventions de signe choisies, valeurs de charge/décharge présumées, couverture du SOC et statut H4.
- H4 : rappelle **1 batterie confirmée**, même lorsque le SOC reste absent. Sépare les valeurs de puissance disponibles du pourcentage non transmis.
- Les sélections visuelles « Réseau positif = injection » et « Batterie positive = charge » restent stables lors des mises à jour des capteurs pendant la session. Elles ne modifient pas l'intégration ni HEMS.
- Libellés « charge présumée » et « décharge présumée » : le sens des deux entités `pack_input_power` et `output_pack_power` reste à valider physiquement.
- La consommation maison reste une **estimation provisoire** : il faut vérifier le sens des flux et l'absence de double comptage au niveau du Shelly solaire avant de l'interpréter comme mesure réelle.
- Aucun filtrage destructif des données Recorder ; graphique 24h/7j/30j/12 mois et modes d'échelle conservés.
- La photo maison, la recharge VE en pause, les 14 batteries configurées et le fonctionnement HEMS sont préservés.

## V0.9.1 — bilan explicite et graphique lisible

- Affiche les contributions du bilan estimé de consommation maison : solaire, puissance Zendure supposée en sortie, charge supposée et solde Enedis signé.
- Rappelle explicitement que **l’estimation n’est pas encore validée physiquement** : polarités des capteurs et éventuel double comptage restent à confirmer.
- Graphique avec un choix **Échelle complète** (par défaut, affiche tous les pics) ou **Échelle centrée 2–98 %** (affichage rapproché ; aucun état d’historique supprimé).
- En échelle centrée, affiche le nombre de points au-delà de l’échelle ; ils restent dans la source et sont visibles en revenant à l’échelle complète.
- Limite les tracés SVG trop lourds au moyen d’un regroupement conservant minimum et maximum par intervalle horizontal.
- Clarifie que la série Zendure de l’historique correspond à un capteur configuré, pas nécessairement à la somme des cinq appareils.
- Aucune action sur HEMS ni le matériel ; conservation de la photographie.

## V0.9.0 — estimation de consommation et historique énergétique

- **Consommation maison estimée** : si les mesures sont disponibles, calcul visible « ≈ ... W » : production Shelly solaire + somme des 5 puissances de décharge Zendure - somme des 5 puissances de charge Zendure + puissance signée du Shelly Linky (selon la case « Réseau positif = injection »).
- Estimation **non certifiée**, à valider sur l’installation : confirmer les signes d’énergie et vérifier que le Shelly solaire ne mesure pas déjà les sorties Zendure. Un résultat négatif ou une mesure manquante produit « — » (aucune consommation artificielle).
- Le compteur Shelly Linky reste **solde Enedis**, non consommation totale.
- **Historique 24 h et 7 jours** : requête REST dédiée (l'API WebSocket History utilise un flux d’événements), lecture des états classiques ou compressés.
- **Historique 30 jours et 12 mois** : lecture des statistiques Recorder avec horodatages numériques correctement interprétés en millisecondes, messages explicites quand elles manquent.
- Les diagnostics indiquent combien de points historiques sont disponibles.
- Interface uniquement en lecture. Aucune modification du pilotage HEMS, des automatismes ou de la photo maison.

## V0.8.2 — Recharge VE en pause

- Lorsque le capteur de puissance VE devient indisponible pendant l'hivernage, le tableau de bord affiche « Recharge en pause » à la place du tiret.
- Supprime le texte et les avertissements jaunes pour cet état connu ; affiche une note discrète « Borne en hivernage · recharge arrêtée ».
- Le diagnostic VE indique une pause normale plutôt qu'une panne.
- Si le capteur redevient disponible, la puissance réelle s'affiche automatiquement ; les problèmes de type/unité restent signalés.
- Aucune commande n'est envoyée à la borne ; aucune automatisation modifiée. La photo maison est préservée.

## V0.8.1 — H4 : 1 batterie confirmée

- La SolarFlow 2400 AC H4 possède exactement **une batterie configurée** (confirmation du propriétaire).
- Lorsque son capteur `pack_num` est absent, afficher « Non renseigné » pour la mesure et « 1 (H4 : 1 confirmée) » pour la configuration, sans confondre les deux.
- Ne plus surligner H4 en alerte orange si son SOC est disponible uniquement à cause du comptage automatique absent.
- Sur l'écran Maison, afficher le comptage configuré lorsque la mesure manque.
- Conserver tous les contrôleurs, les SOC, le visuel maison et la régulation en lecture seule.

## V0.8.0 — couverture du SOC et flux fiables

- Affichage du SOC de chacun des cinq contrôleurs, avec statut de disponibilité.
- Couverture du calcul : nombre de packs représentés sur 14 et mention « partielle » si un contrôleur ne transmet pas son SOC.
- Estimation pondérée par **nombre de packs**, et non par leur capacité ; le panneau affiche le détail dans Stockage Zendure et la synthèse Maison.
- Conservation de la photographie de la maison et de tous les éléments de V0.7.1.
- Les flèches du réseau et des batteries restent masquées tant que leur sens physique n'est pas confirmé ; les puissances brutes restent visibles.
- Consommation réelle maison non inventée : un capteur dédié ou un bilan de puissance vérifié reste nécessaire.
- Mise à jour du panneau avec cache `v=0.8.0`. Aucun changement des automatisations HEMS.

# ☀️ SOLVYA HOME — V0.7.1 Premium (bêta)

**Votre énergie. Votre autonomie.**  
Tableau de bord local en lecture seule pour Home Assistant, par **Ardennes Solaire Conseil**.

> ⚠️ **Bêta non validée sur une instance réelle**. Faites une sauvegarde de Home Assistant avant installation. Ce logiciel n'agit sur aucun appareil électrique.

## V0.7.1 : solde Enedis distinct de la consommation maison

- La mesure du Shelly TBG sur l'arrivée Linky est maintenant identifiée **Solde Enedis**, et non consommation de la maison.
- Si la même entité est configurée pour « réseau » et « maison », Solvya n'affiche plus deux puissances identiques comme deux grandeurs différentes : la maison affiche **—** et un diagnostic explicite.
- L'historique omet la série « Maison » si elle duplique exactement le capteur Enedis.
- Les puissances Zendure restent des mesures par contrôleur, sans extrapoler le sens de charge/décharge. Aucune automatisation HEMS modifiée.
- La photo réaliste, le stock SOC et les onglets existants sont conservés.
- Mettre à jour depuis la branche `main` via HACS, redémarrer puis Ctrl+F5.

## V0.7.0 : fiabilité des capteurs et historique

La photo réelle installée dans `/config/www/solvya-v06-scene.jpg`, avec la Peugeot e-208 et le cabanon Zendure, est **conservée**. La V0.7 améliore le contenu autour de la photo :

- **Contrôle strict des unités** : production, réseau, consommation, batteries, recharge VE et chauffe-eau exigent des capteurs de puissance en `W` ou `kW`. Le SOC doit être en `%`.
- Une sélection contenant une entité de mauvaise unité ou indisponible ne produit **plus de somme partielle** présentée comme une valeur complète. Le résultat est `—` tant que les capteurs configurés ne sont pas valides.
- Diagnostic directement sous le graphique, avec les identifiants sélectionnés et une indication ciblée pour le solaire, le SOC, la recharge Peugeot e-208 et la maison.
- Alerte si le capteur maison est le même que le capteur réseau ; cela **ne signifie pas** que la consommation totale de la maison est identique à la puissance du réseau.
- Alerte sur les puissances négatives des usages unidirectionnels, qui ne sont pas affichées comme de la production solaire ou une recharge VE réelle.
- **Historique amélioré** : jusqu'à quatre courbes réelles (solaire, maison, batterie, réseau), prise en charge de formats de réponse History différents, repli sur l'API History de Home Assistant quand le WebSocket ne retourne aucune mesure, légende et axes lisibles, état vide explicite et bouton pour actualiser les données.
- **Aperçu des cinq contrôleurs Zendure** à côté du graphique : H1, H2, H3, H4 et SF2400 AC+. Les puissances sont prises sur les capteurs `pack_input_power` des appareils, sans addition aux puissances individuelles de packs.

### Configuration recommandée pour la maison Villers

- Recharge VE : `sensor.puissance_de_charge_ve` (W), si l'entité est toujours disponible.
- Production solaire : **un vrai capteur de puissance instantanée Deye en W**, encore à identifier ; une entité en `kWh` ne convient pas.
- Niveau de batterie : sélectionner des capteurs `*_soc_level` en `%` et seulement les batteries voulues ; les consignes `*_soc_set` ne sont pas des niveaux mesurés.
- Consommation maison : sélectionner un capteur dédié ; ne pas assimiler directement la puissance nette réseau à la consommation totale.
- Les données historiques exigent History/Recorder et des capteurs enregistrés. Pour les périodes 30 jours/12 mois, les statistiques longues doivent être disponibles.

**Important :** le contrôle des capteurs est une validation d'affichage, **pas** une correction ou modification automatique des capteurs Home Assistant. La V0.7 reste en lecture seule et ne pilote aucun équipement. Les niveaux de charge agrégés sont des moyennes simples, non pondérées par capacité ; aucune quantité d'énergie stockée en kWh n'est inventée. L'historique utilise une série par capteur pour les sources multiples, sans prétendre représenter leur somme totale.

### Mise à jour V0.7

Dans HACS, ouvrez le dépôt personnalisé Solvya Home, cliquez sur **Télécharger à nouveau** depuis la branche `main`, redémarrez Home Assistant puis faites **Ctrl+F5**. Vous devez voir `Bêta V0.7.0` dans le panneau. Le fichier photo reste dans `/config/www/solvya-v06-scene.jpg` ; il n'est pas nécessaire de le réinstaller.

## V0.6.2 : correctif de la photo

- Corrige le problème constaté sur Home Assistant : **le fichier /local/solvya-v06-scene.jpg s'ouvre dans le navigateur, mais le panneau persistait à afficher le schéma SVG.**
- La photo est désormais définie **directement en fond CSS** avec version d'URL pour éviter l'ancien cache. Elle ne dépend plus de la détection JavaScript `naturalWidth` pour s'afficher.
- Un bouton **« Vue photo / schéma »** permet de choisir le dessin schématique si besoin.
- La photo HD doit rester dans `/config/www/solvya-v06-scene.jpg`, accessible depuis `/local/solvya-v06-scene.jpg`.
- Après mise à jour HACS, redémarrer Home Assistant, puis actualiser le navigateur (Ctrl+F5).
- À vérifier sur l'installation réelle ; la simple validation JavaScript ne suffit pas à vérifier le rendu.

## V0.6.1 : Peugeot e-208 et affichage proche du modèle

- Photo de fond illustrative avec Peugeot e-208, disponible dans le pack de cette conversation. La photo ne contient pas les valeurs énergétiques : elles restent superposées en direct.
- Layout desktop avec les cartes énergétiques à gauche et la scène réaliste à droite.
- Un avertissement dans l'interface indique explicitement si la photo locale manque.
- Copier `solvya-v06-scene.jpg` dans `/config/www/solvya-v06-scene.jpg`. L'intégration utilise son URL `/local/solvya-v06-scene.jpg`.
- Note : le visuel de référence est un concept, pas une capture fonctionnelle de l'intégration. L'affichage réel varie selon les capteurs configurés, l'espace d'écran et les données HA.

## V0.6 : Maison photo réaliste et graphique multi-courbes

La page **Maison** prend l'apparence du modèle validé, avec une photo illustrative d'une habitation équipée de panneaux photovoltaïques, d'un garage, d'une voiture électrique et d'un local de stockage.

Les blocs **Solaire, Maison, Batterie, Réseau et VE** superposés à la photo prennent leurs valeurs depuis les capteurs déjà configurés dans Home Assistant. Les flux sont animés seulement si les unités et les valeurs des capteurs sont exploitables. L'historique affiche jusqu'à **quatre courbes** (solaire, maison, batterie, réseau) issues d'History/Recorder selon la disponibilité réelle des données. Pas de chiffres simulés.

**La photo HD est fournie séparément** et doit être copiée manuellement dans Home Assistant ; HACS fournit le code de l'intégration mais ne contient pas encore ce fichier binaire.

### Installer l'image

1. Télécharger le pack visuel V0.6 fourni dans la conversation ChatGPT et en extraire `solvya-v06-scene.jpg`.
2. Dans Home Assistant (File editor, Samba ou SSH), créer `/config/www/` si nécessaire.
3. Copier l'image en `/config/www/solvya-v06-scene.jpg`.
4. Vérifier qu'elle est accessible à l'adresse `https://<votre-home-assistant>/local/solvya-v06-scene.jpg` (adapter protocole et port).
5. Mettre à jour Solvya via **HACS > dépôt personnalisé > Télécharger à nouveau depuis main**, redémarrer Home Assistant, actualiser la page (**Ctrl+F5**).
6. La photo est affichée sur l'onglet Maison ; **si elle est absente**, la vue vectorielle SVG de V0.5 reste visible.

**La photo n'est pas une reproduction exacte de la maison de l'utilisateur et ne tourne pas.** La rotation concerne uniquement la vue vectorielle de secours. Cette version ne commande ni les batteries, ni la borne de recharge, ni les prises.

## V0.5 : nouvelle scène architecturale

L'onglet **Maison** reçoit une refonte graphique complète, toujours 100 % locale et **en lecture seule** :

- maison résidentielle dessinée avec des façades et un **vrai toit à deux pans** dans une projection isométrique SVG ;
- panneaux photovoltaïques intégrés aux pentes du toit, avec cadres et séparations ;
- portes, fenêtres vitrées, faîtage, garage accolé avec porte sectionnelle ;
- cabanon technique séparé et cinq modules symboliques (trois Hyper 2000, deux SolarFlow) ;
- voie d'accès, végétation, voiture électrique et borne de recharge ;
- perspective rotative, ambiance jour/nuit et flux énergétiques animés (seulement si la puissance du capteur est exploitable) ;
- les onglets **Stockage Zendure** et **Appareils** sont conservés sans modification des capteurs enregistrés.

**Limites honnêtes** : ce dessin est un rendu vectoriel avec rotation projetée, **pas** une maquette photoréaliste Three.js. L'architecture est illustrative et ne reproduit pas encore les dimensions ou la disposition réelles de la maison. Les flux sont soumis aux conventions des capteurs et peuvent être incomplets lorsque des valeurs sont absentes ou erronées.

**Mise à jour :** dans HACS/Marketplace, ouvrez le dépôt personnalisé `pascal08120/solvya-home`, téléchargez de nouveau la branche `main` si la mise à jour n'apparaît pas, puis **redémarrez Home Assistant** et actualisez le navigateur (Ctrl+F5). Conservez votre intégration existante ; il n'est pas nécessaire de la supprimer.

## Correctif V0.4.2 : Buanderie

Nouvel onglet **Appareils** en lecture seule avec deux prises distinctes :
- **Machine à laver** : `switch.machine_a_laver_prise_1`
- **Sèche-linge** : `switch.lampe_bureau_prise_1` (nom d'entité historique malgré le nom d'appareil « Sèche linge »)

Les deux entités peuvent être modifiées dans **Solvya Home > Configurer**. Les prises actuellement `unavailable` sont affichées comme indisponibles. L'intégration ne commande pas les prises.

## Nouveautés V0.4 : Stockage Zendure

Onglet dédié **« Stockage Zendure »**, accessible dans le panneau Solvya Home :

- **5 contrôleurs distincts** : H1 (\`hyper2000_672\`), H2 (\`hyper2000_699\`), H3 (\`hyper2000_148\`), H4 (\`sf2400ac_112\`) et SolarFlow 2400 AC+ (\`sf2400ac_699\`)
- Répartition déclarée par l'utilisateur : **3 + 3 + 3 + 1 + 4 = 14 batteries** ; les compteurs d'appareil sont montrés à côté pour vérifier la cohérence
- Détection, depuis les états Home Assistant déjà disponibles, des capteurs de batterie individuelle AB2000, AB2000S, AB3000 et AB3000L (dont trois entités \`unknown_071/279/950\` déjà identifiées). Les noms de famille des batteries AB3000/AB3000X restent **à vérifier**
- Pour chaque batterie : **SOC (%), puissance (W), température (°C), courant (A), tension (V)**, avec tiret lorsque l'information manque
- Batteries indisponibles visibles mais exclues de la moyenne
- **SOC moyen simple** des batteries joignables (non pondéré par capacité, pas un calcul de l'énergie réellement disponible)
- Charge et décharge affichées **séparément**, suivant les libellés de l'intégration Zendure : \`output_pack_power\` et \`pack_input_power\`
- Total de charge/décharge affiché **uniquement si les 5 valeurs sont disponibles**. Sinon, total inconnu.
- Les puissances individuelles \`ab2000_*_power\` ne sont **jamais** additionnées aux valeurs des contrôleurs, pour éviter le double comptage
- L'affectation précise de chaque batterie à H1/H2/H3/H4 n'est **pas devinée** à partir de son identifiant

**Limites** : certaines valeurs \`sf2400ac_112\` ont précédemment été \`unknown\` ou \`unavailable\`. Cela apparaît comme « données partielles ». Le signe physique exact du flux batterie doit encore être confirmé. Les modèles et capacités des batteries doivent être validés avant un SOC pondéré en kWh. Pas de pilotage actif.

## Installation/mise à jour avec HACS

1. Dans Home Assistant, ouvrir **HACS / Marketplace**.
2. Ouvrir le dépôt personnalisé **Solvya Home** : https://github.com/pascal08120/solvya-home
3. Cliquer sur **Télécharger / Mettre à jour** ou **Télécharger à nouveau** depuis \`main\`.
4. Redémarrer **Home Assistant** et actualiser la page avec **Ctrl+F5**.
5. Ouvrir **Solvya Home** dans le menu latéral, puis l'onglet **Stockage Zendure**.

Pas besoin de supprimer l'intégration ni de ressaisir la configuration précédente : la version de configuration reste **1**, afin d'éviter l'erreur « Migration handler not found ».

## V0.3 conservée

- Maison isométrique SVG rotative, avec animations, mode jour/nuit
- Capteurs configurables de production solaire, réseau, maison, batterie, VE, chauffe-eau
- Addition de plusieurs puissances indépendantes
- Alerte lors de la sélection d'un capteur d'énergie **kWh** au lieu d'un capteur de puissance **W**
- Historique de puissance selon la disponibilité du Recorder/statistiques
- Modification des capteurs dans **Paramètres > Appareils et services > Solvya Home > Configurer**

## Attention sur les mesures

- Ne mélangez jamais puissance **W** et énergie **kWh**
- Ne sommez pas un capteur « total » et ses sous-canaux
- La détection des batteries individuelles exige des identifiants correspondant aux familles connues et ne commande **aucun appareil**
- Les profils de batterie et leur rattachement à un contrôleur seront configurables dans une version ultérieure
- Le suivi de la capacité totale et du stockage réellement disponible en **kWh** n'est pas encore implémenté
- La vue de maison est une **projection SVG**, pas un moteur 3D photoréaliste

## Signaler un problème

https://github.com/pascal08120/solvya-home/issues
