# ☀️ SOLVYA HOME — V0.6.2 Premium (bêta)

**Votre énergie. Votre autonomie.**  
Tableau de bord local en lecture seule pour Home Assistant, par **Ardennes Solaire Conseil**.

> ⚠️ **Bêta non validée sur une instance réelle**. Faites une sauvegarde de Home Assistant avant installation. Ce logiciel n'agit sur aucun appareil électrique.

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
