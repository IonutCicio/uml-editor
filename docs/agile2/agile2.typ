#import "../logic.typ": *

// Vincoli e operazioni non si spezzano tra due pagine.
#let base-constraint = constraint
#let base-operation = operation
#let constraint(..args) = block(breakable: false, base-constraint(..args))
#let operation(..args) = block(breakable: false, base-operation(..args))

#show (
    figure.where(kind: "constraint").or(figure.where(kind: "operation"))
): it => {
    set align(left)
    it.body
}

#show heading: set block(above: 1.4em, below: 1em)
#show math.equation: set text(size: 9pt)
#show outline.entry.where(level: 1): set text(weight: "bold")
#show outline.entry.where(level: 1): set outline.entry(fill: none)

#set text(lang: "it")
#set page(margin: 1.5in)
#set highlight(fill: rgb("fbf1c744"))


// Diagramma su pagina orizzontale, come il diagramma UML di docs.typ.
#let diagram(title, file, caption, lbl) = page(flipped: true, margin: 24pt)[
    == #title
    #figure(
        align(center + horizon, image(file, width: 100%, height: 88%, fit: "contain")),
        caption: caption,
    ) #label(lbl)
]

#let fatto = text(rgb("98971a"), weight: "bold")[fatto]
#let todo = text(rgb("cc241d"), weight: "bold")[da fare]
#let decisione(body) = block(
    inset: (left: 1em),
    stroke: (left: 2pt + keyword-color),
    [#text(keyword-color, weight: "bold")[Decisione:] #body],
)

#page(align(center + horizon, [
    #heading(numbering: none, outlined: false, text(size: 2em, [Agile 2]))
    Modifiche al modello del branch `complete-todo` \
    e interventi per i bug trovati nel QA
]))

#page(outline())

#set heading(numbering: "1.1")
#set page(numbering: "1")

#pagebreak()

= Introduzione

Il documento ha due parti.

- *Modifiche apportate* (sezione 2): tutto ciò che è cambiato nel modello da
    quando esiste il branch `complete-todo` (base `cbd66ad`, 12 commit, 39 file in
    `src/`, $+3974 \/ -1289$ righe). Il modello comprende i tipi di dato, le classi
    del dominio, i vincoli verificati e l'architettura che li ospita.
- *Modifiche da fare* (sezione 3): gli interventi per risolvere i 23 problemi del
    QA report (`docs/report/qa-report.pdf`), con le decisioni già prese.

I diagrammi (file sorgente `agile2.drawio`) usano gli stessi colori di
`formal-UML.svg`. Le classi marcate «nuovo», «modificato» o «da fare» sono
quelle toccate; quelle tratteggiate sono definite altrove e restano invariate:
- @diag-dominio: modello del dominio con le modifiche apportate;
- @diag-istanze: istanze, link e casi d'uso;
- @diag-diagnostica: diagnostica, configurazione e file di progetto;
- @diag-history: history a comandi (da fare);
- @diag-layout: layout dell'interfaccia, prima e dopo (da fare).

Le convenzioni sono quelle di `docs.typ`: i vincoli sono scritti in logica del
primo ordine e hanno un nome nella forma #logic[C.Classe.nome_vincolo]; le
operazioni riportano precondizioni e postcondizioni.

#pagebreak()

= Modifiche apportate

== Tipi di dato

#logic[Multiplicity = (lower: Integer $>=$ 0, upper: Integer $>=$ 0 or `*`)] \
#logic[Identifier = (number: Integer $>=$ 1 [0..1])] \
#logic[Stereotype = String matching ```javascript /^<<(.*)>>$/```] \
#logic[AssociationKind = {none, shared, composite}] \
#logic[Severity = {Error, Warning, Hint}] \
#logic[Diagnostic = (message: String, severity: Severity, line: Integer [0..1], column: Integer [0..1])] \
#logic[WeakResult(T) = (value: T, diagnostics: Diagnostic [0..\*])]

Il cambiamento di fondo è #logic[WeakResult]: il parser *non fallisce mai*.
Ogni parte di una definizione produce comunque un valore utilizzabile, decorato
dai problemi trovati. In precedenza gli errori avevano messaggio vuoto e
l'input invalido diventava un valore di default in silenzio.

=== Multiplicity

`Multiplicity.fromString` accetta ora le quattro forme `n`, `n..m`, `n..*` e
`*`. Prima la regex `\d+` rifiutava `*` e restituiva `1..1` senza avvisare.
L'input invalido produce #logic[Multiplicity.DEFAULT] più un errore con il
messaggio _Invalid multiplicity "x" (expected n, n..m, n..\* or \*)_.

#constraint(
    [C.Multiplicity.min_less_than_max],
    ```
    forall multiplicity, lower, upper
        (
            Multiplicity(multiplicity) and
            *lower*(multiplicity, lower) and
            *upper*(multiplicity, upper) and
            upper != *
        ) ->
            lower <= upper
    ```,
)

=== Identifier

Sono accettati solo `id` e `id<n>` con $n >= 1$. Un identificatore invalido
diventa `{id}` e produce un errore.

=== Diagnostic

Ogni #logic[Diagnostic] prodotto da `UMLClass.fromString` porta la riga
(1-based) della `definition` da cui nasce. L'inspector la usa per i numeri di
riga e il diagramma per sottolineare la riga corrispondente.

== Classi del dominio

=== UMLClass

La definizione testuale ha tre sezioni separate da righe vuote:
+ righe opzionali #logic[Stereotype], poi il nome;
+ attributi, uno per riga;
+ operazioni, una per riga.

Nuovo attributo #logic[stereotypes: Stereotype [0..\*]]. #logic[`<<abstract>>`]
rende il nome in corsivo. Le righe che non si riescono a interpretare restano
#logic[RawString] e vengono mostrate così come sono, con un errore. Il testo
dopo la terza sezione viene ignorato, con un warning.

Controlli di formato (sono warning, non errori):
- nomi di classe e di tipo in PascalCase;
- nomi di attributo e di operazione in snake\_case;
- valore obbligatorio: errore.

=== Association

#logic[Role = (name: String, multiplicity: Multiplicity, identifiers: Identifier [0..\*])]

I campi piatti `sourceMultiplicity` e `targetMultiplicity` sono stati sostituiti
da #logic[sourceRole: Role] e #logic[targetRole: Role]. I JSON vecchi vengono
migrati in `initialize`. Nuovo attributo #logic[kind: AssociationKind] che
disegna il diamante: vuoto per #logic[shared], pieno per #logic[composite].

#constraint(
    [C.Association.same_class_association_mandatory_and_different_role_names],
    ```
    forall association, class, role1, role2
        (
            *association_role*(association, role1) and
            *association_role*(association, role2) and
            role1 != role2 and
            *class_role*(class, role1) and
            *class_role*(class, role2)
        ) ->
            exists name1, name2
                name(role1, name1) and
                name(role2, name2) and
                name1 != name2
    ```,
)

=== AssociationClass

Linea tratteggiata dal punto medio di un'associazione a una classe.

#constraint(
    [C.AssociationClass.source_is_association],
    ```
    forall line, source, target
        (
            AssociationClass(line) and
            *link_source*(line, source) and
            *link_target*(line, target)
        ) ->
            Association(source) and Class(target)
    ```,
)

=== Generalization

Nuovi attributi #logic[name: String [0..1]], #logic[disjoint: Boolean] e
#logic[complete: Boolean], mostrati come etichetta `{disjoint, complete}`. Più
generalizzazioni verso la stessa superclasse condividono la stessa punta
(`mergeTargets`).

=== Elementi nuovi

#logic[Object = (name: String, class: String, slots: Slot [0..\*])] \
#logic[Slot = (attribute: String, value: String)] \
#logic[Link = (name: String [0..1])] \
#logic[InstanceOf] \
#logic[Actor = (name: String)] \
#logic[UseCase = (name: String)] \
#logic[Package = (name: String, children: Element [0..\*])] \
#logic[Note = (text: String)]

L'Object si scrive come `nome: Classe` sulla prima riga, seguito da uno slot
`attributo = valore` per riga. Il Package contiene i suoi figli tramite l'embed
di JointJS. La dimensione minima del Package è la larghezza del titolo
arrotondata a $2 dot.c$ #logic[gridSize].

#constraint(
    [C.Link.connects_objects_or_actor_use_case],
    ```
    forall link, source, target
        (
            Link(link) and
            *link_source*(link, source) and
            *link_target*(link, target)
        ) ->
            (Object(source) and Object(target)) or
            (Actor(source) and UseCase(target)) or
            (UseCase(source) and Actor(target))
    ```,
)

#constraint(
    [C.InstanceOf.object_to_class],
    ```
    forall link, source, target
        (
            InstanceOf(link) and
            *link_source*(link, source) and
            *link_target*(link, target)
        ) ->
            Object(source) and Class(target)
    ```,
)

== Vincoli globali

`validation.ts` controlla tutto il grafo a ogni modifica e produce una lista di
#logic[Problem = (key: String, message: String, severity: Severity, cell: Cell)].
La #logic[key] è unica per problema e serve a eliminare i duplicati. Il
pannello Warnings mostra la lista e centra la vista sulla cella al click.

#constraint(
    [C.Class.unique_name],
    ```
    forall class1, class2, name
        (
            Class(class1) and Class(class2) and
            name(class1, name) and name(class2, name)
        ) ->
            class1 = class2
    ```,
)

#constraint(
    [C.Class.unique_attribute_name],
    ```
    forall class, attribute1, attribute2, name
        (
            *class_like_field*(class, attribute1) and
            *class_like_field*(class, attribute2) and
            name(attribute1, name) and name(attribute2, name)
        ) ->
            attribute1 = attribute2
    ```,
)

#constraint(
    [C.Class.numbered_identifiers_start_from_one],
    ```
    forall class, identifier, n
        (
            *class_identifier*(class, identifier) and
            number(identifier, n)
        ) ->
            exists identifier1
                *class_identifier*(class, identifier1) and
                number(identifier1, 1)
    ```,
)

#constraint(
    [C.Class.no_mixed_identifiers],
    ```
    forall class, identifier1, identifier2
        (
            *class_identifier*(class, identifier1) and
            *class_identifier*(class, identifier2)
        ) ->
            not (
                (exists n number(identifier1, n)) and
                not (exists m number(identifier2, m))
            )
    ```,
)

I vincoli #logic[C.Attribute.identifier_in_class] e
#logic[C.Role.identifier_in_class] di `docs.typ` sono soddisfatti per
costruzione: gli identificatori vengono raccolti dalla classe stessa.

== Configurazione

#logic[DiagramStyle = (fill: Color, nameFill: Color, stroke: Color, strokeWidth: Integer, textColor: Color)] \
#logic[DiagramConfig = (gridSize: Integer, fontSize: Integer, fontFamily: String, defaultStyle: DiagramStyle)]

Il vecchio oggetto `conf` è stato sostituito dallo store `diagramConfig`,
salvato in `localStorage` con chiave `diagramConfig` e modificabile dal dialog
Settings. Il file JSON del progetto è ora #logic[(title: String, config:
DiagramConfig, graph: Graph)].

== Architettura

- *Registry* (`registry.ts`): i punti di estensione `elementFactories`,
    `linkFactories` (`create`, `canConnect`, `mergeTargets`), `inspectors`,
    `toolGroups`, `menuItems` e `panels`. Editor, Toolbar e Linking leggono da qui
    e un nuovo tipo di elemento non tocca più quei componenti.
- *I/O* (`io.ts`): export SVG, PNG e JSON, anche della sola selezione; import con
    migrazione dei formati vecchi; nome del file derivato dal titolo.
- *EditorMode*: 15 modalità con la propria scorciatoia (Panning, Selection, Class,
    Association, Generalization, AssociationClass, Aggregation, Composition, Note,
    Object, Link, InstanceOf, Actor, UseCase, Package).
- *Capability*: Selection (rettangolo in ogni direzione, Shift/Ctrl
    additivo), Alignment (guide e punti di riferimento), CopyPaste (clipboard di
    sistema), risoluzione delle sovrapposizioni tra classi.
- *Viste*: inspector per classe (con numeri di riga, Format e diagnostica),
    associazione, generalizzazione, oggetto, nota, use case e package; Style
    panel con selezione mista e controllo del contrasto WCAG; Settings, Help,
    pannello Warnings.

#diagram(
    [Diagramma: modello del dominio],
    "img/diagram-1.svg",
    [Modifiche al dominio: Class con stereotipi, Association con kind,
        association class, Generalization con nome, DiagramElement e Package.],
    "diag-dominio",
)

#diagram(
    [Diagramma: istanze e casi d'uso],
    "img/diagram-2.svg",
    [Elementi nuovi: Object con i suoi Slot, Link tra oggetti, InstanceOf,
        Actor e UseCase.],
    "diag-istanze",
)

#diagram(
    [Diagramma: diagnostica e configurazione],
    "img/diagram-3.svg",
    [Diagnostic e WeakResult del parser, Problem della validazione globale,
        configurazione persistita e file di progetto.],
    "diag-diagnostica",
)

= Modifiche da fare

Gli interventi sono raggruppati per area. Il numero tra parentesi quadre è
quello del problema nel QA report.

== History a comandi [1, 3, 5]

Oggi la history salva fotografie complete con `graph.cloneCells`, che rigenera
gli ID; ogni `change:*` diventa un passo, e `pauseGraphToJSON` resta bloccato
dopo il click destro.

#decisione[history a comandi, limite di 100 passi, non persistente al reload.]

#logic[Change = (cell: CellId, before: CellJSON [0..1], after: CellJSON [0..1])] \
#logic[Command = (label: String, changes: Change [1..\*])] \
#logic[History = (undo: Command [0..100], redo: Command [0..\*])]

#logic[before] assente significa creazione, #logic[after] assente significa
eliminazione. Una cella modificata più volte nella stessa azione compare una
sola volta, con lo stato iniziale e quello finale.

#operation(
    [begin],
    args: [label: String],
    prec: [nessun comando aperto],
    post: [apre un comando vuoto; `graph.startBatch(label)`],
)

#operation(
    [commit],
    prec: [un comando aperto],
    post: [
        `graph.stopBatch()`; se il comando ha almeno una #logic[Change] con
        before $!=$ after viene aggiunto in cima a #logic[undo] (scartando il più
        vecchio oltre 100) e #logic[redo] viene svuotato
    ],
)

#operation(
    [undo],
    prec: [#logic[undo] non vuoto],
    post: [
        per ogni #logic[Change] in ordine inverso: rimuove, ricrea o riporta la
        cella a #logic[before] *mantenendo il suo ID*; il comando passa in
        #logic[redo]; la selezione viene filtrata sugli ID ancora esistenti
    ],
)

#operation(
    [redo],
    prec: [#logic[redo] non vuoto],
    post: [simmetrico a #logic[undo] con #logic[after]],
)

Le azioni utente da racchiudere in #logic[begin]/#logic[commit]: creazione, drag
(dal pointerdown al pointerup, con il click destro escluso), chiusura di un
inspector, modifica di stile, incolla, eliminazione, linking, resize, import.
Le modifiche fatte da `update()` durante il render avvengono dentro il comando
aperto e non creano passi a sé. Il flag globale `pauseGraphToJSON` viene
rimosso: il salvataggio in `localStorage` avviene a ogni #logic[commit].
Il modello completo è in @diag-history.

== Registry [2]

- Spostare le registrazioni di Aggregation, Composition e AssociationClass fuori
    dal commento JSDoc di `registry.ts`.
- All'avvio, verificare che ogni `toolGroups[*].mode` creatrice abbia una factory
    (`console.assert`).

== Stile [4, 6, 12, 16]

#decisione[Style panel come colonna fissa a sinistra; il canvas si restringe
quando c'è una selezione.]

Il confronto tra il layout attuale e quello previsto è in @diag-layout.

- Il colore del testo va solo su #logic[textColor] del modello, mai su
    `nameRect` (bug della regex `^name`).
- Il contrasto si calcola dal colore del modello, non dagli attributi dei
    `tspan` (che contengono il rosso degli errori).
- Selezione mista: lo stile del tratto evidenziato solo se comune; nessun
    avviso di contrasto se i colori sono misti.
- Panel nascosto nelle modalità di linking e sincronizzato con l'elemento
    ispezionato.

== Inspector [19]

#decisione[doppio click o click destro per aprire; Esc annulla, Save o
Ctrl+Enter salva; dialog spostato di lato, non oscurante, con anteprima live e
un solo passo di history alla chiusura.]

#operation(
    [openInspector],
    args: [cell: Cell],
    post: [#logic[begin("edit")]; salva una copia di `cell.toJSON()`],
)

#operation(
    [cancelInspector],
    post: [ripristina la copia; chiude il comando senza aggiungerlo alla history],
)

#operation(
    [saveInspector],
    post: [#logic[commit]],
)

== Settings [7]

#decisione[modifiche applicate subito, senza Apply; Reset to defaults resta.]

Correggere il layout del form, la cui colonna delle etichette va in overflow
a sinistra.

== Export [8]

#decisione[font incorporato in base64 nell'SVG e nel PNG.]

Aggiungere all'SVG clonato un `<style>` con `@font-face` (Cascadia Code
come data URL) e `font-family` su `text`.

== Resa dei link [9, 17]

#decisione[nome dell'associazione e #logic[«instanceOf»] sopra la linea, con
offset perpendicolare; diamante largo 2 #logic[gridSize].]

- Ruoli posizionati secondo la direzione di uscita, a distanza minima dal bordo.
- Per lo UseCase, `connectionPoint` di tipo `boundary` (segue l'ellisse).
- Nessuna etichetta del nome quando il nome è vuoto: elimina il warning JointJS
    in console [22].

== Validazione [10]

#decisione[valore salvato ma segnalato come errore.]

#constraint(
    [C.Role.valid_multiplicity],
    ```
    forall role, text
        (
            *association_role*(association, role) and
            *multiplicity_text*(role, text)
        ) ->
            text matching /^(\d+(\.\.(\d+|\*))?|\*)$/
    ```,
)

`validateGraph` passa la molteplicità di ogni ruolo a
`Multiplicity.fromString` e riporta i diagnostici; l'etichetta viene
sottolineata come per le classi.

== Creazione e package [12, 18]

#decisione[nome di default progressivo `Class1`, `Class2`, ...]

#decisione[package nella risoluzione delle sovrapposizioni tra elementi dello
stesso livello; il package si allarga quando un figlio esce dal bordo.]

#constraint(
    [C.Element.no_overlap_same_parent],
    ```
    forall element1, element2, parent
        (
            *embedded_in*(element1, parent) and
            *embedded_in*(element2, parent) and
            element1 != element2
        ) ->
            not *overlaps*(element1, element2)
    ```,
)

#constraint(
    [C.Package.contains_children],
    ```
    forall package, child
        *embedded_in*(child, package) ->
            *inside*(child, package)
    ```,
)

== Toolbar, hint e navigazione [13, 14, 20, 21]

#decisione[nomi interi con tooltip della scorciatoia; rotella per lo
spostamento, Ctrl+rotella o pinch per lo zoom.]

- Undo e Redo disabilitati con `opacity-30` e `cursor-not-allowed`, non
    invisibili.
- Hint con istruzioni per tutte le 15 modalità e la scorciatoia una volta sola.

== Dettagli [11, 15, 23]

- In modalità di linking, `cell:pointerdown` non seleziona (oggi è esclusa solo
    la Generalization).
- Warnings: icona e testo sulla stessa riga, contesto (classe e riga),
    contatori a zero nascosti.
- Help: rimuovere la voce Export PNG duplicata; nessun focus ring dopo il click.

== Ordine di implementazione

+ History a comandi (base per inspector, stile e package).
+ Registry, regex del colore, Undo/Redo visibili, hint, dettagli.
+ Style panel a colonna e inspector non modale.
+ Resa dei link, export con font, validazione dei ruoli.
+ Package, nome di default, toolbar e navigazione.

#diagram(
    [Diagramma: history a comandi],
    "img/diagram-4.svg",
    [History a comandi: Command e Change al posto delle fotografie complete;
        InspectorSession per l'anteprima live; pauseGraphToJSON rimosso.],
    "diag-history",
)

#diagram(
    [Diagramma: layout dell'interfaccia],
    "img/diagram-5.svg",
    [Layout attuale (Style sovrapposto, inspector modale) e previsto (Style
        a colonna fissa, inspector laterale non modale).],
    "diag-layout",
)
