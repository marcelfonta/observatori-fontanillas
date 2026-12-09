# Integració del radar europeu EUMETNET OPERA

## Migració ORD — 9 de desembre de 2026

Météo-France ha avisat el projecte (cas `T#169758`) que l'API **RadarOpera**
s'aturarà durant el segon trimestre de 2027. Els permisos i la configuració
actuals **no** es traspassaran automàticament a la nova API **ORD** d'EUMETNET.
RadarOpera continua documentada més avall com a contracte històric, però no és
el destí de cap integració nova. El visor públic actual no consulta RadarOpera
ni ORD i, per tant, aquest canvi no li provoca cap tall.

L'[API ORD oficial](https://eumetnet.github.io/openradardata-documentation/1-ORD-API-overview/)
utilitza ara `https://api.meteogate.eu/eu-eumetnet-weather-radar`. El catàleg
de [productes i exemples](https://eumetnet.github.io/openradardata-documentation/2-ORD-API-discovering-and-accessing-data/)
identifica el compost europeu com `0-20010-0-OPERA`: reflectivitat `DBZH`,
intensitat `RATE` i acumulació horària `ACRR`, amb fitxers ODIM HDF5 o GeoTIFF.
La consulta de metadades no és una imatge preparada per mostrar al mapa. La
licència dels **compostos OPERA** és CC BY 4.0, amb atribució a EUMETNET; les
dades de radars individuals poden tenir excepcions de llicència.

El 09/12 s'ha fet una consulta anònima, petita i només de metadades del compost
`DBZH` entre les 17:00 i les 17:30 UTC: HTTP 200, sis instants a intervals de
5 minuts i enllaços ODIM. La mateixa consulta amb `format=GeoTIFF` ha retornat
HTTP 200 i enllaços GeoTIFF. La sonda reproduïble no descarrega fitxers ni
mostra les seves URL:

Les consultes equivalents de `RATE` i `ACRR` en GeoTIFF també han retornat
HTTP 200, amb tres instants cadascuna a la mateixa finestra. Això acredita
l'accés a les metadades, però encara no la qualitat visual ni la cobertura
útil de les imatges.

```sh
node scripts/ord-metadata-probe.mjs 2026-12-09T17:00:00Z DBZH GeoTIFF
```

La documentació oficial indica que des del 08/12 s'utilitzen nous endpoints,
després d'una incidència d'infraestructura; l'arxiu dels compostos està restaurat,
però l'arxiu de radars individuals encara s'està recuperant. ORD permet una
prova anònima amb límits baixos; l'ús estable requereix revisar la clau pròpia
de MeteoGate i els límits aplicables. No reutilitzar la credencial RadarOpera.

**Següent pas tècnic:** comprovar amb mostres reals `DBZH`, `RATE` i `ACRR`,
frescor, cobertura de Catalunya, georeferència, transparència i escala de colors
del GeoTIFF. Preparar després un adaptador o proxy acotat amb memòria cau i
fallback a les fonts actuals. No activar cap capa pública fins que aquestes
proves i la previsualització siguin correctes. Rollback: retirar l'adaptador;
el visor existent no s'ha alterat.

## Estat verificat

**Aclariment del 2 de novembre de 2026 (cas T#169758):** Météo-France ha
confirmat que la producció Odyssey va acabar el gener de 2025 i que el sistema
successor és Cirrus/Nimbus. No s'ha de consultar l'arxiu Odyssey per a períodes
posteriors al 31/01/2025. Els errors 401/403 de la prova feta amb Odyssey no
permeten concloure si la subscripció dona accés als productes actuals.

El 22 d’octubre de 2026, Météo-France va confirmar l’activació del cas
`T#169758` per a l’usuari del projecte. La sessió autenticada del portal permet
obrir **Utiliser**, consultar la consola i descarregar l’especificació OpenAPI
oficial. Les credencials temporals utilitzades en les proves privades no s’han
incorporat al repositori ni als informes.

La llicència comunicada al projecte és **CC-BY-4.0**. El portal precisa que
l’ús gratuït requereix autorització d’EUMETNET i està destinat a finalitats
pedagògiques i de recerca; altres usos, inclòs el comercial, es regeixen per
les condicions ECOMET. Aquestes eren les condicions exposades pel portal
**RadarOpera**; l'accés ORD actual es regeix per la seva pròpia documentació i
metadades de llicència. Abans d’ampliar l’ús cal revisar aquestes condicions.

## Contracte oficial RadarOpera

- Producte del portal: `RadarOpera`, consola `v1.0` i OpenAPI `1.3`.
- URL base: `https://partner-api.meteofrance.fr/partner/radar/opera/1.0`.
- Autenticació disponible a la consola: **OAuth2** o **API Key**.
- L’OpenAPI declara OAuth2 implícit amb autorització a
  `https://partner-api.meteofrance.fr/authorize` i accés de tipus
  `Application & Application User`.
- El token generat des de la consola té una validesa indicada d’**1 hora**.
- Els errors previstos inclouen `401`, `403`, `404`, `429`, `499`, `500`,
  `502`, `503` i `504`.

| Recurs | Contingut | Límit oficial |
| --- | --- | ---: |
| `GET /archive/odyssey` | Catàleg JSON, filtrable per país, identificador i data | 10.000/min |
| `GET /archive/odyssey/single/{country}/{id}/{date}` | TAR diari d’un radar | 60/min |
| `GET /archive/odyssey/composite/{product}/{date}` | TAR diari HDF5 o BUFR | 60/min |
| `GET /archive/cirrus/composite/{product}/{date}` | TAR de 12 hores, HDF5 | 60/min |
| `GET /archive/nimbus/composite/{product}/{date}` | TAR diari, HDF5 | 60/min |
| `GET /realtime/cirrus/composite/{product}/{date}` | Compost HDF5 de temps real | 6.000/min |
| `GET /realtime/nimbus/composite/{product}/{date}` | Compost HDF5 de temps real | 6.000/min |

### Productes, resolució i retenció

- **Cirrus**: `REFLECTIVITY`, resolució espacial d’1 km × 1 km i pas de 5
  minuts. El temps real conserva els darrers **5 dies**. L’arxiu Cirrus es
  descarrega en blocs de 12 hores: una hora entre 00 i 11 selecciona 00:00–11:55
  i una hora entre 12 i 23 selecciona 12:00–23:55.
- **Nimbus**: `RAINFALL_RATE` i `RAINFALL_ACCUMULATION`, resolució espacial de
  2 km × 2 km i pas de 15 minuts. El temps real conserva els darrers **5 dies**.
  El portal adverteix que Nimbus és preoperacional i no disposa de fitxa de
  producte.
- **Odyssey**: producte històric sense dades noves després del gener de 2025.
  El catàleg declara `REFLECTIVITY`, `RAINFALL_RATE` i
  `RAINFALL_ACCUMULATION`; els compostos es poden obtenir en HDF5 o BUFR.
- Les dates de temps real segueixen `YYYY-MM-DDTHHMMSSZ`; els arxius diaris,
  `YYYY-MM-DD`.

Météo-France avisa que les descàrregues més grans de radars individuals poden
fallar. En aquest cas cal comunicar a `vd@meteo.fr` el radar i el període. Això
obliga a tractar l’arxiu com un servei recuperable, no com una dependència
síncrona del visor.

## Política de seguretat del projecte

- La credencial s’ha de guardar exclusivament com a **secret de Cloudflare**.
- El navegador no pot rebre ni el token, ni l’API key, ni la URL autenticada.
- El Worker ha d’exposar una llista tancada de productes i instants, validar
  formats i dates i aplicar límits molt inferiors als del proveïdor.
- No s’han d’escriure credencials, capçaleres d’autorització ni URLs signades en
  registres, analítica o missatges d’error.
- La generació i renovació de tokens es validarà en una prova privada abans de
  crear el proxy públic.

## Següent paquet: prova privada del catàleg

La prova següent ha de ser petita i no destructiva: consultar un recurs
Cirrus/Nimbus recent i verificar per separat el temps real i l'arxiu. Odyssey
només és apropiat per a dates fins al 31/01/2025. Cal
registrar només metadades no sensibles: cobertura, productes, mida, temps de
resposta, antiguitat, valors absents i capçaleres de memòria cau. No es
publicarà cap capa fins que aquesta prova confirmi el comportament real.

### Resultat de la primera prova privada — 22 d’octubre de 2026

El tauler mostra **Données radar composites et individuelles Opera**, estat
**En cours**, límit de 1.000 peticions/minut i final de subscripció el 5
d’octubre de 2031. Tot i això, la passarel·la no accepta encara la subscripció:

- OAuth2: HTTP `401`, codi `900909`, subscripció de l’API inactiva.
- API key temporal: HTTP `403`, codi `900908`, recurs prohibit.

La resposta posterior de Météo-France explica que Odyssey no té dades noves
des del gener de 2025. Cal comprovar Cirrus/Nimbus abans d'atribuir aquests
errors a l'activació de la subscripció. No s’ha intentat descarregar cap HDF5
després d’aquests errors. La
sonda reproduïble `scripts/opera-private-probe.mjs` només emet estat HTTP,
latència, tipus de contingut i un resum del catàleg; mai imprimeix la
credencial. Exemples d’ús privat:

```sh
OPERA_ACCESS_TOKEN='…' OPERA_AUTH_MODE=oauth2 node scripts/opera-private-probe.mjs
OPERA_ACCESS_TOKEN='…' OPERA_AUTH_MODE=apikey node scripts/opera-private-probe.mjs
```

La validació del producte Cirrus/Nimbus real continuarà pendent fins que la
prova privada en confirmi l'accés i el contingut.
