# Draaiboek

*Also in [English](playbook.md). De technische stappen staan in de [Engelse installatiegids](setup.md).*

Je hebt één organisator nodig, een pak zwarte stiften, geprinte bladen, een schoendoos en ongeveer drie weken. Een spel met 10 tot 20 tekeningen werkt goed. Met meer wordt het bord druk en duurt het raden langer.

## Tijdlijn

| Wanneer | Wat |
| --- | --- |
| 3 weken vooraf | Kies het goede doel, de datum en de prijzen. Vul `config.json` in. Print de bladen en de affiche. |
| 2 weken vooraf | Start. Leg de bladen, stiften en schoendoos op een drukke plek. |
| 1 week vooraf | Stuur een herinnering. Vertel hoeveel tekeningen er al zijn. |
| 2 tot 3 dagen vooraf | Sluit de schoendoos. Scan de tekeningen, verzamel de foto's, maak het spel klaar en test het. |
| 1 dag vooraf | Stuur elke speler een code. |
| Speldag | Het spel is open, bijvoorbeeld van 8.00 tot 16.00 uur. |
| Na het sluiten | Iedereen ziet de uitslag. Deel de prijzen uit en maak de opbrengst bekend. |
| Binnen 2 weken | Wis de foto's, tekeningen en antwoorden. |

## Vraag toestemming

Foto's van collega's zijn persoonsgegevens. Vraag het eerst, en maak het makkelijk om nee te zeggen.

- **Wie tekent**, kruist het vakje op het blad aan. Zonder kruisje komt de tekening niet in het spel.
- **Wie alleen raadt**, staat ook met een foto op het bord. Vraag het bij de inschrijving.
- **Lokvogels** zijn collega's die niet tekenden. Ze maken het spel moeilijker, maar gebruik hun foto alleen als ze ja zeiden.
- Vertel iedereen wat je gebruikt, wie het ziet en wanneer je het wist. Bedenkt iemand zich? Haal die persoon er dan uit.

Overleg met wie in je bedrijf over privacy gaat. Dit draaiboek is geen juridisch advies.

## De spelregels

1. Teken jezelf in het kader, met een zwarte stift. Geen naam, initialen of tekst.
2. Toon je tekening aan niemand, ook niet op de speldag.
3. Koppel in het spel elke tekening aan een collega. Elke foto kun je één keer gebruiken.
4. Je eigen tekening is al gekoppeld. Ze telt als één juist antwoord zodra je meespeelt.
5. Je tijd loopt van Start tot "I'm done". Open je het bord opnieuw, ook al is het maar om te kijken, dan loopt de klok verder en telt de pauze mee.

**Scherpste oog:** de meeste juiste koppels. Bij een gelijke stand wint de kortste tijd.

**Beste zelfportret:** één punt per collega die je herkende, één punt om mee te spelen, plus de bonuspunten die je zelf geeft in `players.csv`.

## Tips

- Geef een bonuspunt aan wie vroeg inlevert. Zo krijg je de eerste tekeningen binnen.
- Hang een paar tekeningen op zonder naam, met toestemming, om anderen nieuwsgierig te maken.
- De organisator kent de antwoorden. Zet `can_win` voor jezelf dus op 0.
- Is het gelijk voor het beste zelfportret? Laat de finalisten hetzelfde onderwerp tekenen, zoals de mascotte van het bedrijf, en laat iedereen stemmen.
- Regel de betaling apart, bijvoorbeeld met een QR-code naast de schoendoos. Het spel verwerkt geen geld.

## Na afloop

- [ ] Voer `npm run wipe -- --yes` uit op de computer die je gebruikte.
- [ ] Gebruikte je Netlify? Verwijder het project daar.
- [ ] Gebruikte je een server? Wis de hele map, ook de back-ups.
- [ ] Wis de scans en foto's die je verzamelde in mail, chat en gedeelde mappen.
- [ ] Geef de tekeningen terug, of vraag of je ze mag ophangen.
