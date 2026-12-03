# Virtual 1210

Interaktiv Technics SL-1210MK2-vinylafspiller til web. **Én single = én plade.**

## Prøv udviklingsvisningen

[**Åbn Virtual 1210 – forsøgsvisning**](https://raw.githack.com/LeifStyleDK/virtual-1210/main/index.html)

Denne adresse bruger **raw.githack**, en uafhængig tredjeparts-HTML-proxy til offentlige GitHub-filer. Den er beregnet til udvikling og **er endnu ikke verificeret på en fysisk iPhone i Safari**. GitHub Pages er endnu ikke aktiveret.

## Status — 3. december 2026

- Hele V4-webprojektet er kopieret fra det oprindelige private repository: HTML, CSS, JS, alle billedaktiver og den **originale GLB-3D-model**.
- 3D-modellen er verificeret via Git-objektets SHA (`1facbac191c7fc0e844e79d7e8cc11a6c56e029b`) og GLB-formatkontrol.
- Der er installeret en automatisk browser-test under GitHub Actions, som afprøver mobilvisning, WebGL, Play/Pause, 33⅓ RPM og tonearmsbevægelse.
- En rigtig GitHub Pages-side kræver, at repository-ejeren **én gang** vælger `Settings → Pages → Build and deployment → Source = GitHub Actions`. Derefter kan workflowet `Deploy Virtual 1210 public preview` køres manuelt under `Actions`.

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
