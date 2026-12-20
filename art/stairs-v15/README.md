# Discesa V15

[Prova dalla sommità della scala](https://isola-prototipo.vercel.app/?v=15&start=scala) · [Discesa continua nella stanza](discesa-v15.mp4)

Il filmato mostra il rendering del gioco con una camera fissa sulla scala. Dura 4,4 secondi, a velocità normale, con 60 fotogrammi video al secondo. Le pose dipinte cambiano a intervalli discreti.

## Disegni e appoggi

Le due tavole originali di ImageGen sono anche i file caricati dal gioco. Ogni tavola ha 16 celle di 256 × 384 pixel. Il renderer sceglie 25 disegni interi. Lo stesso neutro b0 serve per entrambe le partenze. La correzione di colore si applica al caricamento. L'originale e l'alpha rimangono intatti.

| Tavola | Guida | Istruzioni | Riferimento |
| --- | --- | --- | --- |
| [Ciclo](../../dist/assets/stair-down-v15.png) | [Pose](cycle-guide.png) | [Prompt](cycle-prompt.txt) | [Figura dipinta V9](../stairs-v9/down-identity.png) |
| [Raccordi](../../dist/assets/stair-links-v15.png) | [Pose](links-guide.png) | [Prompt](links-prompt.txt) | Tavola del ciclo |

Nelle guide, l'arancione indica il lato sinistro vicino alla camera. Il blu indica il lato destro in parte nascosto. Il personaggio guarda a sinistra e il dispositivo rimane sul fianco lontano. Il [riferimento di movimento Flashback](https://www.youtube.com/watch?v=wNTnRM77XuE) orienta il ritmo e l'opposizione di braccia e gambe. Il tratto studiato mostra la corsa. La discesa è originale.

[Misure e tempi delle pose](../../dist/assets/stair-down-v15.json) · [Posizionamento nella stanza](../../dist/descent-renderer-v15.js)

Le sequenze sono ordinate per frazione del passo. Le coordinate delle suole e della sommità del capo sono locali alla cella. Ogni tavola mantiene un'unica scala, con altezze di riferimento di 361 e 357 pixel. L'appoggio alterna destra e sinistra ogni 0,41 secondi sui gradini da 30 × 21 a H266. L'ultimo dislivello verso il pavimento ha una posa in più, a15, prima del contatto. La raccolta dura 0,28 secondi.

L'ancora è un punto dell'avampiede. Nelle pose con la punta coperta il campo `estimated` segnala il lato stimato. Nei cambi di carico la sagoma del tallone può spostarsi ancora di qualche pixel. Il rientro nella salita V14 dopo un'inversione resta più brusco della discesa continua.

## Riscontri

Nella simulazione della stanza a H266 la testa avanza senza arretramenti durante i passi consecutivi. Nei cambi di disegno misurati sul rendering, gli spostamenti massimi tra due pose del ciclo sono 7,5 pixel in orizzontale e 7 in verticale. La sosta mantiene la stessa immagine. L'ingresso dal piano, la raccolta e il cambio di direzione hanno raccordi separati. [Esito delle verifiche](../../releases/descent-v15.json).
