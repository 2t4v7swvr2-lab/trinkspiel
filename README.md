# Deckel

Trinkspiel als Web-App: Getränk fotografieren, Sorte wählen, Punkte bekommen, gemeinsame Rangliste.
Freunde öffnen den Einladungslink auf iPhone oder Android und tippen nur ihren Namen ein.

- `index.html`, `style.css`, `app.js`: die App, ohne Build-Schritt, läuft auf GitHub Pages
- `config.js`: Adresse und öffentlicher Schlüssel des Supabase-Projekts
- `woerter.js`: Wörter und Hinweise für das Spiel „Finde den Lügner“ (Tab „Spiele“), dieselbe Liste steht in `update-luegner.sql`
- Spiel „Finde den Lügner“: an einem Handy ohne Server oder jeder am eigenen Handy über die Datenbank (`update-luegner.sql`, auch in `schema.sql`)
- `luegner-*.webp`: 3D-Bilder zu „Finde den Lügner“ (Schreibtisch, Akte, Vorhang, Pinnwand und so weiter)
- Spiel „Busfahrer“ (Tab „Spiele“): jeder am eigenen Handy, Ablauf in der Datenbank (`update-bus.sql`, auch in `schema.sql`)
- Spiel „Picolo“ (Tab „Spiele“): Karten in `karten.js`, eine Person liest vor (ohne Server) oder jeder am eigenen Handy über die Datenbank (`update-karten.sql`, auch in `schema.sql`). Neue Karten brauchen keine Änderung an der Datenbank.
- Spiel „Pferderennen“ (Tab „Spiele“): an einem Handy ohne Server oder jeder am eigenen Handy über die Datenbank (`update-pferde.sql`, auch in `schema.sql`). Regeln und Zeiten stehen doppelt: `raceOf()` in `app.js` und `horse_race` in der Datenbank müssen gleich bleiben.
- Spiel „Würfelspiel“ (Tab „Spiele“): an einem Handy ohne Server oder jeder am eigenen Handy über die Datenbank (`update-wuerfel.sql`, auch in `schema.sql`). Beide Modi zeigen denselben Tisch (`wShow()` in `app.js`). Zählt nicht für Rangliste und Meilensteine.
- Spiel „Bieramide“ (Tab „Spiele“): jeder am eigenen Handy, Ablauf in der Datenbank (`update-bieramide.sql`, auch in `schema.sql`). Die Reihen stehen doppelt: `PYROW` in `app.js` und `pyra_row` in der Datenbank. Zählt nicht für Rangliste und Meilensteine.
- Spiel „Flipper“ (Tab „Spiele“): allein am eigenen Handy, `flipper.js` und `flipper.css`. Die Datenbank merkt sich nur den höchsten Score jeder Person (`update-flipper.sql`, auch in `schema.sql`). Zählt nicht für Rangliste und Meilensteine.
- Spiel „Glücksrad“ (Tab „Spiele“): an einem Handy ohne Server, `rad.js`, Aussehen in `plus.css`, Bilder `rad-*.webp`. Zählt nicht für Rangliste und Meilensteine
- Spiele-Rangliste (Tab „Rangliste“, Umschalter „Spiele“): Siege und Titel zählt die Datenbank mit Triggern (`update-siege.sql`, auch in `schema.sql`), Partien an einem Handy meldet die App nach dem Auflösen
- Admin eines Spiels (jeder am eigenen Handy): wer als Erstes in der Lobby ist, danach der Nächste. Nur er startet und macht weiter, ab 3 Minuten Stillstand dürfen andere aushelfen (`AWAY` in `app.js`). Die Datenbank lässt das Aushelfen schon früher zu, die Grenze setzt die App. Tom kann jedes Spiel beenden.
- Meilensteine und Abzeichen (Profil): Stufen und Zeichnungen in `abzeichen.js`, gezählt in der Datenbank (`update-meilensteine.sql`, auch in `schema.sql`)
- Eigene Fehler korrigieren: Jeder kann sein letztes Foto 10 Minuten lang selbst löschen oder die Sorte ändern (`update-korrigieren.sql`, auch in `schema.sql`). Die Frist steht doppelt: `FIX` in `app.js` und `fixable` in der Datenbank.
- Happy Hour: Tom schaltet sie über die Glocke ein, eine Stunde lang zählt ein Getränk doppelt. Zeitpunkt, Getränk und Punkte bestimmt die Datenbank (`update-happy.sql`, auch in `schema.sql`). `drinks.mal` merkt sich, welche Einträge doppelt zählen. Die `version` aus `deckel_state` ist `groups.version * 10` plus Zustand der Happy Hour.
- Kasten Bier (`kasten.css`, `kasten.webp`): Jedes neue Bild gewinnt mit 1 zu 100.000 einen Kasten Bier. Das Los zieht die Datenbank (`kasten_los()` in `update-kasten.sql`, auch in `schema.sql`), auch für Wasser, ein erneutes Senden zieht nicht noch einmal. Der Gewinner sieht das große Fenster, alle anderen sieben Tage lang eine Nachricht über der Rangliste, die jeder für sich wegtippen kann (je Handy gemerkt, `deckel-kasten-weg`). Löscht Tom den Eintrag, verfällt der Gewinn.
- Silvester-Special (`silvester.js`, `silvester.css`): vom 31.12.2026, 18 Uhr, bis 1.1.2027, 6 Uhr, goldenes Aussehen, Countdown, Feuerwerk und Abzeichen. Bilder: `ballon-*.webp`, `podest-silvester-*.webp`, `hintergrund-silvester.webp`. Das Abzeichen zählt die Datenbank (`update-silvester.sql`, auch in `schema.sql`), in der Nacht erkennt es die App auch selbst. Außerhalb dieser Zeit ist nichts davon zu sehen.
- Team-Abend (`team.js`, `team.css`): 2 bis 6 ausgeloste Teams bis 6 Uhr morgens, Knopf ganz unten in der Rangliste, Anzeige oben. Die Datenbank lost aus und zählt aus Getränken und Spielsiegen (`update-team.sql`, auch in `schema.sql`), ein Sieg zählt 3 Punkte (`win` in `team_view`). Bilder kommen von Picolo und Pferderennen, `team-deckel-*.webp` sind umgefärbte Picolo-Deckel.
- Fotos ohne Empfang (Abschnitt in `app.js`, `netz.css`): Jedes Foto liegt bis zur Bestätigung im Cache `warten` auf dem Handy und wird nachgereicht, solange die App offen ist. Es zählt zur Zeit des Eintragens, auch für Happy Hour und Team-Abend (`deckel_drink_spaeter` in `update-netz.sql`, auch in `schema.sql`), `drinks.angekommen` hält die Ankunft. Der letzte Stand der Runde liegt in `localStorage` (`deckel-stand`), damit die Rangliste sofort erscheint.
- `sw.js`: Service Worker, damit die App auch ohne Netz startet. Dateien mit `?v=` kommen aus dem Speicher und werden nie neu geprüft, also **ohne neue Nummer sieht niemand eine Änderung**. Dateien ohne `?v=` werden höchstens einmal am Tag geprüft.
- Neuigkeiten (`news.js`, `news.css`): Seite im eigenen Profil. **Jede Neuerung oder Änderung, die man in der App merkt, bekommt oben in `NEWS` einen Eintrag** mit kurzem Titel, ein bis zwei Sätzen und möglichst einem Bild (`neu-*.webp`, 720 x 480, nur mit erfundenen Leuten). Danach `?v=` von `news.js` erhöhen. Was ein Handy schon gesehen hat, merkt es sich an der Kennung des Eintrags.
- Streaks (Tage hintereinander mit Getränk, ohne Wasser, Tag wechselt um 6 Uhr): im Profil und als Flamme am Profilbild, in der Rangliste die laufende, im Profil die beste (`kopf()` in `app.js`), in Spielen ausgeblendet, gezählt in `deckel_state` (`update-streak.sql`, auch in `schema.sql`). Ohne das Update rechnet die App aus den letzten 200 Einträgen.
- Punkte eines einzelnen Fotos: Tom ändert sie von 0 bis 999.999.999 (`deckel_entry`, `update-punkte.sql`, auch in `schema.sql`), Sorten bleiben bei 0 bis 99. Lange Zahlen macht `lang()` in `app.js` kleiner.
- Getränkeliste: feste Sorten in `KINDS` (`app.js`) und `default_points()`, Namen und eigene Sorten je Runde in `groups.extra`. Tom benennt um und entfernt (`update-getraenke.sql`, auch in `schema.sql`). „Mische“ heißt intern `longdrink`.
- Abfragen: Alle 5 Sekunden holt `sync()` in `app.js` alles mit einer Anfrage (`deckel_poll` in `update-tempo.sql`, auch in `schema.sql`), nur ein offenes Spiel fragt zusätzlich selbst. Ein neues Spiel gehört in `deckel_poll`, `abruf()` und `verteilen()`. Fehlt `deckel_poll`, fragt die App einzeln. Schnelle Zeitgeber mit `beiOffen()` anlegen, dann ruhen sie bei geschlossenem Fenster.
- `plus.js` und `plus.css`: Rückblick am Morgen danach, Filter der Fotowand, Statistik (`deckel_stats` in `update-statistik.sql`, auch in `schema.sql`), Schnellwahl, Wasser-Hinweis und Einführung
- `qr.js`: malt den QR-Code zum Einladen, ohne fremde Bibliothek
- `toene.js`: Geräusche der Spiele, auf dem Handy erzeugt (Web Audio), ohne Dateien. Ausschalten mit dem Lautsprecher im Spiel
- `hintergrund-*.webp`: Hintergründe je nach Uhrzeit (Tag 6 bis 18, Abend 18 bis 22, Nacht 22 bis 6 Uhr)
- `pferde-*.webp`: gerenderte Bilder fürs Pferderennen (Pferde, 8 Galoppbilder je Pferd, Rennbahn, Kranz, Chips). `pferde-bahn.webp` und die Maße `--u` in `spiele.css` gehören zusammen
- `wuerfel-*.webp`: gerenderte Bilder fürs Würfelspiel. `wuerfel-voll.webp` liegt deckungsgleich auf `wuerfel-leer.webp`, die Lage der Gläser steht in `GLAS` (`app.js`)
- `bieramide-*.webp`: gerenderte Bilder für Bieramide. `-voll` liegt deckungsgleich auf `-leer`, die Lage der Stufen steht in `pyLow`, `pyHalf` und `pyBack` (`app.js`)
- `flipper-*.webp`: gerenderte Bilder für den Flipper. `flipper-lampen.webp` und `flipper-oben.webp` liegen deckungsgleich auf `flipper-tisch.webp`, alle Maße stehen in `TISCH` (`flipper.js`). Beim Austauschen auch das `?v=` hinter den Bildnamen in `flipper.js` erhöhen
- `glas.css`: Glas-Look der Knöpfe, wird nach den anderen Stilen geladen
- `spiele.css`, `spielbilder.js`, `bild-*.svg`: Aussehen, Zeichnungen und Hintergründe der sechs Spiele. Welche Kulisse gilt, steht in `data-scene` am Blatt.
- `schrift-special-elite.woff2`, `schrift-overpass.woff2`, `schrift-doto.woff2`: Schreibmaschine, Verkehrsschild und Busanzeige in den Spielen (freie Lizenzen in den `…-LIZENZ.txt` daneben)
- `schrift-caveat.woff2`: Handschrift auf den Polaroids (Caveat, freie Lizenz in `schrift-caveat-LIZENZ.txt`)
- `schema.sql`: Datenbank, einmal in Supabase ausführen

Die Tabellen sind von außen nicht erreichbar. Die App ruft nur die Funktionen `deckel_*` auf, und jede prüft den geheimen Zugang des Spielers.

Bei jeder Änderung an `app.js`, `woerter.js`, `karten.js`, `spielbilder.js`, `abzeichen.js`, `toene.js`, `flipper.js`, `flipper.css`, `spiele.css`, `glas.css`, `silvester.js`, `silvester.css`, `kasten.css`, `netz.css`, `team.js`, `team.css`, `news.js`, `news.css` oder `style.css` die Nummer `?v=` in `index.html` erhöhen, dann laden alle Handys die neue Version beim nächsten Öffnen.
