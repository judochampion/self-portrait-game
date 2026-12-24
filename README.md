<p align="center">
  <img src="docs/images/hero.jpg" width="100%" alt="Self Portrait For Charity. Your colleagues draw themselves, then everyone guesses who drew who. Four drawn portraits are linked to four profile photos.">
</p>

<p align="center">
  <a href="#try-it-in-two-minutes"><b>Try the demo</b></a> &nbsp;·&nbsp;
  <a href="docs/playbook.md"><b>Playbook for organisers</b></a> &nbsp;·&nbsp;
  <a href="docs/setup.md"><b>Set up your own game</b></a> &nbsp;·&nbsp;
  <a href="docs/draaiboek.md"><b>Nederlands draaiboek</b></a>
</p>

Everyone gets the same sheet and the same black marker. The drawings go online next to the profile photos, and the whole team tries to match them. You collect a few euros per drawing for a good cause.

## How it works

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/images/step-1.jpg" alt="A drawing sheet with a self-portrait and a black marker"><br><b>Draw.</b> Everyone draws themselves on paper. No name, no text.</td>
    <td width="50%" valign="top"><img src="docs/images/step-2.jpg" alt="A message with a personal code"><br><b>Send the codes.</b> You scan the drawings. The game makes a message with a personal code for each player.</td>
  </tr>
  <tr>
    <td valign="top"><img src="docs/images/step-3.jpg" alt="A drawing linked to a profile photo"><br><b>Guess.</b> Click a drawing, then the colleague who drew it. The clock is running.</td>
    <td valign="top"><img src="docs/images/step-4.jpg" alt="Two winner cards: sharpest eye and best portrait"><br><b>Celebrate.</b> One prize for the sharpest eye, one for the portrait that most colleagues recognised.</td>
  </tr>
</table>

## The game

![The game board: drawings on the left, profile photos on the right, and the first guesses linked](docs/images/board.jpg)

It works on a phone too, in English, Dutch and Portuguese. Add photos of colleagues who didn't draw, as decoys, if you want to make it harder.

### After closing time

Then the best part starts: the results show the winners, the rankings and **who got mixed up with whom**. Each arrow goes from the real artist to the person everyone thought it was. The ducks are the decoys.

<p align="center"><img src="docs/images/mixups.jpg" width="620" alt="Arrows between faces that show whose drawing was taken for someone else"></p>

### Ready to print

<table>
  <tr>
    <td width="50%"><img src="docs/images/sheet.jpg" alt="The drawing sheet, with a 15 by 15 cm frame"></td>
    <td width="50%"><img src="docs/images/poster.jpg" alt="The poster that explains the game in four steps"></td>
  </tr>
  <tr>
    <td align="center">The drawing sheet, with a line for consent</td>
    <td align="center">The poster, with your own dates and price</td>
  </tr>
</table>

## Try it in two minutes

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm run demo
```

Open http://localhost:8091 and log in with one of the codes in the terminal. The players are made up. To see the results, stop it and run `npm run demo:results`.

## Play it at your company

1. Click **Use this template** at the top of this page, and make your copy **private**.
2. Read the [playbook](docs/playbook.md): timeline, rules, how to ask for consent, and what to delete afterwards.
3. Follow the [setup guide](docs/setup.md). Fill in one file, add the photos and drawings, and put it online on your own server or on Netlify.

## Fair and private

Each company runs its own copy, so photos, names and answers stay with you.

- The browser never gets the answers. Drawings and photos have separate random names.
- Photos and drawings are only shown to someone who is logged in, while the game is open or after it closes.
- Every player sees the board in a different order.
- Results need a code. Set `resultsNeedCode` to `false` to show names and rankings to anyone with the link.
- Pictures are re-encoded, so location and camera data are gone.
- After 30 wrong codes in 10 minutes, an IP address has to wait.

## Licence

The code is under the [MIT licence](LICENSE). The playbook, the drawing sheet and the poster are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Playing for a good cause isn't a condition, but it is the whole idea.

The people in the pictures don't exist. For fonts and demo pictures, see [CREDITS.md](CREDITS.md).
