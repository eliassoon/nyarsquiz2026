# Kodguide

Den här guiden går igenom appen från kontrollpanel till TV och pekar ut var du ska ändra koden när du vill lägga till funktioner.

## 1. Börja här

| Modul | Ansvar | Exempel på vad du ändrar här |
| --- | --- | --- |
| `public/index.html` | Kontrollpanelens statiska HTML | Fler poängknappar, flytta element |
| `public/display.html` | TV-vyns tre skärmlägen | Rubriker, nyårsbudskap |
| `public/css/` | Utseende | Färger, typografi, layout |
| `js/quiz-state.js` | Domänlogik och tillstånd | Poängregler och vinnare |
| `js/control.js` | Händelser från quizledaren | Nya åtgärder och arbetsflöden |
| `js/control-view.js` | Uppdaterar kontrollpanelens DOM | Hur poäng och status presenteras |
| `js/storage.js` | Lokal lagring | Återställning och sparning |
| `js/sync.js` | Protokoll för fönsterkommunikation | Nya meddelandetyper |
| `js/display.js` | Samordnar TV-vy och animationer | När effekter startas |
| `js/score-animation.js` | Numerisk uppräkning | Tid och easing |
| `js/particles.js` | Canvas-rendering | Glitter, färger, fyrverkerier |
| `server.mjs` | Serverar statiska filer | Port eller HTTP-hantering |

JS-filerna i tabellen ligger i `public/js/`. De använder native ES-moduler med `import` och `export`. Ingen transpiler, bundler eller ramverkskod krävs.

## 2. Tillståndet

`quiz-state.js` är appens domänlager. Tillståndet är ett vanligt JavaScript-objekt som kan serialiseras som JSON. En exempel-snapshot efter publicering av 150 poäng:

```json
{
  "version": 1,
  "rev": 3,
  "mode": "board",
  "teams": [
    { "name": "Lag 1", "color": "#49d9c2", "score": 150 },
    { "name": "Lag 2", "color": "#ef80b8", "score": 0 }
  ],
  "action": {
    "type": "score",
    "team": 0,
    "from": 0,
    "to": 150
  }
}
```

- `version` är schemaversionen för lagrat tillstånd.
- `rev` ökar vid varje accepterad ändring. TV:n ignorerar revisioner den redan har sett.
- `mode` avgör vilken TV-skärm som visas: `welcome`, `board` eller `winner`.
- `teams` innehåller lagnamn, färg och publicerad totalpoäng i fast ordning.
- `action` beskriver den senaste händelsen. Den används bland annat för att kunna spela upp vinnarfirandet igen.

### Reducer

`reduceQuiz(state, command)` tar aktuellt tillstånd och ett kommando, och returnerar en ny snapshot. Den ändrar inte parametern `state` och har inga sidoeffekter. Om kommandot inte kan utföras i det aktuella läget eller inte förändrar poängen returneras samma state-referens.

Exempel på hur du sätter en ny totalsumma för första laget:

```js
import { COMMAND, createInitialState, reduceQuiz } from './quiz-state.js';

const initialState = createInitialState();
const startedState = reduceQuiz(initialState, { type: COMMAND.START });

const updatedState = reduceQuiz(startedState, {
  type: COMMAND.UPDATE_SCORE,
  teamIndex: 0,
  score: 150,
});

console.log(startedState.teams[0].score); // 0
console.log(updatedState.teams[0].score); // 150
```

Kommandokonstanterna finns under `COMMAND`. Poäng måste vara säkra heltal, och negativa poäng är tillåtna vid korrigering.

## 3. Vad händer när du klickar på Publicera poäng?

```mermaid
flowchart TD
    A["Välj lag och poäng"] --> B["control.js: beräkna utkast"]
    B --> C["Publicera"]
    C --> D["quiz-state.js: reduceQuiz"]
    D --> E["Ny snapshot och revision"]
    E --> F["storage.js: spara"]
    E --> G["control-view.js: rendera"]
    E --> H["sync.js: skicka"]
    H --> I["display.js: ta emot"]
    I --> J["score-animation.js: räkna upp"]
    I --> K["particles.js: glitter"]
```

1. `control.js` håller valt lagindex och ändringsläget (`add` eller `total`). Dessa uppgifter är UI-tillstånd och skickas inte till TV:n.
2. `projectScore()` räknar ut den föreslagna totalpoängen. Den ändrar inget publicerat tillstånd.
3. När formuläret skickas körs `publishScore()`. Den validerar utkastet och anropar `dispatch()` med ett kommando.
4. `dispatch()` anropar reducern, sparar den nya snapshoten och skickar den via transporten.
5. TV-vyn tar emot hela snapshoten, jämför revisionen och lagens gamla/nya poäng och startar rätt animation.

En publicerad poäng är alltså alltid en komplett ny total. Inkommande snapshots kan därför tas emot flera gånger utan att poängen adderas flera gånger.

## 4. Synkronisering och lagring

Båda vyerna använder samma origin, till exempel `http://127.0.0.1:8765`.

`sync.js` skapar en transport med två kommunikationsvägar: `BroadcastChannel` för flikar och `postMessage` för popup-fönstret. Transporten kontrollerar meddelandets protokoll och avsändarens origin vid direktmeddelanden.

Meddelandetyper:

| Typ | Riktning | Syfte |
| --- | --- | --- |
| `ready` | TV → kontrollpanel | Be om aktuell snapshot efter öppning/refresh |
| `heartbeat` | TV → kontrollpanel | Signalera att TV:n är ansluten |
| `state` | Kontrollpanel → TV | Leverera hela quizets tillstånd |
| `bye` | TV → kontrollpanel | Signalera att TV-fönstret försvinner |

Om samma snapshot levereras via flera vägar behandlar TV:n bara den första revisionen. Vid normal omladdning läser båda vyerna senast sparat tillstånd; TV:n frågar dessutom kontrollpanelen efter aktuell revision.

`storage.js` håller lagringsnyckeln `nyarsquiz.state.v1` och validerar sparad JSON. Kontrollpanelen är den enda som skriver till `localStorage`. TV:n kan hålla en egen kopia i `sessionStorage` som reserv. Om lagring blockeras kan transporten fortfarande hålla två öppna fönster synkroniserade.

Filservern är statisk; poäng skickas aldrig dit och sparas inte på disk av servern.

## 5. Animationerna

`score-animation.js` använder `requestAnimationFrame` och tid sedan animationen startade. Det gör att uppräkningen tar cirka 1,5 sekunder oberoende av bildfrekvens. Easing-funktionen är:

```js
const eased = 1 - (1 - progress) ** 2;
```

Vid en ny publicering under en pågående animation avbryts den föregående och den nya börjar från det tal som faktiskt visas. `display.js` sätter lagets ljuseffekt och anropar `createParticleField().burst()`. Partiklarna använder Canvas 2D med position, hastighet, livslängd, färg och transparens. De är frikopplade från poängvärdet.

## 6. Gör en ändring

**Lägg till en knapp för 250 poäng**

Lägg in följande knapp under `#presets` i `index.html`. Kontrollpanelen hittar knappar utifrån dataattributet, så ingen JavaScript-ändring behövs:

```html
<button type="button" class="preset" data-value="250" aria-pressed="false">+250</button>
```

Om du vill ha fem lika breda kolumner ändrar du `grid-template-columns` för `.presets` i `control.css` till `repeat(5, 1fr)`.

**Ändra poänganimationen till två sekunder**

Ändra konstanten `SCORE_ANIMATION_DURATION_MS` i `score-animation.js` från `1_500` till `2_000`. Kontrollera också testet om 1500 ms i `tests/score-animation.test.js`.

**Lägg till en ny regel**

Lägg först till och testa regeln i `quiz-state.js` (t.ex. att totalpoäng inte får vara negativ). Justera sedan `control.js` eller projekteringen så att användaren får rätt återkoppling före publicering. Lägg inte regeln enbart i HTML eller TV-vyn.

## 7. Arbetsflöde för utveckling

1. Öppna hela projektmappen i din editor.
2. Kör `npm start`.
3. Öppna kontrollpanelen och TV-vyn, gärna i separata fönster.
4. Ändra koden, spara och ladda om respektive fönster.
5. Kör `npm test` efter förändringar i domänlogik, lagring, synkronisering eller animation.

Projektet använder två mellanslags indentering, explicita moduler, camelCase för variabler och funktioner och UPPER_SNAKE_CASE för konstanter. DOM och andra sidoeffekter ligger utanför den rena domänlogiken. Inga ramverk eller tredjepartspaket används.
