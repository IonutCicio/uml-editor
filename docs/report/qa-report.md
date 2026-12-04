# QA report — UML editor (branch `complete-todo`)

- **Data:** 2026-12-04
- **Build testata:** `b6e2c10`, servita con `vite dev`
- **Ambiente:** Chromium headless 1400×900 guidato da Playwright. Claude in Chrome non era disponibile in questa sessione.
- **Metodo:** ho usato l'app come un utente (mouse e tastiera). Lo stato interno (`graph`, `paper`, `pauseGraphToJSON`, `localStorage`) l'ho letto importando i moduli del dev server, per capire le cause. Gli screenshot sono in [`img/`](img/).

Gravità:
- 🔴 **bloccante**: perdita di dati o feature che non funziona;
- 🟠 **alta**: comportamento sbagliato o fuorviante;
- 🟡 **media**: usabilità o consistenza;
- ⚪ **bassa**: dettaglio estetico.

---

## Riepilogo

| # | Gravità | Area | Problema |
|---|---|---|---|
| 1 | 🔴 | Persistenza / History | Le modifiche fatte negli inspector (tasto destro) non vengono salvate e si perdono al reload |
| 2 | 🔴 | Associazioni | Le modalità **AsCl**, **Aggr** e **Comp** non fanno nulla: le loro registrazioni sono finite dentro un commento |
| 3 | 🔴 | History | Undo/redo rigenera gli ID di tutte le celle: la selezione resta "orfana", e stile e Delete non hanno effetto |
| 4 | 🔴 | Stile | "Text color" colora anche il rettangolo del nome: il nome della classe sparisce |
| 5 | 🟠 | History | Granularità sbagliata: undo "a vuoto", step duplicati, modifiche saltate |
| 6 | 🟠 | Layout | Il pannello Style copre la parte sinistra del canvas, anche nelle modalità di linking |
| 7 | 🟠 | Settings | Dialog tagliato a sinistra; le modifiche richiedono Apply ed Esc le scarta in silenzio |
| 8 | 🟠 | Export | SVG e PNG esportati perdono il font (escono in serif) |
| 9 | 🟠 | Etichette link | Nome dell'associazione, «instanceOf» e molteplicità si sovrappongono a linee e bordi |
| 10 | 🟠 | Validazione | Molteplicità invalide nei ruoli (`1..x`) accettate senza segnalazione |
| 11 | 🟡 | Linking | In modalità di linking il click seleziona l'elemento e mostra gli strumenti, tra cui la X di eliminazione |
| 12 | 🟡 | Creazione | Una classe nuova è vuota: subito un errore e un falso "Low contrast" |
| 13 | 🟡 | Toolbar | Undo/Redo disabilitati diventano invisibili: le icone "saltano" |
| 14 | 🟡 | Hint | 9 modalità su 15 mostrano un hint segnaposto ("Aggregation (7) (7) mode.") |
| 15 | 🟡 | Warnings | Lista poco leggibile: messaggi identici, nessun nome di elemento, layout centrato |
| 16 | 🟡 | Stile | Selezione mista: lo stile del tratto mostra "Solid" anche se è misto; avviso di contrasto spurio |
| 17 | 🟡 | Use case | I link si agganciano al bounding box dell'ellisse, non al contorno |
| 18 | 🟡 | Package | I package non partecipano alla risoluzione delle sovrapposizioni e non si allargano |
| 19 | 🟡 | Inspector | Il doppio click su un elemento non fa nulla; Esc salva (non c'è "Annulla"); niente anteprima live |
| 20 | 🟡 | Toolbar | Etichette criptiche: `AsCl`, `Gener`, `Aggr`, `InstOf` |
| 21 | ⚪ | Zoom | La rotella zooma senza Ctrl (l'Help dice Ctrl + wheel); non c'è pan con la rotella |
| 22 | ⚪ | Console | Warning JointJS "node is not part of the render tree" a ogni associazione creata |
| 23 | ⚪ | Help / Focus | "Export PNG" compare due volte nell'Help; il focus ring resta sui bottoni della toolbar |

Cosa **funziona bene**:
- selezione rettangolare in tutte le direzioni e Shift additivo;
- spostamento multiplo;
- guide di allineamento;
- risoluzione delle sovrapposizioni tra classi;
- generalizzazioni con punta condivisa;
- annidamento dei package;
- eliminare un'associazione rimuove anche la linea dell'association class, e l'undo la ripristina;
- titolo del diagramma, usato nei nomi dei file;
- export SVG, PNG e JSON, anche della sola selezione;
- copia/incolla tramite la clipboard di sistema;
- import di JSON legacy con migrazione dei ruoli;
- Help al primo avvio;
- Esc che chiude il menu;
- toggle degli hint.

Nessun `pageerror` (eccezione JS) in tutta la sessione.

---

## 1. 🔴 Le modifiche dagli inspector non vengono salvate

**Riproduzione:**
1. Doppio click sul paper per creare una classe.
2. Click destro sulla classe e scrivi una definizione.
3. Premi Esc, poi ricarica la pagina.

| Prima del reload | Dopo il reload |
|---|---|
| ![](img/05-edit-before-reload.png) | ![](img/06-edit-lost-after-reload.png) |

**Effetti:**
- La definizione non arriva in `localStorage` e non entra nella history: l'undo salta direttamente allo stato precedente (vedi §5).
- Vale per **tutti** gli inspector (classe, associazione, nota, ecc.) e per **ogni** modifica successiva, finché l'utente non fa un click sinistro su una cella.

**Causa (verificata):**
- Il click destro emette `cell:pointerdown` e `Selection.svelte:198` mette `pauseGraphToJSON = true`.
- JointJS non emette `cell:pointerup` per il tasto destro (il click viene trasformato in `cell:contextmenu`), quindi la pausa non viene mai tolta.

Letture di `pauseGraphToJSON`:

```
after create        paused: false
after left click    paused: false
after right click   paused: true   ← resta true
after esc           paused: true
```

**Proposta:**
- Togliere la pausa su `cell:contextmenu`, oppure mettere la pausa solo per `event.button === 0`.
- In prospettiva: eliminare il flag globale `pauseGraphToJSON` e usare `graph.startBatch` / `stopBatch` (o un `{ silent / history: false }` nelle opzioni di `set`). Un flag condiviso da cinque componenti si incastra facilmente.

## 2. 🔴 AsCl / Aggr / Comp non fanno nulla

**Riproduzione:**
1. Crea un'associazione.
2. Premi `6` (AsCl) e clicca sull'associazione.

L'associazione viene **selezionata** (compaiono le frecce e la X) e non parte nessun link. Lo stesso vale per `7` e `8`: nessun link viene creato.

![](img/21-asscl-preview.png)

**Causa:**
- In `src/lib/registry.ts` il blocco `// --- Feature B: associations ---` è stato inserito **dentro** il commento JSDoc d'intestazione (righe 9–25). Il codice è quindi commentato e `linkFactories[Aggregation | Composition | AssociationClass]` non esistono.
- L'errore era già nel commit dell'agente B (`f9400d7`), non nel merge.
- Né `svelte-check` né il build lo segnalano, perché è testo dentro un commento.

**Verifica:** registrando al volo le tre factory dal browser, il resto della catena funziona: association class tratteggiata, diamante, rimozione a cascata.

| Association class (con la patch) | Aggregazione (con la patch) |
|---|---|
| ![](img/24-asscl-patched-result.png) | ![](img/25-aggregation.png) |

L'aggregazione mostra però problemi di resa (vedi §9): il diamante bianco è quasi invisibile ("Y") e le etichette si sovrappongono al bordo della classe.

**Proposta:** spostare il blocco fuori dal commento e aggiungere un controllo all'avvio, per esempio un `console.assert` che ogni `toolGroups[*].mode` abbia una factory, così un caso simile non passa più inosservato.

## 3. 🔴 Undo/redo rigenera gli ID: selezione orfana

**Riproduzione:**
1. Seleziona una classe e cambia il fill.
2. Premi Ctrl+Z.
3. Con il pannello Style ancora aperto, cambia colore oppure premi Delete.

Risultato:

```
after red:   [["A", "#DC2626"]]
after undo:  [["b8bb923c-…", "hsl(0, 0%, 100%)"]]   ← l'id "A" non esiste più
after green w/ stale selection:  invariato
after Delete w/ stale selection: invariato
```

![](img/79-after-undo-selection-stale.png)

Il pannello mostra ancora la selezione, ma ogni azione agisce su view rimosse e non ha effetto, senza alcun feedback.

**Causa:** `History.svelte` salva gli snapshot con `graph.cloneCells(...)`, che **assegna ID nuovi**, e ripristina con `resetCells`. Ogni undo/redo sostituisce quindi tutte le celle con copie dagli ID diversi. Questo rompe anche:
- i riferimenti esterni (selezione, inspector aperto, highlight dei warning);
- il diff dei JSON salvati.

**Proposta:**
- Salvare snapshot `graph.toJSON()` (o le singole celle con `toJSON()`) e ripristinarle con `graph.fromJSON` / `resetCells` **mantenendo gli ID**.
- Dopo undo/redo, svuotare o rimappare `selectedCellViews` sugli ID.

Meglio ancora: una history a comandi (diff per cella) agganciata a `startBatch` / `stopBatch`. Vedi §5.

## 4. 🔴 "Text color" nasconde il nome della classe

**Riproduzione:** seleziona una classe, scegli un Text color e poi modifica la definizione (o anche solo ridisegna la classe).

| Picker | Dopo il ridisegno: nome sparito |
|---|---|
| ![](img/50-textcolor-picker.png) | ![](img/52-textcolor-after-edit.png) |

**Causa:**
- `PropertyInspector.svelte` applica il colore a ogni selettore che corrisponde a `/^(name|label|text|attribute-|operation-)/`.
- `nameRect` inizia con `name`, quindi anche lo sfondo del nome prende il colore del testo: testo marrone su sfondo marrone.
- Il controllo di contrasto lo segnala ("1.0:1"), ma la causa è questo bug.

![](img/53-dark-fill-contrast.png)

**Proposta:** escludere `nameRect` (con un match esatto `^name$`), oppure affidarsi solo a `model.set('textColor')`, che ora `JointJSClass.update()` legge già.

## 5. 🟠 History: granularità sbagliata

Sequenza: crea classe → modifica definizione → sposta → cambia fill. Poi premo Ctrl+Z ripetutamente e registro lo stato dopo ogni pressione:

```
undo 1..4 → stato invariato (posizione 496,304, definizione completa)
undo 5    → classe vuota in 304,192   ← la "modifica definizione" non è mai stata uno step
undo 6    → diagramma vuoto
```

**Problemi trovati:**
- **Step a vuoto:** 3 undo su 6 non cambiano nulla di visibile. Ogni `change:*` di JointJS genera uno snapshot (resize, attrs, markup che `update()` riscrive).
- **Spostamento multiplo:** richiede 2 undo.
- **Modifiche saltate:** quelle fatte con il salvataggio in pausa (§1) non vengono registrate.
- **Limite e memoria:** la history ha un limite di 20 snapshot completi, quindi con le entry a vuoto si torna indietro di poche azioni reali. Il redo dopo un undo sovrascrive correttamente.
- **Reload:** la history non sopravvive al reload, come da scelta documentata nel README. Dopo il reload, però, Undo e Redo spariscono (vedi §13).

**Proposta:**
1. Snapshot solo su eventi "di fine azione": `batch:stop`, più un `graph.trigger('history:commit')` esplicito alla fine di drag, inspector, stile, paste, delete, linking. Niente snapshot sul `change` generico.
2. Ogni azione utente racchiusa in `graph.startBatch(name)` / `stopBatch(name)`.
3. Deduplicare gli snapshot identici all'ultimo (confronto su JSON).
4. Mantenere gli ID (§3).

## 6. 🟠 Il pannello Style copre il canvas

Il pannello Style è una sovrapposizione larga circa 180 px, appoggiata sul bordo sinistro del canvas. Gli elementi in quella zona:
- restano coperti e non si possono cliccare;
- il click destro sulla nota creata a (96,96) colpisce il pannello invece della nota.

Inoltre il pannello:
- resta aperto nelle modalità di linking, mostrando lo stile dell'elemento appena cliccato;
- mentre si ispeziona un'associazione mostra lo stile della classe selezionata prima.

| Nota coperta dal pannello | Pannello durante il linking | Pannello mentre si ispeziona un'associazione |
|---|---|---|
| ![](img/37-note-rightclick.png) | ![](img/12-assoc-preview-to-target.png) | ![](img/14-assoc-inspector.png) |

**Proposta:** rendere il pannello una colonna vera (il canvas si restringe), oppure un popover vicino alla selezione. Nasconderlo nelle modalità di linking e sincronizzare la selezione con l'elemento ispezionato.

## 7. 🟠 Settings: dialog tagliato e modifiche perse

- Le etichette sono tagliate a sinistra ("ily", "e", "style"): il contenuto del dialog esce dal bordo.
- Modificare `gridSize` e premere Esc (o Close) **scarta** la modifica senza avvisare: dopo, `paper.options.gridSize` vale ancora 16.

![](img/65-settings.png)

**Proposta:**
- Correggere il layout della griglia del form: la colonna delle etichette ha probabilmente una larghezza negativa o un overflow.
- Applicare le modifiche subito (live), oppure segnalare quelle non applicate e chiedere conferma alla chiusura.

## 8. 🟠 SVG e PNG esportati perdono il font

![](img/png-export.png)

**Dettagli:**
- Il PNG esce in Times/serif invece di Cascadia Code, con proporzioni diverse.
- L'SVG esportato non contiene `font-family`, perché il font viene da CSS (`app.css`, `--diagram-font`) e non è negli attributi dell'SVG.
- Il CSS non è incluso nell'export.

**Proposta:**
- Inserire nell'SVG clonato un `<style>` con `font-family` e i `@font-face` (eventualmente con il font inline in base64 per il PNG).
- In alternativa, impostare `font-family` come attributo sui `text` di JointJS.

## 9. 🟠 Etichette dei link sovrapposte

| Nome associazione "barrato" dalla linea | «instanceOf» sulla linea tratteggiata | Self-association: etichette ammassate |
|---|---|---|
| ![](img/16-assoc-labels.png) | ![](img/34-object-instanceof.png) | ![](img/78-self-assoc-result.png) |

**Dettagli:**
- Il nome dell'associazione e «instanceOf» stanno *sopra* la linea senza sfondo, e sembrano testo barrato.
- I ruoli in alto ("employee / 1..*") sono vicinissimi tra loro e al nome.
- Nella self-association le molteplicità si sovrappongono al bordo della classe e tra loro.
- Il diamante bianco dell'aggregazione è quasi invisibile (§2).

**Proposta:**
- Etichetta del nome spostata con un `offset` perpendicolare (sopra la linea) o con sfondo bianco.
- Etichette dei ruoli posizionate in base alla direzione di uscita, con una distanza minima dal bordo.
- Diamante più grande, con `stroke` esplicito.

## 10. 🟠 Molteplicità invalide nei ruoli non segnalate

L'inspector dell'associazione accetta `1..x`. Il valore viene salvato e mostrato sul diagramma. Il pannello Warnings non lo segnala (vedi §9, prima immagine: badge assente).

![](img/15-assoc-inspector-filled.png)

**Proposta:** in `validation.ts`, passare `sourceRole.multiplicity` e `targetRole.multiplicity` a `Multiplicity.fromString` e riportarne i diagnostici. Sottolineare l'etichetta in rosso come si fa per le classi.

## 11. 🟡 In modalità di linking il click seleziona

Mentre si crea un'associazione, gli elementi cliccati vengono selezionati: compaiono il bordo tratteggiato, gli handle di resize e la **X rossa di eliminazione**. In modalità AsCl, il click su un'associazione la seleziona e mostra le frecce di riconnessione.

| Associazione appena creata | AsCl: click sull'associazione |
|---|---|
| ![](img/13-assoc-created.png) | ![](img/21-asscl-preview.png) |

**Proposta:** in `Selection.svelte` ignorare `cell:pointerdown` quando `editorMode` ha una `linkFactory`. Oggi viene escluso solo `Generalization`.

## 12. 🟡 Classe nuova vuota

Una classe appena creata:
- non ha nome;
- produce subito un errore ("A value is required");
- mostra un "Low contrast (3.6:1)" falso: il colore del testo viene letto dal rosso dello stile d'errore.

![](img/03-class-created.png)

**Proposta:**
- Nome di default (`Class1`, `Class2`, …).
- Calcolare il colore del testo dal modello (`textColor` / `defaultStyle`), non dagli attributi dei `tspan`.

## 13. 🟡 Undo/Redo invisibili quando disabilitati

`app.css` applica `disabled:opacity-0` a tutti i bottoni. Undo e Redo spariscono e l'icona visibile "salta" di posizione: a volte c'è solo ↶, a volte solo ↷, a volte entrambe.

| Nessuna history | Solo Redo disponibile |
|---|---|
| ![](img/02-after-esc-help.png) | ![](img/44-alignment-guides-drag.png) |

**Proposta:** usare `disabled:opacity-30` con `cursor-not-allowed`.

## 14. 🟡 Hint segnaposto

Hint per ogni modalità:

| Modalità | Hint |
|---|---|
| Panning, Selection, Class, Assoc, Gener, Note | testo utile |
| AsCl, Aggr, Comp, Object, Link, InstOf, Actor, UseCase, Package | `"<Label> (k) (k) mode."` |

La scorciatoia è ripetuta due volte e non c'è nessuna istruzione. Nella toolbar ci sono 15 modalità e solo 6 hanno un testo reale.

**Proposta:** scrivere le istruzioni nei campi `hint` delle `toolGroups` (per esempio: Aggr = "Click the whole class, then the part class"). Mostrare la scorciatoia una volta sola.

## 15. 🟡 Pannello Warnings poco leggibile

![](img/63-warnings-expanded.png)

**Dettagli:**
- Due righe identiche: "Duplicate class name "Person"", senza dire quale delle due classi.
- L'icona è centrata *sopra* il testo invece che accanto.
- Il badge mostra sempre anche gli zeri ("⚠ 0").
- Il click su una voce centra la vista sulla cella: funziona.

**Proposta:**
- Nel layout dell'item usare `flex-row` con l'icona a sinistra e `text-left`.
- Includere un contesto ("Person — line 4: …").
- Nascondere i contatori a zero.

## 16. 🟡 Selezione mista: valori incoerenti

Con 2 classi e un'associazione selezionate (l'associazione tratteggiata, le classi piene):
- "Stroke style" evidenzia **Solid**;
- l'avviso "Low contrast (1.0:1)" viene mostrato anche se i colori sono "(mixed)";
- il bordo di selezione dell'associazione è un rettangolo che entra nella classe.

![](img/56-mixed-selection-panel.png)

## 17. 🟡 Link del use case agganciati al bounding box

La linea Actor → UseCase termina sul bordo del *rettangolo* che contiene l'ellisse, staccata dal contorno.

![](img/32-actor-usecase-link.png)

**Proposta:** per `JointJSUseCase` usare il `connectionPoint` di tipo `boundary`, oppure ancorare con un calcolo sull'ellisse.

## 18. 🟡 Package e sovrapposizioni

L'annidamento funziona: la classe trascinata dentro diventa figlia e si muove con il package. Però:
- il package può essere rilasciato sopra altre classi, perché la risoluzione delle sovrapposizioni considera solo `JointJSClass`;
- il package non si allarga quando un figlio sporge.

![](img/39-package-moved.png)

## 19. 🟡 Inspector: scoperta e flusso

- **Doppio click:** su un elemento non fa nulla. L'inspector si apre solo con il tasto destro, che nell'Help è scritto ma non è intuitivo. Il README originale riporta "Edit class name on double click" come fatto.
- **Esc salva:** non esiste "Annulla", e la chiusura con Esc applica la modifica.
- **Niente anteprima:**
  - il dialog modale copre la classe e il diagramma si aggiorna solo alla chiusura;
  - l'evidenziazione della riga in modifica non si vede.
- **Inconsistenza:**
  - l'inspector della classe non ha un titolo, quello dell'associazione sì ("Association");
  - le note non hanno un placeholder e appaiono vuote.

| Diagnostica dell'inspector (funziona) | Nota vuota |
|---|---|
| ![](img/71-inspector-diagnostics.png) | ![](img/36-note-created.png) |

## 20. 🟡 Etichette della toolbar criptiche

`AsCl`, `Gener`, `Aggr`, `Comp`, `InstOf`: le abbreviazioni non sono comprensibili senza tooltip, e i bottoni testuali non hanno un `title`.

![](img/60-menu-open.png)

## 21. ⚪ Zoom con la rotella

La rotella zooma sempre, anche senza Ctrl. L'Help dice "Ctrl + wheel: zoom" e non esiste uno scroll o pan con la rotella o con il touchpad, cosa che su un touchpad è scomoda.

## 22. ⚪ Warning in console a ogni associazione

```
[console.warning] dia.CellView: A node is not part of the render tree …
  at computeNodeBoundingRect → updateLabels → renderLabels → render
```

**Causa:** viene emesso quando JointJS misura l'etichetta del **nome** dell'associazione, che ha testo vuoto, durante il primo render.

**Proposta:** non creare l'etichetta del nome quando `name` è vuoto, oppure usare dimensioni fisse per il `rect` invece di `calc()` / `ref`.

## 23. ⚪ Dettagli

- L'Help elenca "Export PNG" due volte, una in Shortcuts e una nella lista dei menu.

![](img/01-first-run.png)

- Dopo un click, i bottoni della toolbar (Menu, Help) mantengono il focus ring nero.

![](img/68-after-legacy-import.png)

---

## Proposte di intervento (ordine consigliato)

1. **Fix immediati (piccoli):**
   - §2: spostare il blocco nel registry;
   - §4: regex di `nameRect`;
   - §1: togliere la pausa su contextmenu e mettere la pausa solo per il tasto sinistro;
   - §13: opacità dei bottoni disabilitati;
   - §14: testi degli hint;
   - §23.
2. **Riscrittura della history** (§3, §5): snapshot che mantengono gli ID, commit espliciti per azione, deduplica, selezione rimappata dopo undo/redo. È anche l'occasione per eliminare `pauseGraphToJSON`.
3. **Layout:**
   - §6: pannello Style come colonna o popover;
   - §7: dialog Settings;
   - §15: lista dei warning.
4. **Resa del diagramma:**
   - §9: etichette dei link e diamante;
   - §17: link sul contorno dell'ellisse;
   - §8: font negli export.
5. **Validazione e UX:**
   - §10: molteplicità dei ruoli;
   - §11: niente selezione in modalità di linking;
   - §12: nome di default;
   - §19: doppio click per l'inspector e Annulla;
   - §20.
