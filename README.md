# Lindängen · Ridklubb

[**Spela i webbläsaren**](https://sobbe81.github.io/stable/) på mobil, surfplatta eller dator. Ingen installation eller inloggning behövs.

Rid skimmelstoet Dimma i ett svenskt ridhus med träbalkar, vita sarger och sandbotten. Välj mellan tre hoppbanor, tre dressyrprogram och tre sätt att träna fritt.

[![Dimma tar sig över första hindret på Mästarbanan. Bild från spelet.](public/lindangen.png)](https://sobbe81.github.io/stable/)

## Första ridpasset på telefon eller iPad

<a href="https://sobbe81.github.io/stable/"><img align="right" src="docs/spela.png" alt="Skanna för att spela på mobilen" width="164"></a>

1. Välj **Hoppning → Ridskolan → Starta ridpass**. Du kan byta bana genom att trycka på banans namn.
2. Tryck på **3** eller **Tryck för galopp**. Dimma behåller gångarten. Styrhjälpen följer banan så länge du låter bli att styra.
3. Tryck en gång på **Hoppa** när knappen blir grön. Vänta in en ny grön signal vid nästa hinder. Vid en vägran får du ett nytt försök. Fatta galopp igen när Dimma står redo.
4. Tryck på ett hinder i resultatet för att se just det språnget i halv fart. Du kan också välja **Se hela reprisen**. Dra i tidslinjen, byt kamera eller tryck på hastigheten för att växla mellan hel, halv och en fjärdedels fart.

Både liggande och stående skärm går bra. Styr med pilarna till vänster. Använd pilarna till höger för att byta gångart, eller välj **0** för halt, **1** för skritt, **2** för trav och **3** för galopp. Håll inne gångartssiffran för att förlänga steget. Du kan också trycka direkt på ridtipsen när de ber dig byta gångart, hoppa eller göra halt.

Tryck på rutan uppe till vänster för att se banskissen och på kameran för att byta vy. Dra i bilden för att se dig omkring och zooma med två fingrar. I pausmenyn kan du komma tillbaka till ridvägen. Under **Inställningar** kan du själv välja styrhjälp, ridtips, markeringar och pekkontroller. Tryck på bilden av Dimma i huvudmenyn för att byta schabrak.

## Ridpass

**Hoppning** har fyra hinder på 60 cm, fem på 80 cm eller sex på 100 cm. Rid hindren i nummerordning. Varje vägran, rivning och fel väg ger fyra fel. Vid lika antal fel vinner kortast tid. För de högre hindren behöver du galopp.

**Dressyr** har programmen Ridvägar, Voltprogrammet och Diagonalen. Börja i den gångart som visas. Rid mellan bokstäverna och byt gångart när nästa moment börjar. Tryck på **Halt** vid X när ridtipset blir grönt. Stå kvar i tre sekunder. Efter ritten får du betyg på varje moment utifrån väg, gångart och halter.

**Fri ridning** ger dig en öppen bana, hinder i valfri ordning eller en grupplektion med tre andra ekipage. Välj **Fri ridning → Grupplektion** och tryck på **Följ gruppen**. Växla själv mellan skritt och trav när gruppen byter tempo. Sväng in på banan för att öva på de låga hindren. I pausmenyn kan du ställa dig sist i ledet igen. Prova kameran **Läktaren** och **Kvällsbelysning** för att se hela lektionen.

## Tangentbord och mus

| Funktion | Kontroll |
| --- | --- |
| Öka eller minska en gångart | ↑ och ↓ eller W och S. Håll in för flera steg. |
| Sväng | ← och → eller A och D |
| Skritt, trav, galopp | 1, 2, 3 |
| Halt, snabb halt | 0, X |
| Hoppa eller gör halt i dressyr | Mellanslag |
| Förläng steget | Håll in Skift |
| Tillbaka till ridvägen eller startplatsen | G |
| Följ eller lämna gruppen på lektionen | F |
| Växla mellan följkamera, sidovy, läktare och sadel | C |
| Se dig omkring och zooma | Dra i bilden och rulla med mushjulet |
| Dölj eller visa information | H |
| Pausa | Esc eller P |
| Spela eller pausa en repris, lämna reprisen | Mellanslag, Esc |
| Spola två sekunder eller stega en bild i taget när reprisen är pausad | ← och → |

## Resultat och sparande

Slutför banan eller välj **Paus → Avsluta ridpass** i fri ridning för att registrera passet. Inställningar, distans, felfria språng och personbästan sparas i webbläsaren när den tillåter det. De synkas inte mellan enheter och kan försvinna om webbplatsdata rensas eller om du spelar i privat läge.

Reprisen finns i minnet på resultatsidan efter hoppning och dressyr. Upp till 30 minuter spelas in. Ingen kamera eller mikrofon används. Spelet kräver en webbläsare med WebGL 2 och grafikacceleration. Om bilden hackar, prova **Inställningar → Grafik → Mellan** eller **Låg**.

Ridhuset är en egen tolkning av tre privata referensfilmer. Filmerna ingår inte i spelet eller källkoden. Gångarter, ryttarens rörelser och språng beräknas i realtid. Bedömningen är förenklad och dressyrprogrammen är egna träningsprogram.

## Utveckling och publicering

Spelet använder TypeScript, Three.js och Vite. Med Node.js 24 och npm installerade kan du köra följande i projektmappen.

| Kommando | Funktion |
| --- | --- |
| `npm ci` | Installera låsta beroenden |
| `npm run dev` | Starta lokal utvecklingsversion |
| `npm test` | Testa ridvägar, fysik, skelettanimation, bedömning, grupp och sparande |
| `npm run build:web` | Typkontrollera, bygg `dist/` och kontrollera sökvägar för GitHub Pages |
| `npm run preview` | Prova webbbygget på [localhost](http://127.0.0.1:4173/stable/) |
| `npm run build` | Bygg webbversionen och skapa även en fristående `Lindängen.html` som kan öppnas utan nät |
| `npm run test:game` | Spela igenom den fristående filen i lokalt installerade Chrome via Playwright |
| `npm run test:touch` | Kontrollera pekstyrning, skärmstorlekar, rotation och hela ridpass i Chrome |
| `npm run test:touch -- webkit` | Kör pektestet med WebKit efter `npx playwright install webkit` |
| `npm run film` | Spela in sju klipp från den fristående filen till MP4 med Chrome och FFmpeg |

Sätt `GAME_URL` för att testa en server i stället för den fristående filen, till exempel `GAME_URL=http://127.0.0.1:4173/stable/ npm run test:game -- webkit`. Efter en push till `main` kör [GitHub Actions](.github/workflows/pages.yml) testerna och publicerar innehållet i `dist/` på GitHub Pages.

`src/sim` innehåller ridvägar och simulering i steg om 1/120 sekund. `src/art` animerar häst, ryttare och utrustning. `src/view` ritar ridhus, ljus, hinder och kameror. `src/ui` sköter menyer och kontroller. `src/audio` spelar upp ljud i takt med hovarna.

Se [material och källor](docs/kallor.md), [licenstexter](docs/licenser.txt) och [menybilder med bildinstruktioner](docs/menybilder.md).
