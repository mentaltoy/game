# island · Profondità della foresta

[Gioca dalla galleria](https://isola-prototipo.vercel.app/?start=tunnel) · [Filmato del gioco](../../dist/island-v20.mp4)

I tre dipinti del tunnel sono stati creati con ImageGen integrato usando come riferimento il [fondale V19](../../dist/assets/tunnel-v19.png). [Prompt e sorgenti](paintings.json). Le cornici, il pavimento, la porta e l’illuminazione sono tratti dall’originale. I tre strati indipendenti sono visibili attraverso sei aperture delimitate sui vetri.

| Dipinto | Movimento ogni 100 pixel percorsi dai montanti |
| --- | ---: |
| [Valle e foresta lontana](valley.png) | 22 px |
| [Chiome intermedie](canopy.png) | 54 px |
| [Fronde vicine](fronds.png) | 87 px |

La cascata si muove con la valle, mentre i riflessi sul vetro e le gocce seguono le finestre. Il modulo [parallax-v20.js](../../dist/parallax-v20.js) calcola ogni posizione a partire dalla camera. Le velocità relative sono state misurate durante il gioco su WebKit e Chrome. Con movimento ridotto si usa la tavola statica V19.

Per riesportare i dipinti usare Node con sharp disponibile ed eseguire `node art/parallax-v20/export.cjs` dalla radice. I tre WebP richiedono complessivamente circa 1 MB.

L’[icona](../icon-v20/island.png) riprende la torre sulla rupe. [Prompt e formati](../icon-v20/paintings.json). L’avvio dalla schermata Home è stato provato in emulazione. Restano da verificare su iPhone fisico l’installazione, le aree riservate agli indicatori di sistema e l’orientamento.
