# Mapa multimodel del Baix Montseny

En apropar el mapa, una finestra de 9 × 9 mostres segueix el centre de la vista. A partir del zoom 10 s’utilitza la quadrícula ARPEGE (0,1°) i a partir del 12 la d’AROME HD (0,01°), llevat de la vista individual ARPEGE. Cada model conserva la seva resolució. Els acumulats d’1, 3, 6, 12 i 24 hores acaben a l’hora del fotograma. Es calculen sobre sèries completes abans d’agrupar per famílies. La neu s’expressa en cm i la precipitació total en mm d’equivalent líquid.

A Coincidència, els contorns de 0,2 mm/h identifiquen el límit de precipitació previst per cada família. L’arribada compara la primera hora humida en dotze hores consecutives. Les capes sinòptiques segueixen el model individual, amb una referència explícita quan el mapa combina models. Al punt de Sant Celoni es pot comparar la temperatura de l’estació amb la previsió vàlida per a la mateixa hora, amb les dues hores visibles.

La portada obre el consens multimodel. També permet consultar ARPEGE regional, la comparació mostrejada i la coincidència per famílies en la mateixa hora. Els mapes WMS EPSG:4326 es reprojecten al mapa base. Per al consens, la vista local ocupa una pantalla. Mostra 49 coordenades a la graella regional de set per set o 25 a la graella del Baix Montseny de cinc per cinc, amb la mediana per família o una de les vuit sortides seleccionada. Les consultes demanen les quatre variables en UTC i la interfície mostra l’hora d’Europa/Madrid. El reproductor avança entre l’hora inicial i +24 h amb les mateixes sèries. El mapa acoloreix exclusivament el rectangle mostrejat. Temperatura, precipitació, vent i nuvolositat utilitzen interpolació bilineal visual entre quatre mostres vàlides. Les etiquetes de població segueixen el camp i la unitat seleccionats. Els detalls puntuals conserven el valor consultat. Un guió indica absència de dades.

El radar, el mapa natiu AROME, els meteogrames i la verificació retrospectiva es consulten a `analisi.html`. El projecte Pages publica només el directori `visor/`. Per tornar a la portada anterior es pot restaurar el desplegament anterior del visor.



- Radar RainViewer: fotogrames observats.
- Météo-France AROME: imatges oficials via Worker, amb temps vàlid i variable seleccionada.
- Els productes ACA es consulten al web de l’Observatori.
- Open-Meteo: comparació puntual Best Match, ECMWF IFS, GFS, ICON, AROME HD, ARPEGE Europa, GEM global i UKMO global. Les dades són prediccions consultades per coordenada i **la mateixa hora vàlida**. AROME HD i ARPEGE tenen abast més curt; si una sortida no cobreix l’hora, es mostra com a no disponible. Font i condicions: [Open-Meteo](https://open-meteo.com/en/terms). Les dades UKMO i els productes que en deriven estan subjectes a [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- El consens és la mediana i l’interval mínim–màxim de les famílies de models disponibles per temperatura, pluja, vent i núvols. La pluja també mostra quantes famílies preveuen almenys 0,2 mm en aquella hora. Best Match queda fora del càlcul perquè la selecció automàtica pot duplicar un model de la llista; AROME i ARPEGE representen una sola família Météo-France (es prefereix AROME HD si té dada). Les famílies no són estadísticament independents. L’acord **no és una probabilitat d’encert, un interval estadístic de confiança ni un avís**. No es calcula cap camp espacial de consens.
- Estació Fontanillas: lectura local via `widget-observation`. Si té més de 30 minuts, s’etiqueta com a no recent.

No hi ha avisos oficials, predicció de tempestes ni índex de risc derivat en aquesta primera versió. Les fallades de font es mostren com a absència de dades, mai com a zero. Mapa base: OpenStreetMap.

La cortina compara les dues imatges regionals de Météo-France. L’hora escrita sobre el mapa correspon al fotograma visible. En avançar el temps, les dues imatges noves es carreguen abans de substituir les anteriors. Si una font falla, el visor retira la parella i permet reintentar.

En la cortina regional, la temperatura prové exclusivament del camp horari temperature_2m dels models AROME HD i ARPEGE Europa via Open-Meteo. La graella mostrejada i interpolada té la mateixa escala en °C als dos costats. Les altres variables també obren el ràster mostrejat i permeten activar les imatges WMS originals.

## Lectura del mapa i comprovacions del paquet

El color mostra el camp del model o la mediana per família. En precipitació, el rombe marca quantitats positives en una minoria amb mediana zero. El detall puntual indica la distància a la mostra i el valor interpolat. Els colors del radar segueixen l’escala Universal Blue en dBZ de RainViewer i l’hora només canvia quan la imatge es pot mostrar.

Al mòbil, «Eines del mapa» obre els selectors de model, acumulació, capes, cerca, enllaços i velocitat. Les fletxes recorren la graella des del teclat i Retorn obre el punt. Els dos models del meteograma comparteixen eix amb el consens. Els preferits es desen al navegador.

La suite del visor comprova registres duplicats, camps buits, traces, extrems tèrmics, la pluja minoritària, navegació, pressió i l’espai lliure a 360 × 640. La prova pública comprova també la ruta Anàlisi del desplegament Pages.

El perfil vertical puntual consulta GFS global a l’hora seleccionada i exclou nivells sota la superfície del model. La isoterma de 0 °C és l’altitud de congelació. La verificació horària ofereix MAE de temperatura i Brier d’ocurrència de pluja davant la persistència en casos comuns. El resum prospectiu consulta l’arxiu diari de Fonta i n’indica el període i la mostra. Aquests diagnòstics no modifiquen els pesos del consens.

La memòria cau de graelles és privada del navegador, limitada a 16 respostes de menys de 2 MB i 12 minuts, per URL de font, finestra i hora base. El visor conserva fins a 18 ràsters per graella en memòria. El radar utilitza el paletatge documentat a https://www.rainviewer.com/api/color-schemes.html.

L'arxiu horari del visor desa com a màxim una emissió diària explícita per navegador a IndexedDB. Conserva per model les dades puntuals de Sant Celoni a +6, +12 i +24 h respecte de la següent hora UTC, la recepció i l’instant de congelació. En reobrir-lo es verifiquen els terminis vençuts amb les lectures dels últims cinc dies, sense substituir observacions ja acceptades. Les setmanes reservades es fixen per calendari des de dilluns 5 de gener de 2026, una de cada quatre. El denominador és el nombre d’emissions del subconjunt; els resultats només inclouen casos amb observació, persistència i dues famílies vàlides. L’arxiu és de la consulta puntual, no dels píxels interpolats, i és independent de l’arxiu diari Fonta del portal.
