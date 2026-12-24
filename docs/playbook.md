# Playbook

*Ook in het [Nederlands](draaiboek.md).*

You need one organiser, a pack of black markers, printed sheets, a shoebox and about three weeks. A game with 10 to 20 drawings works well. With more, the board gets busy, and guessing takes longer.

## Timeline

| When | What |
| --- | --- |
| 3 weeks before | Pick the charity, the date and the prizes. Fill in `config.json`. Print the sheets and the poster. |
| 2 weeks before | Launch. Put the sheets, markers and shoebox in a busy spot. |
| 1 week before | Remind people. Announce how many drawings you have. |
| 2 to 3 days before | Close the shoebox. Scan the drawings, collect the photos, prepare the game and test it. |
| 1 day before | Send every player their code. |
| Game day | The game is open, for example from 8:00 to 16:00. |
| After closing | Everyone sees the results. Hand out the prizes and announce the amount raised. |
| Within 2 weeks | Delete the photos, drawings and answers. |

## Ask for consent

Photos of colleagues are personal data. Ask first, and make it easy to say no.

- **People who draw** tick the box on the sheet. Without a tick, their drawing is not in the game.
- **People who only guess** also appear on the board with their photo. Ask them when they sign up.
- **Decoys** are colleagues who didn't draw. They make the game harder, but use their photo only if they said yes.
- Tell everyone what you use, who sees it and when you delete it. If someone changes their mind, take them out.

Check with whoever handles privacy in your company. This playbook is not legal advice.

## The rules

1. Draw yourself in the frame, with a black marker. No name, initials or text.
2. Don't show your drawing to anyone, not on game day either.
3. In the game, match each drawing to a colleague. Each photo can be used once.
4. Your own drawing is already matched. It counts as one right answer once you play.
5. Your time runs from Start until "I'm done". If you open the board again, even just to look, the clock continues, and the break counts too.

**Sharpest eye:** the most right matches. With a tie, the shortest time wins.

**Best self-portrait:** one point for every colleague who recognised you, one for playing, plus any bonus points you give in `players.csv`.

## Tips

- Give a bonus point to people who hand in early. It gets the first drawings in.
- Hang up a few drawings without names, with permission, to make others curious.
- The organiser knows the answers, so set `can_win` to 0 for yourself.
- Is there a tie for best self-portrait? Let the finalists draw the same subject, such as the company mascot, and have everyone vote.
- Handle payments separately, for example with a QR code next to the shoebox. The game doesn't process money.

## Afterwards

- [ ] Run `npm run wipe -- --yes` on the computer you used.
- [ ] Used Netlify? Delete the project there.
- [ ] Used a server? Delete the whole folder, backups included.
- [ ] Delete the scans and photos you collected in mail, chat and shared folders.
- [ ] Give the drawings back, or ask if you may hang them up.
