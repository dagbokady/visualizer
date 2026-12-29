# Page d'accueil de création de Visualizer

C'est la première page de l'application, à l'adresse `#/`. On y arrive depuis la vitrine avec le bouton « Créer mon schéma ». Elle a deux visages : **sans projet**, elle aide à commencer ; **avec des projets**, elle résume tout ce qui tourne, ce que ça coûte et ce qui arrive à échéance.

## 1. Style général

| Élément | Valeur |
|---|---|
| Fond | Blanc `#ffffff` |
| Fond doux (panneau du total, miniatures, survol) | Gris très clair `#f5f6f8` |
| Texte principal, boutons pleins | Presque noir `#14161a` |
| Texte secondaire | Gris `#5f6673` |
| Bordures | Gris clair `#e3e6eb`, 1 px |
| Couleur de la donnée et des repères | Bleu `#2f5dff` |
| Retard | Rouge `#c0271b` |
| Police | Geist, 15 px par défaut |
| Coins | 8 px (boutons, champs), 12 px (cartes), 16 px (barre, résumé), 24 px (aperçu 3D) |
| Largeur du contenu | 1120 px au plus, centré |

### Mode sombre

L'application suit le réglage de l'appareil. Un bouton soleil ou lune, dans la barre du haut et sur la vitrine, permet de choisir ; ce choix est gardé sur l'appareil. En sombre : fond `#181818`, cartes `#1f1f1f`, texte `#f3f4f6`, donnée en bleu clair `#8ba4ff`. Les tubes et les formes ont leurs propres teintes, et les logos noirs passent en blanc.

Les valeurs du tableau sont celles du mode clair. L'ensemble est sobre. La couleur vient des logos des hébergeurs et du bleu de la donnée.

## 2. Barre du haut (toujours visible)

Une barre flottante aux coins arrondis, légèrement transparente, qui reste en haut quand on défile. De gauche à droite :

1. **Logo** : ramène à la page de présentation.
2. **Titre** « Visualizer ».
3. **Bouton de thème** (soleil ou lune) : passe du clair au sombre.
4. **Présentation** (icône maison) : ramène aussi à la vitrine. Masqué sur téléphone, où le logo suffit.
5. **Vue d'ensemble** (icône réseau) : tous les projets sur un seul schéma. Visible seulement s'il existe au moins un projet.
6. **Connexions** (icône prise) : ouvre la fenêtre des clés d'hébergeurs.
7. **Menu « … »** : « Importer un fichier » et « Exporter mes projets » (désactivé sans projet).

## 3. Sans projet : « Crée ton premier schéma »

Deux colonnes : les choix à gauche, le résultat attendu à droite.

```
┌ Logo  Visualizer ─────────── Présentation  Connexions  … ┐

  Crée ton premier schéma          ┌───────────────────────┐
  Choisis un point de départ…      │                       │
  ┌─────────────────────────┐      │   Schéma 3D d'exemple │
  │ Lire un dépôt GitHub    │      │   (tubes de données)  │
  ├─────────────────────────┤      │                       │
  │ Connecter un hébergeur  │      │  ↺ ↻  Glisse pour…    │
  ├─────────────────────────┤      ├───────────────────────┤
  │ Partir de zéro [nom][Créer]    │ Voilà ce que tu obtiens│
  └─────────────────────────┘      │        [Voir un exemple]
                                   └───────────────────────┘
```

### Colonne de gauche

- **Titre** : « Crée ton premier schéma », 30 px.
- **Aide** : « Choisis un point de départ. Tu pourras tout corriger ensuite. »
- **Lire un dépôt GitHub** : « Visualizer trouve les services et les relie. Aucune clé pour un dépôt public. » Ouvre la fenêtre d'import GitHub.
- **Connecter un hébergeur** : « Une clé en lecture suffit pour retrouver tes projets. » Ouvre la fenêtre Connexions.
- **Partir de zéro** : un champ « Nom du projet » et un bouton « Créer », grisé tant que le champ est vide. La touche Entrée marche aussi. Le nouveau projet s'ouvre aussitôt.

### Colonne de droite

- **Schéma 3D animé** d'un projet inventé : site public (Vercel), API (Render, 7 $ par mois), base de données (Neon) et e-mails (Resend), posés sur un grand socle Namecheap avec le domaine `exemple.com` (15 $ par an).
- On le fait tourner à la souris ou avec les deux boutons. Un clic sur un bloc le sélectionne.
- **Pied du cadre** : « Voilà ce que tu obtiens » et le bouton « Voir un exemple », qui ajoute ce projet à la liste et l'ouvre.

## 4. Avec des projets

```
┌ Logo  Visualizer ─ Présentation  Vue d'ensemble  Connexions … ┐

  ┌ À payer par mois ───┐ ┌ Prochaine échéance ┐ ┌ Prix à compléter ┐
  │ 8,25 $              │ │ exemple.com        │ │ 3 services       │
  │ Soit 99 $ par an    │ │ date, dans X jours │ │ Commencer par …  │
  └─────────────────────┘ └────────────────────┘ └──────────────────┘

  Échéances sous 30 jours   (seulement s'il y en a)

  Projets 4            [Nom du nouveau projet] [Ajouter] [Importer depuis GitHub]
  ┌ miniature ┐ ┌ miniature ┐ ┌ miniature ┐ ┌ miniature ┐
  │ nom       │ │ nom       │ │ nom       │ │ nom       │
  │ hébergeurs│ │ hébergeurs│ │ hébergeurs│ │ hébergeurs│
  │ prix      │ │ prix      │ │ prix      │ │ prix      │
  └───────────┘ └───────────┘ └───────────┘ └───────────┘
```

### Résumé : trois panneaux

| Panneau | Contenu | Au clic | Quand il n'y a rien |
|---|---|---|---|
| **À payer par mois** | Total en très grand (jusqu'à 48 px), puis le total par an. Une devise ne se mélange jamais à une autre. | Rien | « À renseigner » |
| **Prochaine échéance** | Nom du service, date et nombre de jours restants. En rouge si la date est passée. | Ouvre le projet concerné | « Aucune date » |
| **Prix à compléter** | Nombre de services sans prix, non comptés dans le total. | Ouvre le premier projet à compléter | « Tout est rempli » |

### Échéances sous 30 jours

Une liste, de la plus proche à la plus lointaine : logo, nom du service, projet et hébergeur à gauche ; montant ou « Fin de l'offre gratuite », date et délai à droite. Chaque ligne ouvre son projet. La section disparaît quand il n'y a rien.

### Projets

- **En-tête** : le mot « Projets », leur nombre, puis l'ajout rapide par nom et « Importer depuis GitHub ».
- **Cartes** en grille, d'au moins 260 px de large. Chaque carte montre :
  1. la **miniature du schéma**, avec les logos aux positions choisies dans le projet ; un projet vide affiche « Schéma à construire » ;
  2. le **nom** ;
  3. les **hébergeurs** ;
  4. le **prix par mois**, « Prix à renseigner » s'il manque.
- Toute la carte est cliquable et ouvre le projet.

## 5. Les schémas

### Les liens : des tubes remplis de 0 et de 1

- **Tube** : clair et large, contour bleu gris, léger reflet blanc. Les tubes qui partent du même service se rejoignent en un seul conduit.
- **Donnée** : des 0 et des 1 bleus, toujours droits, qui avancent du service de départ vers le service d'arrivée. Rien d'autre ne circule.
- **Où** : schéma 3D, schéma 2D, vue d'ensemble et vitrine. Dans les miniatures, le contenu est simplifié en traits et ne bouge pas.
- **Animations réduites** : si l'appareil le demande, les chiffres restent visibles mais ne bougent plus.

### Une forme par type d'élément

La même idée en 3D et en 2D. Le logo de l'hébergeur est dans une pastille, au-dessus de la forme en 3D et dans son coin en 2D.

| Type | Forme |
|---|---|
| Base de données | Cylindre bleu à trois étages |
| API (backend) | Serveur sombre et large, trois tiroirs à voyants |
| Serveur | Tour sombre et étroite, cinq tiroirs à voyants |
| Site web | Fenêtre de navigateur |
| E-mail | Enveloppe |
| Stockage | Meuble à deux tiroirs |
| Authentification | Cadenas |
| Paiement | Carte bancaire |
| IA | Puce électronique |
| Domaine | Grand socle sous l'architecture, ou globe s'il est isolé |
| Autre | Carton |

## 6. Fenêtres ouvertes depuis cette page

- **Importer depuis GitHub** : choisir un dépôt, vérifier les services et les liens trouvés, garder ceux qui sont justes.
- **Connecter mes hébergeurs** : coller une clé. Elle est vérifiée toute seule, avec une coche verte si elle marche et une croix sinon. La case « Garder les clés sur cet appareil » est en haut. En ligne, seuls GitHub, Vercel et les dates des domaines sont proposés.

## 7. Messages

Ils apparaissent dans un petit bandeau :

- après une suppression ou un import, avec un bouton « Annuler » ;
- si un fichier importé n'est pas un export de Visualizer ;
- si l'enregistrement échoue, avec le conseil d'exporter ses données avant de fermer.

## 8. Sur téléphone

- Les boutons de la barre ne gardent que leurs icônes.
- Sans projet, les choix passent au-dessus de l'aperçu 3D.
- Les trois panneaux du résumé s'empilent et les cartes de projets passent sur une colonne.
- Un glissement vertical sur l'aperçu 3D fait défiler la page.

## 9. Bas de page (site en ligne seulement)

Le texte de confidentialité, à déplier, et un lien vers le code source et la version à lancer chez soi.

## 10. Fichiers concernés

| Fichier | Rôle |
|---|---|
| `src/App.tsx` | La page, le résumé, les échéances et les cartes |
| `src/Start.tsx` | L'accueil sans projet |
| `src/Mini.tsx` | Les miniatures de schéma |
| `src/FlowDots.tsx` | Les tubes, les 0 et les 1 |
| `src/Shape.tsx` | La forme de chaque type, en 3D et en 2D |
| `src/Header.tsx` | La barre du haut |
| `src/theme.tsx`, `public/theme.js` | Le mode sombre |
| `src/styles.css` | Les couleurs et la mise en page |
