# Lindängen · Material och källor

## Ridhus och ridpass

De tre privata filmerna användes som visuella referenser för ridhusets proportioner, trästomme, fönsterrader, ljusarmaturer, vit sarg, läktarvy, grupplektion och låga gulblå hinder. Spelets ridhus är modellerade från grunden. Lindängens mått är uppskattade. För [Österäng och de sju ridskoleponnyerna](vendelso.md) används även uppgifter från Österhaninge Ridsällskap och Vendelsö Ridskola. Inga bildrutor, personer eller ljud från filmerna har lagts in i spelet.

Hovarnas isättningar, ryttarens sits, hästens balans, tyglar och språng styrs med egen kod. Som stöd för gångarter och rytm användes [Svenska Ridsportförbundets hästkunskap](https://kunskapsarenan.se/ridsport/hastkunskap/hasten) och [en studie om huvudets, mankens och bäckenets rörelse i förhållande till hovarnas isättningar](https://www.mdpi.com/2076-2615/12/21/3053).

Lilla ridhusets bokstäver följer [en kort dressyrbana på 20 × 40 meter](https://www.yourhorse.co.uk/horse-riding-training/dressage-arena/). Ridvägar, hjälpsystem och poängsättning är utformade för spelet. De återger inga officiella tävlingsprogram.

## Modeller, material och ljud

Följande resurser är publicerade under [CC0](https://creativecommons.org/publicdomain/zero/1.0/). Sidornas länkar går till originalen. Bearbetade filer som används av spelet finns i projektets `assets`.

| Resurs | Användning i spelet |
| --- | --- |
| [Grab3D · Arabian Horse](https://grab3d.com/models/animals/arabian-horse/) | Grundmodell och textur för Dimma. Geometrin har förenklats. Hästen har fått ett nytt rörelsesystem med fyra separata benkedjor, rörlig hals, öron och svans. De andra hästarnas teckning och färger skapas i koden. |
| [Mint · Equestrian Rider Character](https://mint.gg/free-3d-models/equestrian-rider-character) | Grundmodell för ryttaren. Modellen är anpassad för sadeln och har fått ett rörligt skelett, grepp om tyglarna och hästsvans. |
| [Poly Haven · Wooden Planks](https://polyhaven.com/a/wooden_planks) | Trästruktur i ridhuset. |
| [Poly Haven · Playground Sand](https://polyhaven.com/a/playground_sand) | Sandens färg och ytstruktur. |
| [Poly Haven · Lilienstein](https://polyhaven.com/a/lilienstein) | Omgivningen utanför fönstren. [Poly Havens licens](https://polyhaven.com/license) gäller materialet. |
| [Poly Haven · Forrest Ground 01](https://polyhaven.com/a/forrest_ground_01), [Dirt Floor](https://polyhaven.com/a/dirt_floor) och [Stony Dirt Path](https://polyhaven.com/a/stony_dirt_path) | Skogsbotten, jord och stig, blandade efter avstånd till ridvägen. |
| [Poly Haven · Pine Bark](https://polyhaven.com/a/pine_bark) och [Mossy Rock](https://polyhaven.com/a/mossy_rock) | Bark på tall och gran samt mossiga stenar. |
| [Poly Haven · Fir Tree 01](https://polyhaven.com/a/fir_tree_01), [Tree Small 02](https://polyhaven.com/a/tree_small_02), [Fern 02](https://polyhaven.com/a/fern_02) och [Grass Medium 01](https://polyhaven.com/a/grass_medium_01) | Texturer och alfamasker för kvistar, blad och låg växtlighet. Grenarna, träden och terrängen byggs i spelets egen kod. |
| [BigSoundBank · Senonches Forest, France](https://bigsoundbank.com/senonches-forest-france-s1439.html) av Joseph SARDIN | Ett kort stereoutdrag med fågelsång och vind spelas i slinga under uteritten. |
| [BigSoundBank · Horse Trotting](https://bigsoundbank.com/horse-trotting-s0610.html) av Joseph SARDIN | Åtta korta steg ur en studioljudläggning spelas i takt med hovarna. |
| [BigSoundBank · Breath of a horse #2](https://bigsoundbank.com/breath-of-a-horse-2-s0286.html) av DenisChardonnet | Hästens frustning. |

Sadel, schabrak, träns, tyglar, hinder och dekorationer skapas i koden. Ridhuset med dagsljus och kvällsljus har beräknats i Blender Cycles. Stallet är en egen 3D-miljö. Porträtten i hästvalet återger spelets modeller. De fem [menybilderna](menybilder.md) är genererade med imagegen. Under själva ritten visas en 3D-scen i realtid. Med `npm run film` kan du spela in sju klipp från spelet, inklusive ett språng i långsam uppspelning.

## Uterittens material

Skogsstigen, Sjöslingan och Långritten är påhittade. De är inte kartor för verkliga uteritter vid Vendelsö. Spelet placerar skog, skyltar och utsiktspunkter på samma plats i varje repris. Materialen i `assets/woods` och ljudet i `assets/sound/skog.mp3` laddas först när de behövs.

WebP-filerna ingår i projektet. För att packa om texturerna kör du `node scripts/woods.mjs sökväg` med Chrome och `cwebp` installerade. Lägg Poly Havens 1K-bilder i katalogen som JPG. Döp om dem till `pine_bark.jpg`, `mossy_rock.jpg`, `forrest_ground_01.jpg`, `dirt_floor.jpg`, `stony_dirt_path.jpg`, `fir_tree_01_twig_diff.jpg`, `tree_small_02_leaves_diff.jpg`, `fern_02.jpg` och `grass_medium_01.jpg`. De fyra sista behöver var sin motsvarande mask med slutet `_alpha.jpg` i stället för `_diff.jpg` eller `.jpg`.

## Programvara

Licenstexterna för Three.js, meshoptimizer, Lucide, Feather, Newsreader och Manrope finns i [licenser.txt](licenser.txt) och i spelet under **Inställningar → Om Lindängen och licenser**. Uppdatera texterna efter ändrade beroenden med `node scripts/notices.mjs`.

## Bygg om ridhuset

De färdiga filerna ingår i projektet. För att ändra byggnaden behövs Python 3.11 med Blender-modulen `bpy` 4.5, `cwebp` och de vanliga npm-beroendena. Kör från projektroten. Använd samma geometri och upplösning för båda ljussättningarna så att texturkoordinaterna stämmer.

```sh
python3.11 scripts/bake_hall.py
sh scripts/pack-hall.sh
LIGHTING=evening HALL_OUTPUT=/tmp/lindangen-evening python3.11 scripts/bake_hall.py
LIGHTING=evening HALL_OUTPUT=/tmp/lindangen-evening sh scripts/pack-hall.sh
npm run build
```
