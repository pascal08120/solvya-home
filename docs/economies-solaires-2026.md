# SOLVYA HOME — économies solaires 2026 (méthode sans double comptage)

L'onglet **Intelligence → Mes économies d'électricité** distingue les mesures actuelles (production Shelly et injection Enedis), l'indicateur **solaire non injecté** et les gains économiques **validés**. Le calcul du gain repose sur un CSV quotidien optionnel et sur les six tarifs historiques Tempo déjà utilisés par Solvya.

## Ce qui peut être mesuré aujourd'hui

- `sensor.solvya_production_solaire_jour` : production du Shelly solaire, sous réserve d'une couverture complète et du sens physique du tore.
- `sensor.solvya_injection_edf_jour` : injection mesurée vers Enedis.
- La différence **production suivie - injection** n'est qu'un indicateur : une batterie Zendure raccordée sur le réseau AC peut être chargée par le solaire ou par EDF, et décharger une énergie d'un jour antérieur. **Ne pas appeler cette différence une autoconsommation directe ou un gain en euros.**
- Les capteurs `sensor.isypower_cloud_villers_12308_production_jour` et Deye ont des zones de mesure qui peuvent se chevaucher avec les capteurs Shelly : ne pas les additionner sans schéma électrique vérifié.

## Capteurs YAML facultatifs

Le fichier `examples/solvya_economies_capteurs_templates.yaml` contient des capteurs **indicatifs uniquement**. Avec `template: !include templates.yaml` dans `configuration.yaml`, ajouter le bloc YAML **à la fin de `/config/templates.yaml`**, sans écrire une deuxième clé racine `template:` et sans remplacer les modèles existants. Vérifier la configuration dans Home Assistant avant rechargement. Ces capteurs ne sont pas requis par le tableau de bord et ne pilotent rien.

## Import des gains réellement vérifiés

1. Copier `examples/solvya_economies_solaires_2026_modele.csv` vers `/config/www/solvya/solvya_economies_solaires_2026.csv`.
2. Créer **une ligne par date civile**, avec les douze mesures d'énergie réelles (six périodes Tempo pour chacune des deux catégories) et deux champs `source` et `validation`.
3. Dans `direct_..._kwh`, indiquer **uniquement** l'énergie PV physiquement consommée directement par la maison dans cette période, sans charge batterie ni injection.
4. Dans `batterie_solaire_..._kwh`, indiquer **uniquement** les kWh AC restitués à la maison depuis la batterie dont l'origine solaire est **prouvée**, sans énergie EDF, pertes ou énergie déjà comptée dans `direct`. La décharge de batteries sur une journée peut utiliser du solaire produit la veille.
5. Les valeurs 0 sont possibles si réellement mesurées. **Ne jamais remplacer des mesures manquantes par zéro.** Les 12 colonnes d'une ligne doivent être renseignées ; sinon omettre la date.
6. La colonne `source` identifie les capteurs et la méthode de validation ; `validation` doit être exactement `valide` après validation physique des flux.
7. Actualiser le tableau de bord Home Assistant. Si le fichier est absent, l'intégration continue sans gain en euros.

Calcul : somme de chaque kWh d'énergie PV direct × tarif EDF Tempo correspondant, plus somme de chaque kWh batterie **d'origine solaire** restitué × tarif correspondant. **L'abonnement EDF (19,70 €/mois) n'est pas une économie** et n'est jamais déduit ni ajouté. L'énergie injectée n'est pas valorisée en euros sans contrat de rachat. Le résultat est une économie sur le prix variable de l'électricité, et non une facture EDF ni un retour sur investissement.

## Historique et limites

L'historique EDF/Hello Watt fournit les **achats réseau**, pas les kWh solaires directement consommés ni la provenance de l'énergie Zendure. Il ne suffit donc pas pour reconstituer rétroactivement les gains solaires 2026. SOLVYA affiche séparément les journées documentées et exclut les dates manquantes. La validation `valide` dans un CSV signifie que l'utilisateur déclare ses mesures recoupées ; le programme ne peut pas vérifier l'installation électrique lui-même.

Les automatisations EDF Tempo, HEMS, Deye et les commandes Zendure ne sont pas touchées.
