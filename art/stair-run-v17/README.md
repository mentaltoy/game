# Corsa in salita e cambio di direzione V17

[Gioca](https://isola-prototipo.vercel.app/?v=17) · [Filmato a 60 fps](corsa-scale-v17.mp4) · [Registro del rilascio](../../releases/stair-run-v17.json)

## Salita

La [tavola di salita](../../dist/assets/stair-run-up-v17.png) contiene otto pose per ciascun piede portante. In ogni mezzo ciclo il ginocchio libero si alza e poi la gamba si distende prima del contatto. A un’altezza di riferimento di 266 px, il bordo anteriore del ginocchio al culmine della flessione è circa 9–11 px più vicino alla sommità della testa rispetto alla V16. È una stima sulla sagoma delle due gambe.

Le [misure](../../dist/assets/stair-run-v17.json) mantengono lo standard di 30 × 21 e la cadenza di 0,28 s a gradino. La corsa in discesa conserva gli appoggi, le pose e la cadenza di 0,24 s della V16. La camminata usa ancora le tavole V14 e V15.

## Inversione durante la salita

Al rilascio il personaggio finisce il passo e conserva la posa d’appoggio. Se si cambia direzione, riparte da quella posa e raccoglie la gamba posteriore mentre raddrizza il busto. La [tavola della raccolta](../../dist/assets/stair-run-stop-v17.png) fornisce sette disegni per lato, dopo le due pose iniziali di contatto. Un’unica scala per tavola mantiene le proporzioni lungo la sequenza. Il [renderer](../../dist/stair-run-renderer-v16.js) registra le figure intere intorno al punto d’appoggio e applica il colore una volta al caricamento. Il giro usa la tavola V4. Dopo la rotazione il numero di pose di slancio dipende dall’appoggio per rispettare la direzione del braccio vicino alla camera.

## Disegni e verifica

Le [istruzioni di disegno](paintings.json) documentano i riferimenti e le tavole intermedie. Con `pngjs` disponibile, `node art/stair-run-v17/pack.cjs` ricompone l’atlante della corsa in salita copiando le celle intere. La tavola di raccolta si usa direttamente.

Il filmato mostra il giro sul terzo gradino, una salita completa e il rientro. Il confronto fra immagini a 60 fps copre i quattro gradini interni, con e senza sosta. Durante la raccolta fino all’inizio della rotazione, il massimo spostamento verticale della testa fra due disegni scende da 21 a 11 px, quello orizzontale da 18 a 3,5 px. Il punto di appoggio della corsa resta fisso a 30, 60 e 120 Hz. Il profilo della suola varia leggermente con il peso.

A forte ingrandimento resta una differenza di tratto nei capelli fra raccolta e giro. Rilasciando proprio all’arrivo sul pianerottolo si usa il raccordo V14, con uno spostamento verticale della testa fino a 17 px. Il test touch e le dimensioni iPhone sono simulati.
