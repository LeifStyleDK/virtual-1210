# Virtual 1210

Interaktiv Technics SL-1210MK2-vinylafspiller til web. **Én single = én plade.**

## Sådan aktiveres den rigtige webadresse

Hele afspilleren ligger nu klar til en statisk webhost. GitHub tillader ikke den tilknyttede app at **aktivere GitHub Pages**, så ejeren skal gøre dette én gang:

1. Åbn [Settings → Pages for Virtual 1210](https://github.com/LeifStyleDK/virtual-1210/settings/pages).
2. Under **Build and deployment**, vælg **Source: Deploy from a branch**.
3. Vælg **Branch: main** og **Folder: / (root)**, og tryk **Save**.

Når GitHub Pages selv har meldt udgivelsen klar, vil standardadressen normalt være `https://leifstyledk.github.io/virtual-1210/`. **Den er ikke verificeret som aktiv endnu.**

Alternativet [raw.githack](https://raw.githack.com/LeifStyleDK/virtual-1210/main/index.html) er ikke tilstrækkeligt pålideligt som testadresse: en ekstern automatiseret test blev mødt med HTTP 403 (Cloudflare-blokering), selv om afspilleren bestod lokal browser-test.

## Status — 3. december 2026

- Hele V4-webprojektet er kopieret fra det oprindelige private repository: HTML, CSS, JS, alle billedaktiver og den **originale GLB-3D-model**.
- 3D-modellen er verificeret via Git-objektets SHA (`1facbac191c7fc0e844e79d7e8cc11a6c56e029b`) og GLB-formatkontrol.
- Den automatiske lokale Chromium/WebGL-test **bestod den 3. december 2026**: mobilvisning, WebGL, Play/Pause, pladens rotation, tonearm og kameraskift.
- GitHub Pages-afspilning på HTTPS og fysisk Safari/iPhone er endnu ikke verificeret. Brug ovenstående aktivering fra branch.

## Funktioner

- Ortografisk 3D-visning direkte ovenfra af SL-1210MK2.
- Pladetallerken og label roterer synkront ved 33⅓ RPM under afspilning.
- Tonearm bevæger sig med nummerets afspilningstid.
- Stroboskopillusion, chrome-spindel og to uafhængige neonrefleksioner.
- Afspilning af egne lokale lydfiler uden upload til GitHub.
- 3D-inspektionskamera til udvikling. Ikke en del af standardvisningen.

## Model og rettigheder

3D-modellen er skabt af [Geug på Sketchfab](https://sketchfab.com/Geug):
[Technics SL-1210MK2](https://sketchfab.com/3d-models/technics-sl-1210mk2-41f8370f7899443488a9263de55601c0),
licenseret under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Til prototypen er originalmodellen konverteret til GLB, opdelt i animerbare dele og kombineret med nye plade-, lys- og stroboskoplag. Geug er ikke associeret med projektet.

Virtual 1210 er et uofficielt fan-/udviklingsprojekt og ikke tilknyttet Technics eller Panasonic.
