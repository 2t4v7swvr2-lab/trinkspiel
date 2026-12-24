# Deckel

Trinkspiel als Web-App: Getränk fotografieren, Sorte wählen, Punkte bekommen, gemeinsame Rangliste.
Freunde öffnen den Einladungslink auf iPhone oder Android und tippen nur ihren Namen ein.

- `index.html`, `style.css`, `app.js`: die App, ohne Build-Schritt, läuft auf GitHub Pages
- `config.js`: Adresse und öffentlicher Schlüssel des Supabase-Projekts
- `schema.sql`: Datenbank, einmal in Supabase ausführen
- `lilita.woff2`: Schrift Lilita One, SIL Open Font License 1.1

Die Tabellen sind von außen nicht erreichbar. Die App ruft nur die Funktionen `deckel_*` auf, und jede prüft den geheimen Zugang des Spielers.

Bei jeder Änderung an `app.js` oder `style.css` die Nummer `?v=` in `index.html` erhöhen, dann laden alle Handys die neue Version beim nächsten Öffnen.
