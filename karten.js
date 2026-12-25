'use strict';
// Karten für „Prost oder Pflicht“. {A} und {B} werden zu Namen, {S} zu „3 Schlucke“ (Zahl am Ende der Karte).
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
  // Wissensfrage an eine Person, mit Antwort
  quiz: [
    ['aus welcher Pflanze wird Tequila gemacht?', 'Agave', 3], ['woraus wird Rum gemacht?', 'Zuckerrohr', 3], ['aus welchem Getreide wird Sake gemacht?', 'Reis', 2],
    ['aus welchem Jahr stammt das bayerische Reinheitsgebot?', '1516. Bis zu 50 Jahre daneben zählt noch.', 4], ['wie viel Bier passt in eine Maß?', 'Ein Liter', 2],
    ['wie viele Halbliterflaschen stecken in einem normalen Bierkasten?', '20', 2], ['welche drei Zutaten gehören in einen Aperol Spritz?', 'Aperol, Prosecco und Soda', 3],
    ['welches Kraut gehört in einen Mojito?', 'Minze', 2], ['wie heißt der Schnaps im Caipirinha?', 'Cachaça', 4], ['welche Beere gibt Gin seinen Geschmack?', 'Wacholder', 3],
    ['welche Promillegrenze gilt für Fahranfänger in der Probezeit?', '0,0 Promille', 3], ['was kommt in einen Moscow Mule?', 'Wodka, Ginger Beer und Limette', 4],
    ['welches Organ baut den meisten Alkohol ab?', 'Die Leber', 2], ['darf in alkoholfreiem Bier noch Alkohol sein?', 'Ja, bis zu 0,5 Prozent', 3],
    ['aus welchem Land kommt Champagner?', 'Frankreich', 2], ['was ist in einem White Russian?', 'Wodka, Kaffeelikör und Sahne', 4], ['wie sagt man auf Spanisch „Prost“?', 'Salud', 3],
    ['wie sagt man auf Schwedisch „Prost“?', 'Skål', 3], ['wie sagt man auf Polnisch „Prost“?', 'Na zdrowie', 3], ['welcher Wein ist normalerweise in Sangria?', 'Rotwein', 2],
    ['woraus wird Met gemacht?', 'Honig', 3], ['aus welchem Land kommt Ouzo?', 'Griechenland', 2], ['wie viele Milliliter hat ein 2-cl-Glas?', '20', 2],
    ['aus welcher Stadt kommt Altbier?', 'Düsseldorf', 3], ['welcher Sirup gehört in einen Hugo?', 'Holunderblüte', 3], ['welche Frucht ist in einer Piña Colada?', 'Ananas (und Kokosnuss)', 2],
    ['wie groß ist ein klassisches Kölschglas?', '0,2 Liter', 3], ['was mischt man mit Bier für ein Radler?', 'Zitronenlimonade', 2], ['welche drei Zutaten hat ein Cuba Libre?', 'Rum, Cola und Limette', 3],
    ['in welcher Stadt ist das Oktoberfest?', 'München', 2],
  ],
  // Fragen zum Erzählen und Fragen an alle
  frage: [
    ['{A}, was war dein peinlichster Absturz? Erzähl oder trink {S}.', 4], ['{A}, was war die dümmste Idee, die du betrunken hattest? Erzähl oder trink {S}.', 4],
    ['{A}, welches Getränk kannst du seit einer schlimmen Nacht nicht mehr riechen? Antworte oder trink {S}.', 3], ['{A}, wem hast du zuletzt betrunken geschrieben? Antworte oder trink {S}.', 5],
    ['{A}, wo bist du schon mal aufgewacht und wusstest nicht, wie du hinkamst? Erzähl oder trink {S}.', 4], ['{A}, mit wem aus der Runde würdest du am liebsten durchmachen? Antworte oder trink {S}.', 3],
    ['{A}, wen aus der Runde würdest du betrunken nicht auf deine Wohnung aufpassen lassen? Antworte oder trink {S}.', 4], ['{A}, was war dein teuerster Abend? Nenn die Summe oder trink {S}.', 3],
    ['{A}, wie viel Promille hast du wohl gerade? Alle anderen schätzen mit. Wer am höchsten schätzt, trinkt {S}.', 2], ['{A}, was hat {B} betrunken schon Peinliches gemacht? Erzähl etwas oder trink {S}.', 4],
    ['{A}, was ist das Lieblingsgetränk von {B}? Falsch? Dann trink {S}. Richtig? Dann trinkt {B}.', 3], ['{A}, wie heißt das schlechteste Getränk, das du je probiert hast? Alle, die es mögen, trinken {S}.', 2],
    ['{A}, was ist deine beste Ausrede, um früher zu gehen? Finden die anderen sie schlecht, trinkst du {S}.', 3], ['{A}, welches Lied muss auf jeder Party laufen? Wer es nicht mag, trinkt {S}.', 2],
    ['Wer hatte diese Woche schon einen Kater? Trinkt {S}.', 3], ['Wer ist schon mal in Kleidung und Schuhen eingeschlafen? Trinkt {S}.', 2], ['Wer hat schon mal behauptet, nüchtern zu sein, und war es nicht? Trinkt {S}.', 3],
    ['Wer ist schon mal aus einem Club oder einer Kneipe geflogen? Trinkt {S}.', 4], ['Wer hat schon mal ein Glas aus einer Kneipe mitgehen lassen? Trinkt {S}.', 3], ['Wer hat schon mal Geld für eine Runde ausgegeben und es bereut? Trinkt {S}.', 2],
    ['Wer hat schon mal ein fremdes Getränk ausgetrunken? Trinkt {S}.', 3], ['Wer hat schon mal Bier zum Frühstück getrunken? Trinkt {S}.', 3], ['Wer hat schon mal krankgefeiert, weil der Abend zu lang war? Trinkt {S}.', 4],
    ['Wer hat schon mal auf einer Party geweint? Trinkt {S}.', 2], ['Wer hat schon mal betrunken etwas im Internet bestellt? Trinkt {S}.', 3], ['Wer hat heute noch kein Wasser getrunken? Trinkt ein paar Schlucke Wasser.', 1],
    ['Wer hat schon mal den Schlüssel verloren und kam nicht rein? Trinkt {S}.', 2], ['Wer hat gerade das leerste Glas? Du darfst {S} verteilen.', 3], ['Wer hat gerade das vollste Glas? Trink {S}.', 4],
    ['Wer trinkt gerade kein Bier? Trinkt {S}.', 2], ['Wer kam heute als Letztes an? Trink {S}.', 3], ['Wer war schon mal auf dem Oktoberfest? Verteilt je {S}.', 2],
  ],
  // Aufgaben, die dritte Zahl ist die Zeit in Sekunden
  aufgabe: [
    ['{A}, nenne fünf Biermarken. Sonst trinkst du {S}.', 3, 10], ['{A}, nenne fünf Cocktails. Sonst trinkst du {S}.', 3, 15], ['{A}, nenne drei Trinklieder. Sonst trinkst du {S}.', 3, 15],
    ['{A}, nenne sechs Wörter für „betrunken“. Sonst trinkst du {S}.', 4, 20], ['{A}, nenne vier Schnapssorten. Sonst trinkst du {S}.', 3, 10], ['{A}, sag fünf Dinge, die man in jeder Kneipe findet. Sonst trinkst du {S}.', 2, 10],
    ['{A}, sag fehlerfrei: „Brauchbare Bierbrauerburschen brauen brausendes Braunbier.“ Sonst trinkst du {S}.', 3], ['{A}, sag dreimal schnell „Zwischen zwei Zapfhähnen zischen zwei Biere“. Verhaspelt? Trink {S}.', 3],
    ['{A}, sag das Alphabet rückwärts von H bis A. Fehler? Trink {S}.', 3, 15], ['{A}, stell dich mit geschlossenen Augen auf ein Bein. Wackelst du um, trinkst du {S}.', 3, 15],
    ['{A}, halte eine Rede auf dein Getränk. Wird nicht geklatscht, trinkst du {S}.', 3, 20], ['{A}, sing den Refrain von einem Partyhit. Die anderen singen mit oder trinken {S}.', 2], ['{A}, sprich einen Trinkspruch, der sich reimt. Sonst trinkst du {S}.', 3, 30],
    ['{A}, mach {B} nach, wie {B} betrunken ist. Erkennt es keiner, trinkst du {S}.', 3], ['{A}, bestelle bei {B} ein Bier, als wärst du schon völlig hinüber. Wer lacht, trinkt {S}.', 2], ['{A}, erzähl einen Witz. Lacht keiner, trinkst du {S}. Lacht jemand, trinken die Lacher.', 3],
    ['{A}, trink {S}, ohne die Hände zu benutzen. Geht das schief, trinkst du die gleiche Menge noch mal.', 2], ['{A}, stoß mit allen an und schau jedem in die Augen. Vergisst du jemanden, trinkst du {S}.', 3], ['{A}, stoß mit {B} an. Ihr trinkt beide {S}.', 3],
    ['{A} und {B}, trinkt mit verschränkten Armen Brüderschaft: je {S}.', 2], ['{A}, verteile {S} an eine Person deiner Wahl.', 4], ['{A}, verteile {S} auf mindestens drei Leute.', 6],
    ['{A}, mach {B} ein ehrliches Kompliment oder trink {S}.', 3], ['{A}, zeig das letzte Foto, auf dem du etwas trinkst, oder trink {S}.', 4], ['{A}, hol {B} etwas zu trinken oder trink selbst {S}.', 4],
    ['{A}, spiel den Barkeeper und schenk allen nach, die wenig im Glas haben. Keine Lust? Trink {S}.', 4], ['{A}, tanz zu einem Lied, das {B} aussucht. Sonst trinkst du {S}.', 4, 20], ['{A}, balanciere einen Bierdeckel auf dem Kopf. Fällt er runter, trinkst du {S}.', 3, 15],
    ['{A}, wirf einen Bierdeckel oder Kronkorken in ein leeres Glas. Du hast drei Versuche, sonst trinkst du {S}.', 3], ['{A}, errate mit geschlossenen Augen, was im Glas von {B} ist. Nur riechen! Falsch? Trink {S}.', 2], ['{A}, rede ohne „äh“ über deinen letzten Kater. Sonst trinkst du {S}.', 3, 20],
    ['Alle fassen sich an die Nase. Wer es als Letztes tut, trinkt {S}.', 3], ['Alle stehen auf. Wer zuletzt steht, trinkt {S}.', 2], ['Alle stoßen an und trinken {S}.', 2], ['Alle heben ihr Glas. Wer es zuletzt hebt, trinkt {S}.', 3],
    ['Alle, die gerade ihr Handy in der Hand haben und nicht vorlesen oder abstimmen, trinken {S}.', 3], ['Reihum nennt jeder ein alkoholisches Getränk, {A} fängt an. Wer nichts mehr weiß oder etwas wiederholt, trinkt {S}.', 4], ['Reihum sagt jeder ein Wort, das man mit Bier verbindet, {A} fängt an. Wer zögert, trinkt {S}.', 3],
    ['Reihum zählen alle bis 21, {A} fängt an. Statt jeder Zahl mit 3 oder durch 3 sagt man „Prost“. Wer einen Fehler macht, trinkt {S}.', 4], ['{A}, erklär {B} pantomimisch ein Getränk. Wird es nicht erraten, trinkt ihr beide {S}.', 2, 30], ['{A}, trink ein halbes Glas Wasser. Danach darfst du {S} verteilen.', 5],
    ['{A}, sprich wie ein Pirat und bestell eine Runde Rum. Wer lacht, trinkt {S}. Lacht keiner, trinkst du.', 2],
  ],
  // Höchststrafe: Getränk leer machen oder 10 Schlucke. „wahl“ heißt, dass alle abstimmen.
  max: [
    ['{A}, heute trifft es dich.'], ['{A}, das Glück war heute leider nicht auf deiner Seite.'], ['{A}, du siehst durstig aus.'], ['{A}, die Kneipe schließt gleich. Austrinken!'],
    ['{A}, nenne zehn Biermarken. Schaffst du es nicht, bekommst du die Höchststrafe.', 20], ['{A}, denk an eine Zahl von 1 bis 5 und zeig sie nach dem Raten. {B} rät. Richtig: Du bekommst die Höchststrafe. Falsch: {B} bekommt sie.'],
    ['{A}, wirf eine Münze. Bei Kopf bekommst du die Höchststrafe, bei Zahl passiert nichts.'], ['{A}, halte 30 Sekunden durch, ohne zu lachen. Alle anderen dürfen alles versuchen. Lachst du, bekommst du die Höchststrafe.', 30],
    ['{A}, such dir jemanden aus. Ihr bekommt beide die Höchststrafe.'], ['{A}, sag die Namen aller Mitspieler rückwärts, zum Beispiel „Mot“ statt „Tom“. Bei einem Fehler bekommst du die Höchststrafe.', 45],
    ['Wer hat die Höchststrafe am meisten verdient?', 'wahl'], ['Wer hat sich heute bisher am besten gedrückt?', 'wahl'], ['Wer hält sich für den größten Trinker?', 'wahl'], ['Wer kann das heute am ehesten vertragen?', 'wahl'],
  ],
};
