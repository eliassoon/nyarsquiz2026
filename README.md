# Nyårsquiz

En lokal, fristående webbapp med en kontrollpanel för quizledaren och en separat publikvy för TV:n. Inga externa paket, API:er eller nätverksanrop behövs.

## Installera Node.js och npm (Windows)

Om du redan har Node.js och npm behöver du inte installera något ytterligare. Öppna Kommandotolken, Windows Terminal eller en terminal i VS Code och kontrollera:

```sh
node --version
npm --version
```

Om något av kommandona saknas:

1. Gå till [nodejs.org/download](https://nodejs.org/en/download/).
2. Välj den aktuella **LTS-versionen** och Windows-installationspaketet (.msi). Välj x64 på en vanlig 64-bitars Windows-dator.
3. Kör installationsprogrammet. Behåll npm och alternativet att lägga till Node.js i PATH.
4. Stäng och öppna terminalen igen så att den hittar Node.js.
5. Kör de två versionskommandona ovan på nytt.

npm ingår i Node.js-installationen. Se även [npm:s officiella installationsguide](https://docs.npmjs.com/cli/configuring-npm/install/).

Det här projektet har inga externa beroenden, så du behöver **inte** köra `npm install`. npm används endast för att köra de färdiga kommandona i `package.json`.

## Kom igång

1. Packa upp hela ZIP-filen.
2. Dubbelklicka på `Starta-quizet.cmd` på Windows. Startfilen använder Node.js eller Python 3, beroende på vad som finns installerat.
3. Öppna <http://127.0.0.1:8765/> i en modern webbläsare.
4. Ange lagnamn och färger, och klicka på **Öppna TV-vy**.
5. Använd `Windows + P` → **Utöka**. Dra TV-fönstret till TV:n och välj helskärm med `F11` (eller knappen i TV-vyn).
6. Starta quizet. Låt serverfönstret vara öppet under kvällen.

Om du föredrar terminalen, kör ett av följande kommandon från projektmappen:

```sh
node server.mjs
```

```sh
python -m http.server 8765 --bind 127.0.0.1 --directory public
```

I en terminal i VS Code kan du öppna projektmappen och köra:

```sh
npm start
```

Avsluta filservern med `Ctrl+C`. Om PowerShell blockerar körning av `npm.ps1`, använd Kommandotolken, `npm.cmd start` eller `node server.mjs`, utan att ändra skriptpolicyn. Använd Node.js 20 eller senare för utveckling och testning.

Native ES-moduler kräver normalt HTTP i webbläsaren. Öppna därför inte HTML-filerna direkt med `file://`. Filservern används endast för att leverera statiska filer via loopback. Den tar aldrig emot poäng eller skriver en databas.

## Projektstruktur

```text
nyarsquiz/
├── public/
│   ├── index.html             Kontrollpanel
│   ├── display.html           TV-vy
│   ├── css/
│   │   ├── base.css           Gemensamma stilar
│   │   ├── control.css        Kontrollpanelens layout
│   │   └── display.css        TV-layout och visuella stilar
│   └── js/
│       ├── quiz-state.js      Tillstånd, kommandon, validering och vinnare
│       ├── storage.js         Lokal lagring och reservlagring per flik
│       ├── sync.js            Kommunikation mellan fönster
│       ├── dom.js             Små gemensamma DOM-hjälpfunktioner
│       ├── control.js         Kontrollpanelens händelser och tillstånd
│       ├── control-view.js    Rendering av kontrollpanelen
│       ├── display.js         TV-vyns rendering och effekter
│       ├── score-animation.js Poänguppräkning
│       └── particles.js       Canvas-baserade glittereffekter
├── docs/                     Kodguide
├── tests/                    Automatiska tester
├── server.mjs                 Lokal filserver
├── Starta-quizet.cmd          Windows-startfil
└── package.json               Start- och testkommandon
```

## Arkitektur

Kontrollpanelen är den enda som ändrar quizets tillstånd. Alla kommandon går genom den rena funktionen `reduceQuiz`, som skapar en ny snapshot med ett inkrementerat revisionsnummer.

- `control.js` hanterar användarens val och anropar domänlogiken när poäng publiceras eller quizet ändrar läge.
- `storage.js` sparar den publicerade snapshoten i `localStorage`, med `sessionStorage` som reserv. Poängen överlever omladdning på samma origin (samma adress och port).
- `sync.js` skickar snapshots och anslutningsstatus via `BroadcastChannel` och `postMessage`. TV-vyn kan även läsa ändringar via webbläsarens `storage`-event.
- `display.js` ignorerar redan mottagna revisioner, renderar aktuell snapshot och anropar animationsmodulerna. TV-vyn ändrar aldrig domäntillståndet.

För att hålla modellen enkel används en kontrollpanel åt gången. TV-fönstret kan öppnas igen under pågående quiz. Samma adress, port och webbläsarprofil behöver användas för lagring och synkronisering.

Läs [docs/KODGUIDE.md](docs/KODGUIDE.md) för en genomgång av en poängpublicering, tillståndsobjektet, synkroniseringen, animationerna och hur du gör vanliga kodändringar.

## Anpassning

- Ändra grundfärger, typsnitt och komponenter i CSS-filerna.
- Ändra poängknapparna i `index.html`. Värdet för respektive knapp sätts i attributet `data-value`.
- Ändra animationens längd via `SCORE_ANIMATION_DURATION_MS` i `score-animation.js`.
- Ändra regler, lagfärger och startvärden i `quiz-state.js`.
- Ändra glitter och fyrverkerier i `particles.js`.

Vid systeminställningen för reducerad rörelse visas poäng direkt och effekterna förenklas.

## Testning

```sh
npm test
```

Testerna använder Nodes inbyggda testramverk (`node:test`) och kräver ingen paketinstallation. De täcker domänlogik, lagring, synkroniseringsprotokoll och poänganimation.

Manuellt test innan quizkvällen:

- Öppna båda fönstren och kontrollera att TV ansluts.
- Spara båda lagnamnen och färgerna samt starta quizet.
- Välj poäng och kontrollera att TV:n inte ändras före publicering.
- Publicera till båda lagen, ange eget antal och korrigera totalpoäng.
- Ladda om båda fönstren och kontrollera att ställningen är kvar.
- Testa vinnare, oavgjort, upprepat firande, återgång till poängtavlan och nollställning.

Starta om quizet i kontrollpanelen för att nollställa poängen inför kvällen.


## Felsökning

| Problem | Åtgärd |
| --- | --- |
| `node` eller `npm` hittas inte | Kontrollera installationen och starta om terminalen. |
| Port 8765 är upptagen | Stäng den andra filservern. Du kan också starta Node-servern på en annan port genom att sätta miljövariabeln `PORT`. Öppna då motsvarande adress. |
| Kontrollpanelen reagerar inte | Kontrollera att du öppnat http://127.0.0.1:8765/ via servern, inte HTML-filen direkt. Öppna utvecklarverktygen (F12) och titta i Console. |
| TV-fönstret öppnas inte | Tillåt popup-fönster för den lokala adressen. Alternativt öppna http://127.0.0.1:8765/display.html manuellt i samma webbläsarprofil. |
| TV:n uppdateras inte | Kontrollera att båda fönstren använder exakt samma origin. Använd inte t.ex. localhost i ena fönstret och 127.0.0.1 i det andra. |
| Poängen försvinner efter refresh | Kontrollera att webbläsaren tillåter lokal lagring för adressen. Använd samma port och webbläsarprofil. |
| En kodändring visas inte | Ladda om fönstret. Node-servern skickar filerna utan cache och behöver inte startas om när du bara ändrar HTML, CSS eller JS. |
