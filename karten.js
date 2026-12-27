'use strict';
// Karten für „Picolo“. {A} und {B} werden zu Namen, {S} zu „3 Schlucke“ (Zahl am Ende der Karte).
// Hinter „ | “ steht die Strafe. Sie erscheint erst, wenn geantwortet wurde. Ohne „ | “ gilt die Karte sofort.
// Neue Karten einfach hier eintragen, die Datenbank braucht dafür keine Änderung.
const KARTEN = {
  // Abstimmung über eine Person: wer die meisten Stimmen hat, trinkt
  wahl: [
    ['Wer liegt heute als Erstes im Bett?', 3], ['Wer hat morgen den schlimmsten Kater?', 3], ['Wer verträgt am wenigsten?', 3],
    ['Wer verträgt am meisten?', 4], ['Wer bestellt um drei Uhr nachts noch Döner?', 2], ['Wer wird betrunken am lautesten?', 3],
    ['Wer tanzt heute noch auf dem Tisch?', 3], ['Wer sagt „nur ein Bier“ und bleibt bis sechs?', 4], ['Wer verschwindet auf Partys, ohne Tschüss zu sagen?', 3],
    ['Wer verschickt betrunken die peinlichsten Nachrichten?', 4], ['Wer verliert heute am ehesten das Handy?', 2], ['Wer erzählt betrunken immer dieselbe Geschichte?', 3],
    ['Wer flirtet nach drei Bier am meisten?', 3], ['Wer wird betrunken am anhänglichsten?', 2], ['Wer behauptet morgen: „Ich trink nie wieder“?', 3],
    ['Wer drückt sich am liebsten vor der nächsten Runde?', 4], ['Wer würde sein letztes Bier niemals teilen?', 3], ['Wer hat heute bisher am wenigsten getrunken?', 4],
    ['Wer singt nach zwei Bier Karaoke?', 2], ['Wer schläft auf jeder Party auf dem Sofa ein?', 3], ['Wer kommt nicht am Türsteher vorbei?', 3],
    ['Wer kippt heute noch ein Glas um?', 2], ['Wer wäre der beste Wirt?', 2], ['Wer würde in der eigenen Kneipe selbst am meisten trinken?', 3],
    ['Wer wird betrunken plötzlich zum Philosophen?', 2], ['Wer plündert nach der Party den Kühlschrank?', 2], ['Wer hat den schlechtesten Getränkegeschmack?', 3],
    ['Wer müsste sich morgen bei jemandem entschuldigen?', 3], ['Wer lacht betrunken über den schlechtesten Witz?', 2], ['Wer kennt nach einer Nacht im Club alle Leute dort?', 3],
    ['Wer weint betrunken am schnellsten?', 3], ['Wer hat die peinlichste Partygeschichte von euch?', 4], ['Wer bucht betrunken einen Urlaub?', 2],
    ['Wer gibt nach drei Bier eine Runde für alle aus?', 2], ['Wer würde beim Bierpong gegen alle verlieren?', 3], ['Wer hält eine Woche ohne Alkohol nicht durch?', 4],
    ['Wer wacht am ehesten auf einem fremden Sofa auf?', 4], ['Wer stellt auf der Party ungefragt die Musik um?', 3], ['Wer schummelt bei Trinkspielen?', 4],
    ['Wer erinnert sich morgen an gar nichts mehr?', 4],
  ],
  // Zwei Möglichkeiten: die kleinere Gruppe trinkt
  lager: [
    ['Was ist besser?', 'Bier', 'Wein', 2], ['Wo feiert ihr lieber?', 'Kneipe', 'Club', 2], ['Was hilft gegen Kater?', 'Fettiges Essen', 'Im Bett bleiben', 2],
    ['Was trinkt ihr lieber?', 'Aus der Flasche', 'Aus dem Glas', 2], ['Was gibt es nach dem Feiern?', 'Döner', 'Pizza', 2], ['Welches Bier?', 'Helles', 'Pils', 3],
    ['Wo ist es schöner?', 'Biergarten', 'Cocktailbar', 2], ['Was ist schlimmer?', 'Warmes Bier', 'Gar kein Bier', 3], ['Was ist der bessere Abend?', 'Vorglühen', 'Die Party danach', 2],
    ['Cola-Mische: womit?', 'Rum', 'Whisky', 2], ['Wie geht ihr heim?', 'Als Erste', 'Als Letzte', 3], ['Was wäre schlimmer für immer?', 'Nie wieder Bier', 'Nie wieder Pommes', 3],
    ['Kater am Montag oder nüchtern an Silvester?', 'Kater am Montag', 'Nüchtern an Silvester', 3], ['Radler: ja oder nein?', 'Ja, klar', 'Kein echtes Bier', 2],
    ['Was macht ihr lieber?', 'Karaoke singen', 'Auf dem Tisch tanzen', 3], ['Welches Fest?', 'Oktoberfest', 'Karneval', 2], ['Wie wird angestoßen?', 'Mit Augenkontakt', 'Hauptsache schnell', 2],
    ['Heute noch weiterziehen?', 'Ja', 'Nein', 3],
  ],
  // Leichte Wissensfrage an eine Person, mit Antwort. Bewusst Allgemeinwissen, nicht nur Alkohol.
  quiz: [
    ['was ist die Hauptstadt von Italien?', 'Rom', 2], ['was ist die Hauptstadt von Spanien?', 'Madrid', 2], ['was ist die Hauptstadt von Österreich?', 'Wien', 2],
    ['wie viele Bundesländer hat Deutschland?', '16', 3], ['wie viele Beine hat eine Spinne?', '8', 2], ['wie viele Minuten hat ein Fußballspiel ohne Nachspielzeit?', '90', 2],
    ['wie viele Spieler stehen pro Fußballteam auf dem Platz?', '11', 2], ['wie viele Tage hat ein Schaltjahr?', '366', 2], ['welcher Planet ist der Sonne am nächsten?', 'Merkur', 4],
    ['welcher ist der größte Planet in unserem Sonnensystem?', 'Jupiter', 3], ['welches Tier ist das größte der Welt?', 'Der Blauwal', 2], ['welches Landtier ist das schnellste?', 'Der Gepard', 2],
    ['was ergibt 7 mal 8?', '56', 3], ['was ergibt 12 mal 12?', '144', 4], ['wie viele Sekunden hat eine Stunde?', '3600', 4],
    ['in welchem Jahr fiel die Berliner Mauer?', '1989', 3], ['in welcher Stadt steht der Eiffelturm?', 'Paris', 1], ['in welchem Land stehen die Pyramiden von Gizeh?', 'Ägypten', 2],
    ['welche Farbe entsteht aus Blau und Gelb?', 'Grün', 1], ['welche Farben hat die italienische Flagge?', 'Grün, Weiß und Rot', 2], ['wie viele Saiten hat eine normale Gitarre?', '6', 3],
    ['wie viele Zähne hat ein Erwachsener mit allen Weisheitszähnen?', '32', 4], ['wie heißt der Fisch aus „Findet Nemo“, der alles vergisst?', 'Dorie', 3], ['wer wohnt in einer Ananas ganz tief im Meer?', 'SpongeBob Schwammkopf', 2],
    ['auf welche Schule geht Harry Potter?', 'Hogwarts', 2], ['wie heißt der beste Freund von Asterix?', 'Obelix', 2], ['welcher große Fluss fließt durch Köln?', 'Der Rhein', 2],
    ['wie heißt der höchste Berg Deutschlands?', 'Die Zugspitze', 2], ['wie heißt der höchste Berg der Welt?', 'Der Mount Everest', 2], ['aus welchem Land kommt Pizza?', 'Italien', 1],
    ['aus welchem Land kommt IKEA?', 'Schweden', 2], ['welches Tier macht Honig?', 'Die Biene', 1], ['wie viele Kontinente gibt es?', '7. Wer Amerika als einen zählt, darf auch 6 sagen.', 3],
    ['welcher Monat hat die wenigsten Tage?', 'Februar', 1], ['bei wie viel Grad kocht Wasser?', '100 Grad', 1], ['wie viele Ringe hat das Olympia-Zeichen?', '5', 2],
    ['in welcher Stadt ist das Oktoberfest?', 'München', 1], ['wie viel Bier passt in eine Maß?', 'Ein Liter', 2], ['was mischt man mit Bier für ein Radler?', 'Zitronenlimonade', 1],
    ['an welchem Datum ist Silvester?', 'Am 31. Dezember', 1],
  ],
  // Einfache Fragen zum Antworten und Fragen an alle
  frage: [
    ['{A}, was ist dein Lieblingsgetränk? | Alle, die es auch mögen, trinken {S}.', 2], ['{A}, was isst du am liebsten? | Alle, die das nicht mögen, trinken {S}.', 2], ['{A}, wohin würdest du sofort in den Urlaub fahren? | Wer schon mal dort war, trinkt {S}.', 2],
    ['{A}, was war dein schönster Urlaub? Erzähl kurz! | Nichts erzählt? Dann trink {S}.', 3], ['{A}, wer war dein erster Schwarm? | Keine Antwort? Dann trink {S}.', 3], ['{A}, was ist dir richtig peinlich? Erzähl! | Nichts erzählt? Dann trink {S}.', 4],
    ['{A}, wovor hast du Angst? | Keine Antwort? Dann trink {S}.', 3], ['{A}, was kannst du gar nicht? | Keine Antwort? Dann trink {S}.', 2], ['{A}, was ist deine schlechteste Angewohnheit? | Keine Antwort? Dann trink {S}.', 3],
    ['{A}, wann hast du zuletzt gelogen? | Keine Antwort? Dann trink {S}.', 3], ['{A}, was würdest du mit einer Million Euro machen? | Keine Antwort? Dann trink {S}.', 2], ['{A}, welche Serie schaust du heimlich? | Keine Antwort? Dann trink {S}.', 3],
    ['{A}, welches Lied magst du, obwohl es peinlich ist? | Keine Antwort? Dann trink {S}.', 3], ['{A}, wen aus der Runde würdest du auf eine einsame Insel mitnehmen? | Keine Antwort? Dann trink {S}.', 3], ['{A}, wen aus der Runde würdest du nachts um drei anrufen? | Keine Antwort? Dann trink {S}.', 3],
    ['{A}, was magst du an {B}? | Keine Antwort? Dann trink {S}.', 3], ['{A}, was ist das Lieblingsgetränk von {B}? | Falsch? Dann trink {S}.', 2], ['{A}, wann hat {B} Geburtstag? Der Monat reicht. | Falsch? Dann trink {S}.', 3],
    ['{A}, was war dein schlimmster Kater? Erzähl! | Nichts erzählt? Dann trink {S}.', 3], ['{A}, was war deine beste Party? Erzähl! | Nichts erzählt? Dann trink {S}.', 3],
    ['Wer hat ein Haustier? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2], ['Wer hat Geschwister? Hand hoch! | Alle mit der Hand oben trinken {S}.', 1], ['Wer ist gerade Single? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2], ['Wer ist vergeben? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2],
    ['Wer hat heute länger als bis zehn geschlafen? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2], ['Wer hat ein Tattoo? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2], ['Wer trägt gerade etwas Schwarzes? Hand hoch! | Alle mit der Hand oben trinken {S}.', 1], ['Wer trägt eine Brille oder Kontaktlinsen? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2],
    ['Wer ist schon mal zu spät zur Arbeit oder Schule gekommen? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2], ['Wer hat schon mal sein Handy verloren? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2], ['Wer hat schon mal im Kino geschlafen? Hand hoch! | Alle mit der Hand oben trinken {S}.', 2], ['Wer hatte dieses Jahr schon einen Kater? Hand hoch! | Alle mit der Hand oben trinken {S}.', 3],
    ['Wer hat weniger als 20 Prozent Akku? Hand hoch! | Alle mit der Hand oben trinken {S}.', 3], ['Wer ist am ältesten? | Diese Person trinkt {S}.', 3], ['Wer ist am jüngsten? | Diese Person trinkt {S}.', 3], ['Wer ist am größten? | Diese Person verteilt {S}.', 3],
    ['Wer hat gerade das vollste Glas? | Diese Person trinkt {S}.', 3], ['Wer kam heute als Letztes an? | Diese Person trinkt {S}.', 3],
  ],
  // Aufgaben, die dritte Zahl ist die Zeit in Sekunden
  aufgabe: [
    ['{A}, nenne fünf Biermarken. | Nicht geschafft? Dann trink {S}.', 3, 10], ['{A}, nenne fünf Cocktails. | Nicht geschafft? Dann trink {S}.', 3, 15], ['{A}, nenne drei Trinklieder. | Nicht geschafft? Dann trink {S}.', 3, 15],
    ['{A}, nenne sechs Wörter für „betrunken“. | Nicht geschafft? Dann trink {S}.', 4, 20], ['{A}, nenne vier Schnapssorten. | Nicht geschafft? Dann trink {S}.', 3, 10], ['{A}, sag fünf Dinge, die man in jeder Kneipe findet. | Nicht geschafft? Dann trink {S}.', 2, 10],
    ['{A}, sag fehlerfrei: „Brauchbare Bierbrauerburschen brauen brausendes Braunbier.“ | Nicht geschafft? Dann trink {S}.', 3], ['{A}, sag dreimal schnell „Zwischen zwei Zapfhähnen zischen zwei Biere“. | Verhaspelt? Dann trink {S}.', 3],
    ['{A}, sag das Alphabet rückwärts von H bis A. | Fehler? Dann trink {S}.', 3, 15], ['{A}, stell dich mit geschlossenen Augen auf ein Bein. | Umgewackelt? Dann trink {S}.', 3, 15],
    ['{A}, halte eine Rede auf dein Getränk. | Kein Applaus? Dann trink {S}.', 3, 20], ['{A}, sing den Refrain von einem Partyhit. Die anderen singen mit! | Wer nicht mitgesungen hat, trinkt {S}.', 2], ['{A}, sprich einen Trinkspruch, der sich reimt. | Nicht geschafft? Dann trink {S}.', 3, 30],
    ['{A}, mach {B} nach, wie {B} betrunken ist. | Keiner hat es erkannt? Dann trink {S}.', 3], ['{A}, bestelle bei {B} ein Bier, als wärst du schon völlig hinüber. | Wer gelacht hat, trinkt {S}.', 2], ['{A}, erzähl einen Witz. | Keiner hat gelacht? Dann trink {S}. Sonst trinken alle, die gelacht haben.', 3],
    ['{A}, trink {S}, ohne die Hände zu benutzen. | Ging es schief? Dann trink noch mal {S}.', 2], ['{A}, stoß mit allen an und schau jedem in die Augen. | Jemanden vergessen? Dann trink {S}.', 3], ['{A}, stoß mit {B} an. Ihr trinkt beide {S}.', 3],
    ['{A} und {B}, trinkt mit verschränkten Armen Brüderschaft: je {S}.', 2], ['{A}, verteile {S} an eine Person deiner Wahl.', 4], ['{A}, verteile {S} auf mindestens drei Leute.', 6],
    ['{A}, mach {B} ein ehrliches Kompliment. | Kein Kompliment? Dann trink {S}.', 3], ['{A}, zeig das letzte Foto, auf dem du etwas trinkst. | Nicht gezeigt? Dann trink {S}.', 4], ['{A}, hol {B} etwas zu trinken. | Keine Lust? Dann trink selbst {S}.', 4],
    ['{A}, spiel den Barkeeper und schenk allen nach, die wenig im Glas haben. | Keine Lust? Dann trink {S}.', 4], ['{A}, tanz zu einem Lied, das {B} aussucht. | Nicht geschafft? Dann trink {S}.', 4, 20], ['{A}, balanciere einen Bierdeckel auf dem Kopf. | Runtergefallen? Dann trink {S}.', 3, 15],
    ['{A}, wirf einen Bierdeckel oder Kronkorken in ein leeres Glas. Du hast drei Versuche. | Nicht getroffen? Dann trink {S}.', 3], ['{A}, errate mit geschlossenen Augen, was im Glas von {B} ist. Nur riechen! | Falsch? Dann trink {S}.', 2], ['{A}, rede ohne „äh“ über deinen letzten Kater. | Nicht geschafft? Dann trink {S}.', 3, 20],
    ['Alle fassen sich an die Nase. | Wer der Letzte war, trinkt {S}.', 3], ['Alle stehen auf. | Wer zuletzt stand, trinkt {S}.', 2], ['Alle stoßen an und trinken {S}.', 2], ['Alle heben ihr Glas. | Wer der Letzte war, trinkt {S}.', 3],
    ['Alle, die gerade ihr Handy in der Hand haben und nicht vorlesen oder abstimmen, trinken {S}.', 3], ['Reihum nennt jeder ein alkoholisches Getränk, {A} fängt an. Es darf sich nichts wiederholen. | Wer zuerst nichts mehr wusste oder etwas wiederholt hat, trinkt {S}.', 4], ['Reihum sagt jeder ein Wort, das man mit Bier verbindet, {A} fängt an. | Wer zuerst gezögert hat, trinkt {S}.', 3],
    ['Reihum zählen alle bis 21, {A} fängt an. Statt jeder Zahl mit 3 oder durch 3 sagt man „Prost“. | Wer einen Fehler gemacht hat, trinkt {S}.', 4], ['{A}, erklär {B} pantomimisch ein Getränk. | Nicht erraten? Dann trinkt ihr beide {S}.', 2, 30], ['{A}, trink ein halbes Glas Wasser. | Glas halb leer? Dann verteil {S}.', 5],
    ['{A}, sprich wie ein Pirat und bestell eine Runde Rum. | Wer gelacht hat, trinkt {S}. Hat keiner gelacht, trinkst du.', 2],
  ],
  // Höchststrafe: Getränk leer machen oder 10 Schlucke. „wahl“ heißt, dass alle abstimmen.
  max: [
    ['{A}, heute trifft es dich.'], ['{A}, das Glück war heute leider nicht auf deiner Seite.'], ['{A}, du siehst durstig aus.'], ['{A}, die Kneipe schließt gleich. Austrinken!'],
    ['{A}, nenne zehn Biermarken. | Nicht geschafft? Dann bekommst du die Höchststrafe.', 20], ['{A}, denk an eine Zahl von 1 bis 5 und zeig sie nach dem Raten. {B} rät. | Richtig geraten? Dann bekommt {A} die Höchststrafe. Falsch? Dann bekommt {B} sie.'],
    ['{A}, wirf eine Münze. | Kopf? Dann bekommst du die Höchststrafe. Bei Zahl passiert nichts.'], ['{A}, halte 30 Sekunden durch, ohne zu lachen. Alle anderen dürfen alles versuchen. | Gelacht? Dann bekommst du die Höchststrafe.', 30],
    ['{A}, such dir jemanden aus. Ihr bekommt beide die Höchststrafe.'], ['{A}, sag die Namen aller Mitspieler rückwärts, zum Beispiel „Mot“ statt „Tom“. | Ein Fehler? Dann bekommst du die Höchststrafe.', 45],
    ['Wer hat heute eine Strafe verdient?', 'wahl'], ['Wer hat sich heute bisher am besten gedrückt?', 'wahl'], ['Wer hält sich für den größten Trinker?', 'wahl'], ['Wer verträgt heute noch am meisten?', 'wahl'],
  ],
};
