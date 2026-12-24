# island · Laboratorio 04 e sala radio

Le [istruzioni di disegno](paintings.json) documentano le quattro tavole realizzate con ImageGen a partire dall’interno, dalla galleria e dalle pose del salto di island. I PNG sono gli originali usati nel gioco.

- [Laboratorio di chimica](../../dist/assets/chemistry-v23.png) con vano tecnico a pavimento, strumenti da campo e banchi di lavoro.
- [Sala radio](../../dist/assets/radio-v23.png) con registratore a bobine, radar e una vista della stazione sull’altra sponda.
- [Foglie](../../dist/assets/plant-v23.png) in primo piano alle giunzioni con i dipinti precedenti.
- [Caduta](../../dist/assets/fall-v23.png) in otto pose intere. Il [renderer](../../dist/fall-renderer-v23.js) allinea la testa e riprende la correzione della cintura per il profilo sinistro.

## Movimento e verifica

Le [coordinate delle stanze](../../dist/wing-v23.js) conservano il punto di partenza e la scala originale. L’apertura va da −1123 a −969 sul piano del laboratorio. La galleria usa coordinate proprie e ora si estende fino a 3740. Le animazioni di ambiente si fermano se il dispositivo richiede movimento ridotto.

Il [controllo degli appoggi](../../dist/gap-v23.js) esamina il contatto al bordo e all’atterraggio. Con la rincorsa completa, vicino al varco la spinta orizzontale aumenta del 15%. Si può staccare circa mezzo corpo prima del bordo. Il salto in camminata resta più corto. Il personaggio precipita in 0,60 secondi. Il comando Ricomincia lo riporta 400 unità prima del bordo da cui è arrivato.

[Prova il salto](https://isola-prototipo.vercel.app/?start=lab) · [Video del percorso](https://isola-prototipo.vercel.app/island-v23.mp4) · [Test del varco](../../tests/gap-v23.test.mjs)
