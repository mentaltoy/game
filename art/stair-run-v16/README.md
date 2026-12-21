# Corsa sulle scale V16

[Video della prova](corsa-scale-v16.mp4) · [Gioco](https://isola-prototipo.vercel.app/?v=16) · [Partenza dall’alto](https://isola-prototipo.vercel.app/?v=16&start=scala)

## Movimento

Nel percorso continuo il personaggio arriva sul piede lontano, sale un gradino ogni 0,28 s o scende ogni 0,24 s e riparte sul piede vicino. La pedata standard è 30 e l’alzata è 21 a un’altezza di riferimento di 266. Il dislivello più ampio alla base della scala appartiene al fondale. Il distacco in uscita dura 36 ms.

Rilasciando il comando si termina il passo. Sui gradini interni la figura conserva l’appoggio appena raggiunto fino alla ripartenza. L’inversione raccoglie i piedi e usa il giro già approvato. Le due pose di accelerazione precedono il primo passo dopo il giro. Il passaggio tra corsa e camminata avviene al cambio di piede.

## Disegni

Le [misure](../../dist/assets/stair-run-v16.json) associano il tempo di ogni disegno alla posizione della suola e della testa. I due atlanti originali da 1024 × 1536 contengono celle da 256 × 384. Il gioco usa 14 pose per [salire](../../dist/assets/stair-run-up-v16.png) e 15 per [scendere](../../dist/assets/stair-run-down-v16.png). Ogni tavola ha una scala unica. Il [renderer](../../dist/stair-run-renderer-v16.js) registra le figure complete e applica il trattamento cromatico una volta al caricamento.

Le [istruzioni di disegno](paintings.json) documentano le versioni intermedie. La salita parte da una guida di posa e dal personaggio originale. Per la discesa la guida deriva dalla tavola V15 ridotta a 720 × 1080. Il modello per il ritmo delle braccia e il recupero del tallone è la corsa sul piano nel [filmato di Flashback](https://www.youtube.com/watch?v=wNTnRM77XuE&t=330s). Le tavole sono originali e non includono immagini del filmato.

## Verifiche e limiti

Il video mostra l’andata e il ritorno registrati in Canvas a 60 fotogrammi al secondo, con inquadratura fissa ritagliata dalla stanza. Nelle simulazioni a 30, 60 e 120 Hz il punto registrato sotto la suola rimane fermo durante l’appoggio. La posa in volo è visibile rispettivamente per 1, 2 e 4 fotogrammi. La sagoma della scarpa e il tallone cambiano fra i disegni. Nelle pose con la punta coperta si stima la posizione orizzontale dal profilo della scarpa.

Nel video a 60 Hz la testa si sposta in verticale fino a 11 unità fra due disegni della corsa continua sulla scala. Nella raccolta prima di girarsi lo spostamento raggiunge 17 unità. Restano piccole differenze di contrasto tra i disegni sul piano e quelli in salita. La simulazione touch non misura le prestazioni di un iPhone fisico.
