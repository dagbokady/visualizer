/**
 * Vrai dès que l'application n'est pas ouverte sur la machine de l'utilisateur : il n'y a alors pas de relais.
 * L'adresse suffit, quelle que soit la commande de build choisie chez l'hébergeur.
 */
export const isSite = (host: string) => !/^(localhost|.+\.localhost|127(\.\d+){3}|\[::1\])$/.test(host)
export const ON_SITE = import.meta.env.MODE === 'site' || (typeof location !== 'undefined' && isSite(location.hostname))
export const SOURCE_CODE = 'https://github.com/dagbokady/visualizer'
/** L'application vit sous « #/ ». En ligne, l'adresse nue ouvre la vitrine ; en local, elle ouvre l'application et « #accueil » la vitrine. */
export const showsLanding = (hash: string, onSite: boolean) => !hash.startsWith('#/') && (onSite || hash.length > 1)
