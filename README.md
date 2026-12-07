# ☀️ SOLVYA HOME — V0.3.1 Premium (bêta)

**Votre énergie. Votre autonomie.**  
Tableau de bord énergétique local en lecture seule pour Home Assistant, par **Ardennes Solaire Conseil**.

> ⚠️ VERSION BÊTA — La V0.3 n'a pas encore été validée sur une instance réelle de Home Assistant. Conserver une sauvegarde et signaler les erreurs sur GitHub.

## Correctif V0.3.1

- Corrige l’erreur **Migration handler not found for entry Solvya Home** après mise à jour depuis la V0.2.1.
- Les configurations existantes sont conservées : aucune réinitialisation nécessaire.

## Nouveautés V0.3

- Vue 3D **isométrique SVG** enrichie : maison, panneaux, garage, batteries, voiture, rotation, mode nuit. **Ce n'est pas une vraie scène photoréaliste Three.js.**
- Plusieurs capteurs solaires ou batteries, avec addition des puissances (W et kW).
- Plusieurs sondes de charge, avec **moyenne arithmétique simple** des pourcentages (pas un SoC pondéré par capacité).
- Identification des capteurs mal configurés : un compteur en **kWh ne peut pas être utilisé comme puissance en W**.
- Sens des flux (import/export, charge/décharge), à définir dans les options.
- Graphique des historiques de **puissance** : 24 h et 7 jours depuis History, 30 jours et 12 mois via Recorder/statistiques si les statistiques du capteur sont disponibles. Il ne s'agit **pas d'un calcul des kWh produits**.
- Configuration modifiable sans supprimer l'intégration : **Paramètres > Appareils et services > Solvya Home > Configurer**, puis actualiser le panneau.
- Aucun ordre de pilotage envoyé à Zendure, Deye, Shelly ou à la borne VE.

## Installer ou mettre à jour avec HACS

1. Dans Home Assistant, ouvrir **HACS / Marketplace**.
2. Ajouter ce dépôt comme **dépôt personnalisé** de type **Intégration** :  
   https://github.com/pascal08120/solvya-home
3. Chercher **Solvya Home** puis choisir **Télécharger / Mettre à jour**.
4. Redémarrer Home Assistant, puis recharger le navigateur (Ctrl+F5).
5. Si nouvelle installation : **Paramètres > Appareils et services > Ajouter une intégration > Solvya Home**.
6. Si mise à jour : ouvrir **Configurer** depuis la carte de l'intégration pour revoir les capteurs.

La publication dans HACS par défaut (catalogue officiel) n'a pas été demandée. Ce dépôt reste une **source personnalisée**.

## Configuration des capteurs

| Paramètre | Type |
|---|---|
| Production solaire principale | Capteur de puissance W / kW |
| Autres productions solaires | Plusieurs capteurs de puissance W / kW |
| Puissance du réseau | Capteur puissance signée W / kW |
| Consommation maison | Capteur puissance W / kW |
| Batterie principale | Capteur puissance signée W / kW |
| Autres puissances batterie | Plusieurs capteurs de puissance signée W / kW |
| Niveau batterie principal | Pourcentage % |
| Autres niveaux de batterie | Pourcentages %, moyenne non pondérée |
| Recharge du véhicule électrique | **Puissance W / kW**, surtout pas énergie cumulée kWh |
| Chauffe-eau | Puissance W / kW |

> Un capteur en kWh indique une quantité d'énergie et non une puissance. Dans Solvya V0.3, il est affiché comme **non compatible** et son total n'est pas assimilé à des W.

### Conventions de signe

Configurez le sens des signes de **réseau** et de **batterie** dans l'écran Options de l'intégration, suivant le fonctionnement de vos capteurs. Vérifiez visuellement les flux avant toute interprétation.

### Remarques

- Les valeurs agrégées supposent que les capteurs choisis sont **indépendants** : ne pas ajouter un capteur « total PV » et simultanément ses composants, sinon il y aura double comptage.
- Les moyennes de batterie ne tiennent pas compte des capacités en kWh.
- Pour afficher les historiques des mois et années, Home Assistant doit conserver des statistiques longues du capteur sélectionné.
- Les contrôles de visualisation (angle, mode nuit) ne sont pas mémorisés.
- Actualiser la page après avoir changé les options.

## Assistance

Signaler les problèmes : https://github.com/pascal08120/solvya-home/issues  
Dépôt : https://github.com/pascal08120/solvya-home

## Limites / feuille de route

Calcul réel des économies, prévision solaire, reconnaissance automatique de tous les modèles Zendure et modélisation 3D physique restent des **évolutions futures**, non incluses en V0.3.
