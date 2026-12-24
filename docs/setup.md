# Set up your own game

What you need: [Node.js](https://nodejs.org) 22.13 or newer, and someone who isn't afraid of a terminal.

**Keep your copy private.** On GitHub, choose "Private" when you use the template. Photos, names and codes stay out of git anyway, but your `config.json` doesn't.

## Step by step

Start with the [playbook](playbook.md): timeline, consent, rules and what to delete afterwards. The technical part is short:

1. **Fill in `config.json`**: name, charity, opening hours, language (`en`, `nl` or `pt`). Include the time zone in the dates. `url` is the address of your game. It goes into every message, so fill in the real one before you send them. You can run step 4 again after you change it: the codes stay the same.
2. **Print** `/sheet` (the drawing sheet, `?n=15` for 15 copies) and `/poster` from the demo, at 100% scale. They use the texts and dates from `config.json`.
3. **Run `npm run prepare-game`** once. It makes `input/photos` and `input/drawings`. Put one photo and one scanned drawing per person in them, with the same file name: `First Last.jpg`. Scan only the inside of the frame.
4. **Run `npm run prepare-game` again.** It makes the game, plus a message with a personal code for every player in `private/messages.txt`.
5. **Test it** with `npm start -- --open-now`. The organiser page is `/admin`, and your code is in `private/admin.txt`. Afterwards, delete `private/state.json` to clear the test answers.
6. **Put it online**, see below, and send the messages.
7. **Afterwards**, run `npm run wipe -- --yes`.

## players.csv

Step 4 also makes `input/players.csv`. Edit it if you need to, then run `npm run prepare-game` again. Codes that you already sent stay the same.

| Column | Meaning |
| --- | --- |
| `plays` | 1 = gets a code and guesses. You can also set this for colleagues without a drawing. |
| `decoy` | 1 = a colleague without a drawing whose photo is on the board, to make it harder. Only with their OK. |
| `bonus` | Extra points for best self-portrait, for example 1 for an early bird. |
| `can_win` | 0 = plays, but can't win. Handy for the organiser, who knows the answers. |
| `language` | `en`, `nl` or `pt`, if it differs from `config.json`. |

## Put it online

### On a server in your company

The photos stay inside your company.

    npm start -- --host 0.0.0.0 --port 8091

Colleagues on the same network open `http://<server>:8091`. Without https, codes and photos cross the network unencrypted, so ask IT for an https proxy in front and add `--behind-proxy`. The answers are in `private/state.json`.

### On Netlify

You need a [Netlify](https://www.netlify.com) account. Create the project once:

    npx netlify-cli login
    npx netlify-cli sites:create

This shows the address and the project ID. Put the address in `config.json` as `url` and run `npm run prepare-game` again. Then put the game online:

    npm run build:netlify
    cd private/deploy
    npx netlify-cli deploy --prod --site <project ID>

To test first, build with `npm run build:netlify -- --test-minutes 60` and deploy **without** `--prod`. Then build again without that option.

Answers are stored in Frankfurt. The game's code runs with the photos in Netlify's default region, which is in the United States unless you pay for a plan where you can choose. If that's a problem for you, use your own server.

Expect about a second to log in or save a guess, because the code and the answers are on different continents.

Never connect a repository that contains `input/` or `private/`. Git ignores both folders, so keep it that way.

## Change it

- **Colours**: the `--accent-` values at the top of `public/base.css`.
- **Logo**: `public/assets/brand/`.
- **Texts**: English is in `public/index.html`, Dutch and Portuguese in `public/i18n.js`. The player messages are in `messages/`.
- **Tests**: `npm test`.
