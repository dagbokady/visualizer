# Visualizer

Tableau de bord des projets déployés : architecture, hébergeurs, prix et renouvellements.

## Installation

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
