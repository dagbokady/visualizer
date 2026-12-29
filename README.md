<div align="center">

<img src="public/icon.svg" alt="" width="80" />

# Visualizer

**Tous tes projets en ligne sur un seul schéma**<br>
Où chaque partie est hébergée, ce qu'elle coûte et quand elle se renouvelle.

[![Essayer](https://img.shields.io/badge/essayer-visualizer-2f5dff?style=for-the-badge)](https://visualizer.dagbokady.workers.dev)
[![Licence](https://img.shields.io/badge/licence-AGPL--3.0-14161a?style=for-the-badge)](LICENSE)

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/projet-3d-dark.png" />
  <img src="docs/projet-3d-light.png" alt="Schéma 3D d'un projet : site, API, base de données, paiement, fichiers et e-mails reliés par des tubes de données" width="900" />
</picture>

</div>

Un site chez Vercel, une API chez Render, une base chez Neon, un domaine chez Namecheap : au bout de quelques projets, on ne sait plus ce qui tourne où, ni ce qu'on paie. Visualizer rassemble tout. C'est gratuit, sans compte, et tes données restent dans ton navigateur.

## Ce que ça montre

### Tes dépenses et tes échéances

Le total par mois et par an, ce qui se renouvelle dans les 30 jours, et les prix qu'il reste à compléter.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/accueil-dark.png" />
  <img src="docs/accueil-light.png" alt="Accueil : total par mois, prochaine échéance et liste des échéances sous 30 jours" width="900" />
</picture>

### Chaque projet, en 3D ou en 2D

Chaque type de service a sa forme : un serveur pour une API, un cylindre pour une base de données, une carte bancaire pour le paiement. La 3D tourne à la souris ; la 2D permet de déplacer et de relier les blocs.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/projet-2d-dark.png" />
  <img src="docs/projet-2d-light.png" alt="Le même projet en 2D, avec le prix et le renouvellement sur chaque carte" width="900" />
</picture>

### Tous tes projets ensemble

La vue d'ensemble regroupe les services par hébergeur. Clique sur un bloc pour suivre son projet.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/ensemble-dark.png" />
  <img src="docs/ensemble-light.png" alt="Vue d'ensemble : quatre projets réunis sur un seul schéma, groupés par hébergeur" width="900" />
</picture>

<sub>Les projets des captures sont inventés. Elles suivent le thème clair ou sombre de GitHub, comme l'application suit celui de ton appareil.</sub>

## Commencer

[Ouvre Visualizer](https://visualizer.dagbokady.workers.dev), puis choisis un point de départ : lire un dépôt GitHub, connecter un hébergeur, ou partir de zéro.

<img src="docs/depart.png" alt="Premier écran : lire un dépôt GitHub, connecter un hébergeur ou partir de zéro" width="900" />

| Lecture automatique | Site en ligne | Version locale |
|---|:---:|:---:|
| GitHub, Vercel, dates des domaines | ✅ | ✅ |
| Render, Supabase, Neon, Cloudflare, Namecheap, Contabo | | ✅ |
| Tout autre service, ajouté à la main | ✅ | ✅ |

## Installer la version locale

Il faut [Node.js](https://nodejs.org) version 20.19 ou plus sur la branche 20, sinon 22.12 ou plus. Télécharge le dépôt, ouvre un terminal dans son dossier, puis :

```bash
npm install
npm run dev
```

Ouvre ensuite http://localhost:5188 (la page de présentation est à http://localhost:5188/#accueil). Aucun compte ni fichier de configuration n'est nécessaire.

## Commandes

- `npm run dev` : lancer sur http://localhost:5188
- `npm test` : tests des échéances, totaux et imports
- `npm run build` : version de production dans `dist/`
- `npm run build:site` : version à mettre en ligne, sans relais, dans `dist/`

Les données restent dans le navigateur (localStorage). Exporter et Importer servent à les sauvegarder ou à les transmettre.
Les totaux sont séparés par devise, sans conversion.

## GitHub

« Importer depuis GitHub » lit un dépôt avec une clé en lecture seule (Contents et Deployments) et propose un schéma à valider.
La clé reste dans le navigateur, à part des projets. Les vrais fichiers `.env` ne sont jamais demandés ; dans `.env.example`, seuls les noms sont gardés.

Réimporter un dépôt déjà présent complète son projet sans doubler les blocs.

## Hébergeurs, prix et domaines

« Connexions » lit Vercel, Render, Supabase, Neon, Cloudflare, Namecheap et Contabo avec un accès par compte (plusieurs comptes possibles pour Render), puis propose de compléter les projets.
Ces services, sauf Vercel, et le registre .ci refusent les appels venus d'un navigateur : `relay.ts` ajoute un relais en lecture seule à `npm run dev` et `npm run preview`, limité aux adresses de `src/relays.ts`.
La version mise en ligne (`npm run build:site`) n'a donc que GitHub, Vercel et les autres domaines.

- Les prix automatiques sont les prix publics de `src/prices.ts`, hors consommation et taxes. Ils sont à relire de temps en temps. Un prix saisi à la main n'est jamais remplacé.
- Un abonnement partagé entre des projets (Vercel Pro, organisation Supabase) ne compte qu'une fois dans le total.
- La date d'expiration d'un domaine vient des registres publics. Son prix n'est connu que s'il a été acheté chez Vercel ou Namecheap. Contabo ne donne pas ses prix.

## Sécurité

Visualizer est fait pour tourner sur ta propre machine. Ne mets pas `npm run dev` ou `npm run preview` à disposition sur Internet.

- Les clés vont du navigateur au relais local, puis au service concerné. Elles ne sont ni affichées, ni ajoutées aux exports.
- Une clé collée est vérifiée tout de suite et enregistrée seulement si elle marche.
- Sans « Garder les clés sur cet appareil », une clé disparaît à la fermeture de l'onglet. Sinon elle reste en clair dans le stockage du navigateur : évite cette option sur un ordinateur partagé.
- Donne toujours l'accès le plus limité possible, en lecture seule quand le service le permet.
- Pour signaler une faille, utilise l'onglet Security du dépôt plutôt qu'une issue publique, et ne colle jamais une clé.

## Licence

[AGPL-3.0 ou ultérieure](LICENSE). Toute version modifiée, distribuée ou proposée en ligne, doit aussi partager son code.
Les logos et les noms des services appartiennent à leurs propriétaires.
# visualizer
