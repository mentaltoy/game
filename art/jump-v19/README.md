# Salto V19

Il [salto](../../dist/assets/jump-v19.png) usa 20 figure intere su una scala fisica comune. La preparazione dura 0,11 secondi, il volo 0,62 e il ritorno a terra 0,14. L’ultima posa cambia se il personaggio si ferma o riparte di corsa.

## Tavole

La tavola principale [sheet.png](sheet.png) è stata realizzata con ImageGen a partire dalla [corsa V10](../../dist/assets/run-painted-v10.png) e dalla [camminata V4](../../dist/assets/walk-approved-v4.png) del progetto. Anche i raccordi [links.png](links.png) e [trans.png](trans.png) sono di ImageGen, con la prima tavola come riferimento. [Prompt e provenienza](paintings.json).

Con Node e pngjs disponibili, dalla radice eseguire `node art/jump-v19/pack.cjs`. Lo script conserva le figure intere e scarta il residuo quasi trasparente dello sfondo. Il [renderer](../../dist/jump-renderer-v19.js) calibra una sola volta la larghezza del profilo e i colori. A sinistra usa il tessuto della cintura V10 per coprire il dispositivo sul fianco opposto. Il riflesso usa lo stesso disegno del personaggio.

## Controlli

Il [test](../../tests/jump-renderer-v19.test.mjs) verifica le 20 pose, la scala, l’appoggio di spinta e il distacco nei due versi a 30, 60 e 120 Hz. Nel campione su fondo neutro a 60 Hz, con altezza di riferimento di 266 pixel, il profilo della testa misura 37–40 pixel di larghezza e la luminosità media nei primi dieci pixel della capigliatura è fra 68 e 70. Nelle due pose di corsa adiacenti al salto le misure sono 38 pixel e 70. Le luci gialle del dispositivo sono assenti nei campioni verso sinistra.

Il passaggio dal passo di corsa alla preparazione del salto dipende dal momento in cui si impartisce il comando. Le braccia si raccolgono rapidamente allo stacco e dopo il punto più alto. Il vincolo di appoggio riguarda un punto della suola, mentre tallone e punta ruotano nel disegno. La corsa riprende sull’altro piede.
