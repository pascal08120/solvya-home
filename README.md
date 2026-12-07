# SOLVYA HOME · V0.2.1 (bêta)

**Votre énergie. Votre autonomie.**  
Un tableau de bord énergétique local, en lecture seule, pour Home Assistant. Projet expérimental développé pour Ardennes Solaire Conseil.

## Fonctions

- Panneau dédié « Solvya Home » dans la barre latérale
- Visualisation isométrique de la maison avec rotation, mode jour/nuit et flux animés
- Capteurs configurables : solaire, réseau, consommation, batterie, état de charge, voiture électrique et chauffe-eau
- Lecture en temps réel depuis les entités existantes de Home Assistant
- Aucune commande envoyée aux appareils : **pas de pilotage énergétique dans cette version**

**Attention :** cette intégration est en bêta. Sa compatibilité avec votre version de Home Assistant n'a pas encore été vérifiée sur une installation réelle. Sauvegardez votre installation avant un essai.

## Installer depuis le Marketplace ou HACS

1. Dans Home Assistant, ouvrez **Marketplace** (versions récentes) ou **HACS** (anciennes versions compatibles).
2. Ajoutez le dépôt personnalisé : https://github.com/pascal08120/solvya-home
3. Choisissez **Intégration**, puis installez **Solvya Home** depuis la branche principale.
4. Redémarrez Home Assistant.
5. Ouvrez **Paramètres > Appareils et services > Ajouter une intégration**, puis cherchez **Solvya Home**.
6. Sélectionnez les entités et ouvrez le panneau **Solvya Home** dans la barre latérale.

Sur Home Assistant 2026.11 et versions suivantes, le Marketplace remplace l'intégration HACS historique. Les menus peuvent varier selon votre version.

## Installation manuelle de secours

Copiez \`custom_components/solvya_home\` dans le dossier \`/config/custom_components/\`, redémarrez Home Assistant, puis ajoutez l'intégration dans Appareils et services.

## Entités et sens des puissances

Les puissances doivent être exprimées en W ou kW (état numérique). Le niveau de batterie est en %. Les valeurs absentes sont affichées par un tiret.

Dans le panneau, vérifiez les deux conventions : « Réseau positif = injection » et « Batterie positive = charge ». Ces options ne sont **pas conservées** après rechargement du panneau dans V0.2.1.

## Limites

- « 3D » : projection SVG d'une maison polygonale, pas un modèle Three.js
- Pas d'historique, de calcul de rentabilité, de prévision, ni de commande des batteries
- La charge réelle des appareils, le sens et l'interprétation de certains capteurs dépendent de la configuration de Home Assistant
- Pas encore de test automatisé Home Assistant ni de version stable

## Problèmes et évolutions

Ouvrir un ticket : https://github.com/pascal08120/solvya-home/issues

Code source : https://github.com/pascal08120/solvya-home
