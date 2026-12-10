<div align="center">

<img src="public/icon/128.png" width="110" height="110" alt="Icône Veski" />

# Veski

Une extension Chrome qui lit YouTube sans pub dans son propre lecteur, et qui retire les pubs des lives Twitch.

[![Télécharger](https://img.shields.io/github/v/release/qyrn/veski?label=t%C3%A9l%C3%A9charger&color=ffb020&style=for-the-badge)](../../releases/latest)
[![Chrome sous Linux](https://img.shields.io/badge/Chrome-Linux-15171d?style=for-the-badge)](../../releases/latest)

<br />

<img src="docs/hero.png" width="600" alt="Le lecteur de Veski sur une page YouTube : Big Buck Bunny en pause, avec la barre de contrôles en bas et la progression en ambre" />

</div>

<br />

J'en avais marre des pubs YouTube depuis que j'ai plus Premium. Alors j'ai fait Veski : quand tu ouvres une vidéo, un lecteur à moi se pose par-dessus celui de YouTube et lit la vidéo depuis un petit serveur sur ta machine, du coup la pub passe jamais. Et comme Twitch s'y est mis aussi, Veski enlève les pubs des lives Twitch, directement dans le lecteur de Twitch.

## 🎬 Ce qu'il y a dedans

Ouvre une vidéo comme d'hab sur youtube.com. Veski récupère les flux avec [yt-dlp](https://github.com/yt-dlp/yt-dlp), choisit la meilleure qualité que ton navigateur décode sans saccade, 4K comprise, et lance la lecture. Pendant ce temps, le vrai lecteur de YouTube tourne juste en dessous, sans le son et dans la plus petite qualité, pub comprise. Comme rien n'est bloqué, YouTube a aucune raison de sortir son alerte anti-bloqueur.

Le reste de la page bouge pas : commentaires, recommandations, playlist. Un clic sur un horodatage dans les commentaires fait sauter la vidéo au bon moment, le bouton suivant passe à la vidéo d'après, et à la fin Veski enchaîne comme YouTube quand t'as la lecture auto ou une playlist.

Si t'as [SponsorBlock](https://github.com/ajayyy/SponsorBlock), il marche aussi sous Veski : les passages sponsorisés sont sautés avec tes réglages à toi, et leurs couleurs s'affichent sur la barre de progression. Seul le saut automatique passe, le bouton « Passer » de SponsorBlock reste caché avec le lecteur de YouTube.

Les raccourcis sont ceux du lecteur de YouTube, tous :

| Touche             | Ce que ça fait                                                  |
| ------------------ | --------------------------------------------------------------- |
| `k` ou `Espace`    | Lecture ou pause                                                |
| `Espace` maintenu  | Passe en 2x tant que t'appuies, pareil avec un clic maintenu    |
| `j` / `l`          | Reculer ou avancer de 10 secondes                               |
| `←` / `→`          | Reculer ou avancer de 5 secondes                                |
| `0` à `9`          | Sauter à 0 %, 10 %… 90 % de la vidéo, sans `Maj` même en AZERTY |
| `Début` / `Fin`    | Revenir au début ou aller à la fin                              |
| `,` / `.`          | Image précédente ou suivante, la vidéo se met en pause          |
| `<` / `>`          | Ralentir ou accélérer                                           |
| Molette            | Monter ou baisser le son, la souris sur le lecteur              |
| `Ctrl` + `←` / `→` | Chapitre précédent ou suivant                                   |
| `Maj+N` / `Maj+P`  | Vidéo suivante, ou précédente dans une playlist                 |
| `m`                | Couper ou remettre le son                                       |
| `↑` / `↓`          | Monter ou baisser le volume, quand le lecteur est sélectionné   |
| `c`                | Activer ou couper les sous-titres                               |
| `+` / `-`          | Grossir ou réduire les sous-titres                              |
| `o` / `w`          | Changer l'opacité du texte ou du fond des sous-titres           |
| `f` ou double-clic | Plein écran                                                     |
| `t`                | Mode cinéma de YouTube                                          |
| `/`                | Aller dans la barre de recherche                                |

Les touches multimédia du clavier marchent aussi : lecture, pause, suivante et précédente.

## 📺 Ton historique continue de marcher

Comme le lecteur de YouTube tourne en silence sous Veski et suit ta position (pause, saut, vitesse), YouTube voit que tu regardes. Les vidéos arrivent dans ton historique, la barre rouge « déjà vu » s'affiche sur les miniatures, et Veski retient aussi où t'en es dans chaque vidéo : si tu recharges la page ou que tu reviens dessus plus tard, elle reprend pile là où tu l'avais laissée.

## ⚡ Ça démarre tout de suite

YouTube impose quelques secondes d'attente avant de laisser lire une vidéo qu'on vient de demander. Du coup Veski s'en occupe avant ton clic : les miniatures qui restent un peu à l'écran se préparent en fond, celle que tu survoles passe devant, et sur une page de vidéo, la suivante est déjà prête. Quand tu cliques sur une vidéo préparée, elle démarre en à peu près une seconde. Sinon, Veski la lance d'abord sur un autre flux de YouTube, lisible tout de suite, et elle démarre en trois secondes environ, puis il passe sur le flux habituel dès qu'il est dispo. Dans tous les cas, le lecteur de YouTube s'affiche jamais.

## ⚙️ Qualité, vitesse et sous-titres

La roue crantée ouvre les réglages, comme sur YouTube. Dans Qualité, chaque définition affiche aussi son codec (AV1, VP9 ou H.264), et tu peux en changer en pleine lecture sans que la vidéo reparte du début. Ton choix est gardé pour les vidéos suivantes, et si elle existe pas, Veski prend la plus proche en dessous. Auto reprend la meilleure.

<div align="center">
<img src="docs/quality.png" width="600" alt="Le menu Qualité ouvert, de 2160p60 à 144p, chacune avec son codec AV1, et Auto coché en bas" />
</div>

En survolant la barre de progression, t'as l'image du moment, et les chapitres sont découpés comme sur YouTube, avec leur titre au-dessus.

<div align="center">
<img src="docs/preview.png" width="600" alt="La barre de progression découpée en chapitres, avec au survol l'aperçu de l'image, le chapitre Tuples et le temps 1:21:18" />
</div>

Pour les sous-titres, t'as les vrais sous-titres de la vidéo, ceux générés automatiquement dans sa langue d'origine, et une traduction automatique en français quand y'en a pas déjà. Veski retient ta langue, donc la prochaine vidéo qui l'a s'ouvre direct avec.

> [!TIP]
> Le volume, la qualité et la langue des sous-titres sont gardés d'une vidéo à l'autre, pas besoin de les remettre à chaque fois.

## 🔴 Les lives

Sur un live, Veski lit le flux en direct de YouTube, et la qualité s'adapte toute seule à ta connexion. La barre de progression laisse sa place à un petit badge « En direct ».

## 🎮 Les lives Twitch

Sur Twitch, Veski touche pas au lecteur : tu gardes celui de Twitch, avec le chat, 7TV, le retour au direct et tout le reste. Twitch colle ses pubs directement dans le flux du live, du coup quand une pub arrive, Veski donne au lecteur la même qualité prise comme le ferait un lecteur intégré sur un autre site, qui reçoit pas la pub. Si aucune version propre existe, il coupe la pub, et au pire l'image se fige le temps qu'elle se termine.

> [!NOTE]
> Les versions sans pub s'arrêtent à 1080p en H.264. Pour que chaque qualité ait la sienne, Veski cache celles au-dessus, souvent le 1440p des gros streamers, et Twitch passe en 1080p60. Veski s'occupe seulement des lives, pas des rediffusions.

## 📥 Installation

Il te faut Linux avec systemd, Chrome, Node 23.6 ou plus récent, et yt-dlp avec deno (yt-dlp en a besoin pour les défis de YouTube). Sur Arch ou CachyOS : `sudo pacman -S nodejs yt-dlp deno`.

1. Télécharge `veski-x.x.x-linux.tar.gz` sur la [page des versions](../../releases/latest) et décompresse-le là où tu veux le garder, genre dans `~/Applications`.
2. Dans le dossier décompressé, lance `scripts/install-service.sh` : le serveur démarre tout de suite et se relancera tout seul à chaque ouverture de session.
3. Ouvre `chrome://extensions`, active le mode développeur, clique sur « Charger l'extension non empaquetée » et choisis le dossier `extension`. Ouvre une vidéo YouTube ou un live Twitch, c'est prêt !

> [!NOTE]
> Chrome accepte pas d'extension hors Chrome Web Store depuis un fichier, d'où le passage par le mode développeur. Et le serveur écoute seulement sur ta machine (`127.0.0.1:47811`) : s'il est éteint, Veski s'efface et YouTube reprend la main, avec ses pubs. Twitch, lui, marche sans le serveur.

## 🔄 Les mises à jour

Pas de mise à jour automatique. Quand une nouvelle version sort, décompresse la nouvelle archive par-dessus l'ancienne, relance `scripts/install-service.sh`, puis clique sur la flèche de rechargement de Veski dans `chrome://extensions`. Le numéro de version change, comme ça tu sais que c'est pris.

Le plus important, c'est yt-dlp : YouTube change souvent ses protections, et un yt-dlp pas à jour est la première cause de panne. Garde-le à jour avec le reste de ton système.

## 🔒 Et tes données ?

Rien ne passe par un serveur à moi. yt-dlp contacte YouTube depuis ta machine, exactement comme le site le ferait, et les vidéos passent par le serveur local avant d'arriver dans le lecteur. Avec le préchargement, YouTube voit aussi passer les vidéos affichées ou survolées, pas seulement celles que tu ouvres (30 par minute au plus). Et comme son lecteur tourne en silence sous Veski, il enregistre ce que tu regardes comme d'habitude.

Avec SponsorBlock, Veski demande les passages à son API comme SponsorBlock le fait lui-même : il envoie seulement les 4 premiers caractères d'une empreinte de l'identifiant de la vidéo, du coup l'API sait pas laquelle tu regardes.

Quand YouTube demande de prouver qu'on n'est pas un robot, yt-dlp réessaie avec ta session YouTube de Chrome. Les cookies sont lus en local via KWallet et partent seulement vers YouTube, comme quand ton navigateur charge la page. Une copie reste 30 minutes dans `/run/user/<ton uid>/veski/`, un dossier en mémoire qui n'est lisible que par toi et qui se vide quand tu te déconnectes. Le reste ne touche pas ton disque : les infos des vidéos restent en mémoire et partent quand le serveur s'arrête.

Sur Twitch, rien ne passe par le serveur local. Quand une pub arrive, Veski demande à Twitch une autre version du live sans ta session, comme un visiteur pas connecté, et rien n'est gardé.

L'extension garde juste ton volume, ta langue de sous-titres et où t'en es dans tes 200 dernières vidéos, dans le stockage local de Chrome.

## 🤔 Si ça coince

<details>
<summary><b>Le lecteur normal de YouTube revient, avec les pubs</b></summary>
<br />
Veski a pas réussi à lire la vidéo et a rendu la main à YouTube. Un petit message en bas à gauche te dit pourquoi : vidéo privée ou réservée aux adultes, YouTube qui bloque, yt-dlp à mettre à jour ou serveur arrêté (<code>systemctl --user status veski</code>), avec quoi faire à chaque fois.
</details>

<details>
<summary><b>Une pub Twitch passe quand même</b></summary>
<br />
Ouvre la console sur l'onglet Twitch (<code>F12</code>, onglet Console) et filtre sur <code>veski</code>. Chaque qualité dit d'où elle vient : <code>twitch</code> quand y'a pas de pub, <code>embed</code>, <code>popout</code> ou <code>frontpage</code> quand Veski a pris une version sans pub, <code>ad-cut</code> quand il coupe la pub, <code>frozen</code> quand l'image attend qu'elle se termine. Si tu vois <code>ad-shown</code>, aucune version propre était dispo, c'est souvent que Twitch a changé un truc et que Veski a besoin d'une mise à jour.
</details>

<details>
<summary><b>Le 1440p a disparu sur certaines chaînes Twitch</b></summary>
<br />
C'est voulu : les versions sans pub existent seulement jusqu'à 1080p en H.264, alors Veski cache les qualités qu'il pourrait pas remplacer pendant une pub. Si tu veux le 1440p quand même, désactive Veski dans <code>chrome://extensions</code> le temps du live, avec les pubs qui vont avec.
</details>

<details>
<summary><b>« Sign in to confirm you’re not a bot » dans les logs du serveur</b></summary>
<br />
YouTube a repéré trop de requêtes depuis ton adresse. Veski réessaie tout seul avec ta session Chrome (la ligne « retrying with the Chrome session » le confirme). Si ça échoue quand même, vérifie que t'es bien connecté à YouTube dans Chrome et que KWallet est ouvert. Les logs : <code>journalctl --user -u veski -f</code>.
</details>

<details>
<summary><b>Pas de bouton sous-titres</b></summary>
<br />
La vidéo a aucun sous-titre, même automatique. Le bouton apparaît seulement quand y'a au moins une piste.
</details>

---

<details>
<summary>🛠️ <b>Pour bidouiller le code</b></summary>

<br />

Extension MV3 avec WXT 0.21 et TypeScript 7, serveur en Node sans dépendance. Pour Twitch, pas de serveur : un script se glisse dans le worker du lecteur de Twitch et remplace son `fetch`. Node 26+ et pnpm 12+.

### Prérequis

- yt-dlp, et deno pour qu'il résolve les signatures de YouTube
- Chromium pour Playwright, si tu veux lancer les tests de bout en bout : `pnpm exec playwright install chromium`

### Commandes

```bash
pnpm install
pnpm server           # lance le serveur à la main, sans systemd
pnpm build            # construit l'extension dans dist/chrome-mv3
pnpm test             # tests unitaires (Vitest)
pnpm typecheck
pnpm lint
pnpm check:youtube    # build puis vrai test sur youtube.com dans Chromium, serveur lancé requis
pnpm check:twitch     # build puis vrai test sur un live Twitch, avec une fausse pub injectée
pnpm service:install  # installe le serveur en service systemd depuis les sources
pnpm release:pack     # construit l'archive de release dans dist/release
```

Pour publier une version : monte le numéro dans `package.json`, lance `pnpm release:pack`, puis `gh release create vX.Y.Z dist/release/veski-X.Y.Z-linux.tar.gz`.

L'icône vient de `assets/icon.svg`. Pour la régénérer : `rsvg-convert -w 128 -h 128 assets/icon.svg -o public/icon/128.png`, pareil pour 16, 32, 48 et 96.

| Dossier              | Rôle                                                                              |
| -------------------- | --------------------------------------------------------------------------------- |
| `server/`            | Le serveur local : appelle yt-dlp, sert les flux et les sous-titres               |
| `entrypoints/`       | Les scripts posés sur YouTube et Twitch, et la page du lecteur                    |
| `entrypoints/player` | Le lecteur : contrôles, réglages, sous-titres                                     |
| `lib/`               | Le code partagé : messages, choix du flux, synchro image et son, playlists Twitch |
| `e2e/`               | Les tests de bout en bout avec Playwright                                         |
| `scripts/`           | L'installation du service systemd                                                 |

</details>

## 📄 Licence

[MIT](LICENSE)
