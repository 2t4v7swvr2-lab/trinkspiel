'use strict';
// Neuigkeiten im Profil: jede Neuerung oder Änderung der App bekommt hier einen Eintrag. Neue Einträge kommen ganz oben hin.
// [Kennung, Tag, 'neu' oder 'anders', kurzer Titel, ein bis zwei Sätze, Bild (3:2, darf fehlen), sichtbar ab (darf fehlen)]
// Die Kennung nie ändern und nie zweimal vergeben: daran merkt sich jedes Handy, was es schon gesehen hat.
const NEWS = [
  ['breit', '2027-01-02', 'neu', 'Deckel auf Tablet und Computer', 'Auf großen Bildschirmen nutzt die App jetzt den ganzen Platz: Treppchen neben der Liste, mehr Fotos nebeneinander und das Menü oben.', 'neu-breit.webp'],
  ['feinschliff', '2027-01-02', 'anders', 'Feinschliff überall', 'Schriften, Farben und Abstände passen jetzt überall zusammen. Die App startet schneller und zeigt dir, wenn sie noch lädt.', 'neu-feinschliff.webp'],
  ['pferd-felder', '2027-01-02', 'anders', 'Pferderennen zählt mit', 'Rechts neben der Bahn siehst du jetzt nach jeder Karte, wie viele Felder deinem Pferd noch fehlen.', 'plakat-pferd.webp'],
  ['fotowand-alle', '2027-01-02', 'anders', 'Alle Fotos wieder da', 'Die Fotowand zeigte nur die letzten 200 Fotos. Jetzt scrollst du einfach weiter und siehst alle aus den letzten 30 Tagen. Auch „Diese Woche“ in der Statistik zählt jetzt richtig.', 'neu-fotowand-alle.webp'],
  ['reagieren', '2027-01-02', 'neu', 'Schneller reagieren', 'Tipp an der Fotowand unten rechts auf ein Foto und such dir eine Reaktion aus, ohne es zu öffnen.', 'neu-reagieren.webp'],
  ['rekorde', '2027-01-02', 'neu', 'Rekorde und sieben Abzeichen', 'In der Spiele-Rangliste siehst du, wer bei Flipper, Bierturm, Barkeeper, Perfekt gezapft und Betrunken nach Hause vorne liegt. Dafür und für Dart gibt es neue Abzeichen.', 'neu-rekorde.webp'],
  ['spiele-klein', '2027-01-02', 'anders', 'Spiele auf einen Blick', 'Die Karten sind kleiner und stehen zu zweit nebeneinander. Was du zuletzt gespielt hast, steht oben.', 'neu-spiele-klein.webp'],
  ['profil-zahlen', '2027-01-02', 'anders', 'Deine Zahlen ganz oben', 'Im Profil stehen Punkte, Getränke und Platz jetzt direkt unter deinem Bild.', 'neu-profil-zahlen.webp'],
  ['heimweg', '2027-01-01', 'neu', 'Neues Spiel: Betrunken nach Hause', 'Torkel in 3D durch die Nacht und weich Laternen, Mülltonnen und Taxis aus. Mit jedem Meter schwankt es mehr. Wer am weitesten kommt, steht in der Rangliste oben.', 'plakat-heimweg.webp'],
  ['bierturm', '2027-01-01', 'neu', 'Neues Spiel: Bierturm', 'Staple Bierkästen mit dem Kran, vom Brauereihof bis ins Weltall. Wer baut den höchsten Turm der Runde, bevor er umkippt?', 'plakat-bierturm.webp'],
  ['happy-nachricht', '2027-01-01', 'neu', 'Nachricht bei Happy Hour', 'Dein Handy meldet sich, sobald eine Happy Hour startet. Schalte es in den Einstellungen unter „Dieses Handy“ ein, am iPhone in der App vom Home-Bildschirm.', 'neu-happy-nachricht.webp'],
  ['zapf', '2027-01-01', 'neu', 'Neues Spiel: Perfekt gezapft', 'Glas schräg halten, zapfen und genau am Strich stoppen. Der Hahn wird mit jedem Glas schneller, und die Rangliste zeigt, wer am besten zapft.', 'plakat-zapf.webp'],
  ['barkeeper', '2027-01-01', 'neu', 'Neues Spiel: Barkeeper', 'Schieb den Gästen das richtige Getränk über die Theke und sammle Trinkgeld. Wer das meiste holt, steht in der Rangliste oben.', 'plakat-barkeeper.webp'],
  ['name', '2027-01-01', 'neu', 'Namen ändern', 'Im Profil kannst du dir jetzt einen neuen Namen geben. Punkte, Fotos und Abzeichen behältst du.', 'neu-name.webp'],
  ['happy-mehrere', '2026-12-31', 'neu', 'Mehrere Happy Hours', 'Jetzt können mehrere Getränke gleichzeitig doppelt zählen. Auf der Rangliste siehst du bei jedem, wie lange es noch läuft.', 'neu-happy-mehrere.webp'],
  ['silvester', '2026-12-31', 'neu', 'Silvester-Special', 'Bis 6 Uhr ist alles golden, mit Countdown bis Mitternacht und Feuerwerk. Wer in dieser Nacht ein Foto einträgt, bekommt ein eigenes Abzeichen.', 'neu-silvester.webp', '2026-12-31T18:00:00+01:00'],
  ['team-nur-getraenke', '2026-12-31', 'anders', 'Team-Abend: Nur Getränke zählen', 'Gewonnene Spiele bringen dem Team keine Punkte mehr. In der Spiele-Rangliste zählen deine Siege wie immer.', 'neu-team.webp'],
  ['picolo-3000', '2026-12-30', 'neu', '3000 neue Karten für Picolo', 'Je 1000 neue Fragen, Abstimmungen und Aufgaben sind im Stapel. Bei Abstimmungen steht der Text auch wieder richtig in der Mitte vom Bierdeckel.', 'neu-picolo-3000.webp'],
  ['team-bester', '2026-12-30', 'anders', 'Chips auch für den Besten', 'Wer am Ende vom Team-Abend die meisten Punkte von allen hat, bekommt sie jetzt immer als Chips fürs Casino, auch wenn das eigene Team verliert.', 'neu-team-bester.webp'],
  ['dartzaehler-rangliste', '2026-12-30', 'anders', 'Dartzähler zählt für die Rangliste', 'Spiele auf der echten Scheibe bringen jetzt auch Siege und Niederlagen in der Dart-Rangliste. Dafür müssen mindestens zwei aus der Runde mitwerfen.', 'neu-dartzaehler.webp'],
  ['nacht-ohne-foto', '2026-12-30', 'anders', 'Rückblick ohne Foto der Nacht', 'Der Rückblick am Morgen kürt kein Foto der Nacht mehr. Sieger, Titel und alle Fotos der Nacht sind weiter da.', 'neu-nacht.webp'],
  ['casino-rahmen', '2026-12-30', 'neu', '20 neue Rahmen im Casino', 'Drache, Krake, Schaumkrone, Donut und viele mehr: Im Shop gibt es jetzt 20 neue Rahmen für dein Profilbild. Alle sehen sie, einige bewegen sich sogar.', 'neu-rahmen.webp'],
  ['team-chips', '2026-12-30', 'neu', 'Chips fürs Siegerteam', 'Gewinnt dein Team den Team-Abend, bekommst du deine eigenen Punkte vom Abend zusätzlich als Chips fürs Casino. In der Rangliste behältst du sie trotzdem.', 'neu-team-chips.webp'],
  ['feedback', '2026-12-30', 'neu', 'Anonymes Feedback', 'Im Profil kannst du jetzt schreiben, was dir an Deckel gefällt oder fehlt. Nur Tom liest es und sieht nicht, von wem es kommt.', 'neu-feedback.webp'],
  ['blackjack-splitten', '2026-12-30', 'anders', 'Blackjack: Splitten und Gleichstand', 'Zwei gleichwertige Startkarten kannst du jetzt auf zwei Stapel mit demselben Einsatz teilen. Bei Gleichstand mit Herrn Maß bekommst du deinen Einsatz zurück.', 'plakat-casino.webp'],
  ['tempo-zwei', '2026-12-30', 'anders', 'Rangliste und Fotowand sind schneller', 'Beide öffnen sich spürbar flotter, auch wenn viele Fotos da sind. Die Fotos brauchen außerdem ein Viertel weniger Platz auf deinem Handy.', 'neu-fotowand.webp'],
  ['gefuehl', '2026-12-30', 'anders', 'Fühlt sich mehr nach App an', 'Fenster gleiten auf und zu und lassen sich herunterziehen. Aus einem Profil wischst du vom linken Rand zurück, wenn Deckel auf deinem Home-Bildschirm liegt.', 'neu-gefuehl.webp'],
  ['casino-wischen', '2026-12-30', 'anders', 'Casino wischt nur noch gerade', 'Der Shop lässt sich nicht mehr zur Seite ziehen und verzieht sich beim Wischen nicht mehr.', 'plakat-casino.webp'],
  ['casino', '2026-12-30', 'neu', 'Neues Spiel: Casino', 'Poker, Roulette, Blackjack und Slots mit 100 Chips im Monat. Im Shop gibt es Hüte, Rahmen, Titel und Streiche, die alle sehen, und für 5.000 Chips einen Kasten Bier.', 'plakat-casino.webp'],
  ['rad-hart', '2026-12-29', 'anders', 'Glücksrad ist härter', 'Mehr Schlucke und fiese Aufgaben: Handy her, Diener, Story und eine Höchststrafe. Glück gehabt gibt es nicht mehr.', 'neu-rad-hart.webp'],
  ['auswahl', '2026-12-29', 'anders', 'Nur noch richtige Getränke', 'Die Auswahl beim Eintragen ist kürzer.', 'neu-auswahl.webp'],
  ['hoechststrafe', '2026-12-29', 'anders', 'Höchststrafe wieder lesbar', 'Bei Picolo lag der Text bei manchen Höchststrafen über dem Profilbild. Jetzt steht er darunter.', 'neu-hoechststrafe.webp'],
  ['dart-rangliste', '2026-12-29', 'neu', 'Dart-Rangliste', 'Wer hat die meisten Siege, wer die meisten Niederlagen? Es zählen nur Spiele gegen andere aus der Runde.', 'neu-dart-rangliste.webp'],
  ['dart-schwerer', '2026-12-29', 'anders', 'Dart ist schwerer', 'Richtung und Tempo beim Wischen müssen jetzt genauer stimmen. Der Rekord fürs Üben beginnt deshalb neu.'],
  ['dart', '2026-12-29', 'neu', 'Neues Spiel: Dart', 'Von 501 auf null, geworfen wird mit einem Wisch. Allein, gegen den Bot oder gegen Freunde, auch jeder am eigenen Handy. Doppelaus stellst du selbst ein.', 'plakat-dart.webp'],
  ['dartzaehler', '2026-12-29', 'neu', 'Dartzähler', 'Ihr werft auf eine echte Scheibe und die App rechnet mit, für bis zu 8 Leute. Du findest ihn im neuen Spiel Dart.', 'neu-dartzaehler.webp'],
  ['gluecksrad', '2026-12-29', 'neu', 'Neues Spiel: Glücksrad', 'Erst dreht sich, wen es trifft, dann, was passiert. Alle spielen an einem Handy.', 'plakat-rad.webp'],
  ['letzte-nacht', '2026-12-29', 'neu', 'So war letzte Nacht', 'Am Morgen danach zeigt dir die Rangliste einen Rückblick mit Sieger und Titeln.', 'neu-nacht.webp'],
  ['deine-statistik', '2026-12-29', 'neu', 'Statistik', 'Im Profil siehst du deine Abende, Wochentage und Uhrzeiten und kannst dich mit anderen vergleichen.', 'neu-statistik.webp'],
  ['fotofilter', '2026-12-29', 'anders', 'Fotowand mit Filter', 'Die Fotos sind nach Tagen sortiert und lassen sich nach Personen filtern. Große Fotos kannst du wischen, doppelt tippen gibt ein 🍻.', 'neu-fotofilter.webp'],
  ['schnellwahl', '2026-12-29', 'neu', 'Schneller eintragen', 'Deine letzten Getränke stehen beim Eintragen ganz oben.', 'neu-schnellwahl.webp'],
  ['aufgeraeumt', '2026-12-29', 'anders', 'Einladen und Einstellungen', 'Oben rechts lädst du Freunde mit einem QR-Code ein. Daneben liegen jetzt alle Einstellungen, auch Promille und Töne.', 'neu-aufgeraeumt.webp'],
  ['tempo', '2026-12-29', 'anders', 'Schneller und sparsamer', 'Die App startet schneller und braucht weniger Akku und Datenvolumen. Am Aussehen ändert sich nichts.'],
  ['netz', '2026-12-29', 'neu', 'Fotos ohne Empfang', 'Ohne Netz merkt sich die App dein Foto und lädt es hoch, sobald sie offen ist und wieder Empfang hat. Es zählt zu der Zeit, zu der du es eingetragen hast.', 'neu-netz.webp'],
  ['korrigieren', '2026-12-29', 'neu', 'Fehler selbst korrigieren', 'Falsche Sorte erwischt? Tippe dein letztes Foto an. 10 Minuten lang kannst du es löschen oder die Sorte ändern, ohne Tom zu fragen.', 'neu-korrigieren.webp'],
  ['kasten', '2026-12-28', 'neu', 'Gewinn einen Kasten Bier', 'Jedes Bild kann einen Kasten Bier gewinnen, die Chance ist 1 zu 100.000. Wenn jemand gewinnt, steht es bei allen über der Rangliste.', 'neu-kasten.webp'],
  ['news', '2026-12-28', 'neu', 'Neuigkeiten', 'Hier steht ab jetzt alles, was in der App neu ist oder sich geändert hat. Ein Punkt am Profil zeigt dir, dass etwas dazugekommen ist.'],
  ['team', '2026-12-28', 'neu', 'Team-Abend', 'Die App lost 2 bis 6 Teams aus. Bis 6 Uhr morgens zählen die Punkte zusammen. Der Knopf ist ganz unten in der Rangliste.', 'neu-team.webp'],
  ['happy', '2026-12-28', 'neu', 'Happy Hour', 'Eine Stunde lang zählt ein Getränk doppelt. Tom schaltet sie ein, manchmal auch als Überraschung am Abend.', 'neu-happy.webp'],
  ['punkte', '2026-12-28', 'anders', 'Mehr Punkte für ein Foto', 'Tom kann einem einzelnen Foto jetzt bis zu 999.999.999 Punkte geben.'],
  ['flipper', '2026-12-27', 'neu', 'Neues Spiel: Flipper', 'Spiel allein an deinem Handy und hol dir den höchsten Score der Runde.', 'plakat-flipper.webp'],
  ['picolo-karten', '2026-12-27', 'anders', 'Picolo: 300 neue Karten', '200 neue Fragen, 55 Abstimmungen und 45 Aufgaben sind dazugekommen.'],
  ['picolo-3d', '2026-12-27', 'anders', 'Picolo sieht neu aus', 'Bierdeckel, Krüge und Tresen sind jetzt in 3D.', 'plakat-picolo.webp'],
  ['luegner-3d', '2026-12-27', 'anders', 'Finde den Lügner sieht neu aus', 'Akte, Vorhang und Pinnwand sind jetzt in 3D.', 'plakat-luegner.webp'],
  ['bieramide', '2026-12-27', 'neu', 'Neues Spiel: Bieramide', 'Eine Kartenpyramide in der Wüste, jeder spielt am eigenen Handy.', 'plakat-bieramide.webp'],
  ['wuerfel', '2026-12-27', 'neu', 'Neues Spiel: Würfelspiel', 'Sechs Gläser und ein Würfel, an einem Handy oder jeder am eigenen.', 'plakat-wuerfel.webp'],
  ['streaks', '2026-12-27', 'neu', 'Streaks', 'Die Flamme am Profilbild zeigt, wie viele Tage hintereinander jemand etwas getrunken hat.', 'neu-streaks.webp'],
  ['zuschneiden', '2026-12-27', 'neu', 'Profilbild zuschneiden', 'Verschieb und vergrößere dein Bild, bevor du es übernimmst.', 'neu-zuschneiden.webp'],
  ['bus-regeln', '2026-12-27', 'anders', 'Busfahrer: neue Regeln', 'Karten legst du freiwillig und teilst die Schlucke selbst auf. Quer liegende Karten zählen doppelt.', 'plakat-bus.webp'],
  ['lobby', '2026-12-27', 'anders', 'Wer zuerst da ist, steuert', 'Wer als Erstes in der Lobby ist, startet das Spiel und macht weiter.'],
  ['mische', '2026-12-27', 'anders', 'Mische statt Cocktail und Longdrink', 'Eine Mische bringt 5 Punkte, den Shot gibt es nicht mehr. Tom kann alle Getränke umbenennen.', 'neu-getraenke.webp'],
  ['pferde', '2026-12-27', 'neu', 'Neues Spiel: Pferderennen', 'Setz auf dein Pferd, an einem Handy oder jeder am eigenen.', 'plakat-pferd.webp'],
  ['selfies', '2026-12-26', 'anders', 'Selfies nicht mehr gespiegelt', 'Selfies bleiben so, wie du sie in der Kamera siehst.'],
  ['podium', '2026-12-26', 'anders', 'Neues Siegertreppchen', 'Podium mit Biergläsern in 3D, und auch ab Platz 4 sieht die Rangliste schöner aus.', 'neu-podium.webp'],
  ['glas', '2026-12-26', 'anders', 'Knöpfe aus Glas', 'Alle Knöpfe außerhalb der Spiele haben einen neuen Look.'],
  ['tageszeit', '2026-12-26', 'anders', 'Hintergrund je nach Uhrzeit', 'Tagsüber Biergarten, abends Lichterketten, ab 22 Uhr Neon-Bar.', 'neu-tageszeit.webp'],
  ['promille', '2026-12-25', 'neu', 'Promille', 'Im Profil steht bei „Heute“ ein grober Wert. Was du dafür angibst, siehst nur du.'],
  ['meilensteine', '2026-12-25', 'neu', 'Meilensteine und Abzeichen', 'Sammle Kronkorken von Bronze bis Diamant. Du findest sie im Profil.', 'neu-meilensteine.webp'],
  ['siege', '2026-12-25', 'neu', 'Rangliste für Spiele', 'Siege und Titel aus den Spielen, dazu Geräusche beim Spielen.', 'neu-siege.webp'],
  ['icon', '2026-12-25', 'anders', 'Neues App-Icon', 'Ein Bierdeckel mit Strichliste. Ist die App schon auf deinem Home-Bildschirm, leg sie dort neu an, um es zu sehen.', 'neu-icon.webp'],
  ['spiele', '2026-12-25', 'neu', 'Spiele', 'Die ersten drei: Finde den Lügner, Busfahrer und Picolo. Sie ersetzen den Chat.', 'neu-spiele.webp'],
  ['fotowand', '2026-12-25', 'neu', 'Fotowand', 'Alle Fotos hängen als Polaroids an der Wand. Tipp eins an, um zu reagieren oder zu kommentieren.', 'neu-fotowand.webp'],
  ['rueckblick', '2026-12-25', 'neu', 'Wochenrückblick', 'Jeden Montag siehst du, wie die letzte Woche gelaufen ist.'],
  ['profile', '2026-12-24', 'neu', 'Profile', 'Jeder hat ein Profil mit Bild und Getränken für heute, diese Woche, diesen Monat und insgesamt.'],
  ['start', '2026-12-24', 'neu', 'Deckel ist da', 'Getränk fotografieren, Punkte sammeln, Rangliste anführen.'],
];

const NEUES = (() => {
  const KEY = 'deckel-news', list = () => NEWS.filter(n => !n[6] || Date.now() >= Date.parse(n[6]));
  let mem = null, frisch = new Set();      // frisch: war beim Öffnen der Seite noch nicht gesehen
  const seen = () => { try { return JSON.parse(localStorage[KEY] || 'null') || mem; } catch { return mem; } };
  const offen = () => { const s = seen(); return list().filter(n => !s?.includes(n[0])); };
  const text = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const tag = t => { const h = new Date(), g = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1); return t === iso(h) ? 'Heute' : t === iso(g) ? 'Gestern' : new Date(`${t}T12:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(t.slice(0, 4) === iso(h).slice(0, 4) ? {} : { year: 'numeric' }) }); };
  const PUNKT = '<i class="punkt" role="img" aria-label="Noch nicht gesehen"></i>';
  return {
    punkt: () => offen().length > 0,
    // Beim Öffnen gilt alles als gesehen. Beim allerersten Mal bekommt nichts einen Punkt, sonst wäre jeder Eintrag markiert.
    auf: () => { frisch = new Set(seen() ? offen().map(n => n[0]) : []); mem = list().map(n => n[0]); try { localStorage[KEY] = JSON.stringify(mem); } catch {} },
    knopf: () => { const o = offen(), l = list(), n = [...o, ...l].find(x => x[0] !== 'news'), bild = n[5] || 'icon-192.png?v=28';
      return `<button class="korken news-knopf" data-do="news"><img alt="" src="${bild}"><span><b>Neuigkeiten</b><small>${o.length ? 'Neu: ' : 'Zuletzt: '}${text(n[3])}</small></span>${o.length ? PUNKT : ''}<i aria-hidden="true">›</i></button>`; },
    seite: () => { let t = '', i = 0;
      return `<button class="pill back" data-do="unalbum">‹ Profil</button><h2 class="news-kopf">Neuigkeiten</h2><div class="news">${list().map(([id, d, art, titel, satz, bild]) => `${d === t ? '' : `<h3 class="titel-kopf">${tag(t = d)}</h3>`}<article class="${bild ? '' : 'ohne'}">${bild ? `<img alt="" src="${bild}" width="720" height="480" ${i++ > 2 ? 'loading="lazy"' : ''}>` : ''}<div><small class="sorte ${art}">${art === 'neu' ? 'Neu' : 'Geändert'}${frisch.has(id) ? PUNKT : ''}</small><h4>${text(titel)}</h4><p>${text(satz)}</p></div></article>`).join('')}</div>`; },
  };
})();
