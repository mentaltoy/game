# Interno 01 — salita a due gradini e arresto V18

[Prova a due gradini](https://isola-prototipo.vercel.app/?v=18&passo=2) · [Salita singola](https://isola-prototipo.vercel.app/?v=18) · [Video affiancato](confronto-scale-v18.mp4) · [Salita, arresto e discesa](corsa-scale-v18.mp4)

A sinistra nel confronto la salita singola dura 1,4 s. A destra il primo gradino, più alto, occupa 0,28 s. Le due falcate successive richiedono 0,36 s ciascuna. Gli appoggi sono sul primo, sul terzo e sul quinto gradino. Negli ultimi 97 ms di ogni falcata lunga entrambi i piedi sono staccati e l’ombra di contatto sparisce. Al rilascio o al cambio di direzione il personaggio atterra prima di fermarsi o girarsi.

Il piede portante resta ancorato durante la raccolta in cima. I sette disegni di raccolta per lato della V17 raccordano la corsa alla posa eretta. La correzione di luce interessa la zona dei capelli nelle pose di corsa in salita, stacco e raccolta.

## Disegni

La [tavola di estensione](extension.png) è una variazione della [salita V17](../../dist/assets/stair-run-up-v17.png) realizzata con ImageGen. [Istruzioni e sorgente](paintings.json). Con Node e pngjs disponibili, eseguire `node art/stair-run-v18/pack.cjs` dalla radice per copiare le celle intere 6, 7, 14 e 15 nella [striscia usata dal gioco](../../dist/assets/stair-flight-v18.png). Solo la variante doppia richiede la striscia aggiuntiva.

## Verifiche e limiti

- 110 test superati in locale e su Vercel. Verificate 810 sequenze di comandi a 30, 60 e 120 Hz, compresi rilascio e inversione. Nel confronto con la V17 coincidono i campioni della camminata, del piano e della discesa continua.
- A 60 Hz, con personaggio alto 266 pixel, lo scarto massimo di luminosità campionato sui capelli all’arresto è passato da 24,6 a 1,8. Nel cambio di posa in cima lo spostamento massimo della testa tra fotogrammi è sceso da 14 a 3,5 pixel in orizzontale e da 17 a 10 in verticale.
- Nell’ultima posa in aria la scarpa anteriore è ancora circa 9 pixel sopra il terzo gradino e 4 sopra il quinto. Il richiamo dello scarpone posteriore resta rapido. Ingrandendo il giro si vede ancora una lieve differenza di pennellata sulla nuca.
- Demo pubblica provata su WebKit e Chrome con touch simulato a 852 × 393, densità 3×. Sedici passaggi completati per browser e per variante. Chrome ha segnalato una richiesta 404 per l’icona del sito. Nessun errore di caricamento degli asset di gioco. La verifica in Safari su un iPhone fisico resta aperta.

[Registro V18](../../releases/stair-run-v18.json)
