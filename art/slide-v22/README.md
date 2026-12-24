# Scivolata · V22

Le quattro tavole originali sono state realizzate con ImageGen a partire dal personaggio dipinto per [il salto](../jump-v19/sheet.png). [paintings.json](paintings.json) conserva i riferimenti e le istruzioni per ciascuna tavola.

- [sheet.png](sheet.png) contiene l’ingresso dalla corsa e la scivolata con il tallone avanti.
- [links.png](links.png) aggiunge i passaggi tra le pose più distanti.
- [recovery.png](recovery.png) raccoglie la gamba mentre la mano sostiene il peso.
- [rise.png](rise.png) accompagna la spinta fino al primo passo di corsa.

Con Node e `pngjs` disponibile, esegui `node art/slide-v22/pack.cjs` dalla radice del progetto. Il programma seleziona 24 figure intere e le dispone nell’[immagine di gioco](../../dist/assets/slide-v22.png) in quattro colonne e sei righe. Ogni cella misura 424 × 432 pixel. Il gioco carica soltanto questa tavola per la nuova azione.

## Appoggio e ripartenza

Il [movimento](../../dist/slide-motion-v22.js) dura 1,055 secondi. Dopo 0,225 secondi il corpo è basso, dopo 0,565 inizia a raccogliersi e a 0,765 decide se ripartire in base alla direzione tenuta. La distanza dipende dalla velocità e dallo spazio libero in piano. La gamba tesa deve restare fuori dalla scala.

Il [disegno](../../dist/slide-renderer-v22.js) registra le figure rispetto al pavimento. Nelle celle 13–21 lo scarpone che sostiene la spinta mantiene la stessa coordinata nel mondo. Per fermarsi o tornare al passo si usano le pose finali di atterraggio già dipinte per il salto. La cintura riprende la correzione della corsa quando lo scienziato guarda a sinistra.

[Video della sequenza](https://isola-prototipo.vercel.app/island-v22.mp4) · [Test del movimento](../../tests/slide-v22.test.mjs)
