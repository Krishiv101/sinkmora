# Legal notes for Sinkmora

**I'm not a lawyer, and this isn't legal advice.** It's a record of what was done to keep this project clean, and what still needs a professional's eyes before a public or commercial launch.

## 1. Copyright: borrowing the game ideas is fine

Sinkmora was inspired by two existing games: a color-memory game (recreate a briefly shown color with sliders) and a seven-prompt trivia game where your score converts to ocean depth. In the US, copyright protects expression, not ideas. The US Copyright Office says the idea for a game, its name, and the methods for playing it are not protected by copyright. That covers mechanics like these:

- show something, hide it, ask the player to recreate it
- HSB sliders, Delta E scoring
- seven rounds
- points converted to meters, with 1 accuracy point = 10 m and a 7,000 m maximum

What *is* protected is the specific expression: code, art, text, sound, music and distinctive presentation. This project copies none of that:

| Area | What this project uses |
|---|---|
| Code | Written from scratch for this project. |
| Art | Logo, diver, companions, frames, icons and ocean scene are original SVG/canvas drawings in `client/src/components`. No images are downloaded or traced. |
| Sound | Every sound and the finale music are synthesized live with the Web Audio API (`client/src/lib/audio.ts`). No audio files or samples. |
| Text | All UI copy, item names, bot names and taglines are original. |
| Fonts | Bricolage Grotesque, IBM Plex Sans and IBM Plex Mono, all under the SIL Open Font License 1.1. That license allows bundling in commercial software but not selling the fonts on their own. |
| Libraries | 95 production packages, all permissive (MIT, ISC, BSD-3-Clause, 0BSD, OFL-1.1). The full list is in `THIRD_PARTY_NOTICES.md`. |

Do and don't:

- **Don't** use the other games' names in your product name, logo, app-store listing or ads. Don't say or imply you're affiliated with them. The codebase never mentions them.
- **Don't** copy their screens, wording, colors or layouts if you add features later.
- **Do** keep `THIRD_PARTY_NOTICES.md` with any distribution.
- Dev-only tools (Vitest, esbuild, embedded-postgres, etc.) are not shipped to players.

## 2. Trademark: the name was chosen to avoid conflicts

**No name can be guaranteed 100% lawsuit-proof.** Anyone can send a demand letter, web searches can't see every unregistered business worldwide, and only a professional clearance search gives real assurance. What can be done is to pick a name with no conflicts visible anywhere, which is the lowest-risk position available. That's what **Sinkmora** is.

### How the name was picked (Dec 2026)

Each candidate was searched for exact matches on the web, in trademark records, in app stores and on Steam/itch.io. Rejected names, and why:

| Candidate | Problem found |
|---|---|
| DEEP DIVE | Live registration in Class 9 (Reg. 4404241); DEEP DIVE INTERACTIVE filed for video games; pending DEEPDIVE |
| Mavion | Live registration MAVION, INC. in Class 41/42 (Reg. 2948180) |
| Glimdeep | Steam game *Glimmerdeep*; Android trivia app *Krillion Trivia: Glimmer Deep* |
| Merrowmind | Steam game *Merrow: Eternal Realms* (underwater mermaid game) |
| Fathomly | Crowded "Fathom" family, including dive-equipment and diving apps |
| Plumbright, Plumbo, Plumora | Plumbing brand; Steam game *Plumbo*; Plumora app and businesses |
| Benthiq, PelagIQ | ESA seafloor software BENTHIQ; PelagIQ LLC fishing app |
| Murkle, Delvo, Nauvo, Sounderly, Sinkwise, Kelpwise, Tidequill, Bathymo, Abyzzle | Existing game, company, app, place name or handle |

**Sinkmora returned zero exact matches.** There were no trademarks, games, apps or companies under that name. The nearest thing found was a YouTube music channel called "Sinkora", which is a different word in an unrelated field. Sinkmora is an invented word ("sink" + "memora", memory). Invented words get the strongest trademark protection and are the least likely to collide with anyone.

### Recommended next steps (cheap insurance)

1. **Claim the name now.** Register the domain (`sinkmora.com` / `.gg` / `.io`) and social handles before you announce the game.
2. **File your own trademark** for SINKMORA in Class 9 (game software) and Class 41 (providing online games). Filing gives you a nationwide priority date and makes you the one with rights.
   - A US filing is a few hundred dollars per class in government fees.
   - A trademark attorney can run a full clearance search first, covering state registrations, common-law use and international records. That's the only way to get closer to "certain".
3. **Rename quickly if you ever need to.** The name lives in:
   - `shared/src/brand.ts`
   - `client/index.html`
   - the `Logo` component in `client/src/components/Art.tsx`
4. **Keep the logo as is.** It's a plumb bob on a sounding line, not a diving helmet, so it stays clear of a helmet design mark that was filed for video games (Serial 99403379). The in-game diver's helmet is a character, not a brand mark.

## 3. Privacy and players

The game stores:

- a nickname
- a random login token (only its SHA-256 hash is kept on the server)
- scores, pearls, unlocks and a friend list

The token is stored in the browser's `localStorage`. There are no ads, analytics, third-party trackers or cookies.

Before a public launch:

- **Privacy policy.** Write a short one that says what you store and why, and how to ask for deletion.
- **Children.** If players under 13 in the US could use it, COPPA applies. Under-16s in parts of the EU/UK fall under GDPR / Age Appropriate Design Code rules. The simplest path is an age gate or terms that restrict the age, and collecting nothing beyond a nickname.
- **Names on public leaderboards.** Names are cleaned up (2–16 letters/numbers), but there is no profanity list yet. Add terms to `BLOCKED_NAME_TERMS` in `server/src/app.ts`, or plug in a moderation service.
- **Deletion.** No delete-account button exists yet (listed in the README as unfinished). You may need one for GDPR requests.

## 4. Money and virtual currency

Pearls can only be earned through play. They can't be bought, sold, traded or cashed out, and nothing is random-reward (no loot boxes). That keeps you clear of gambling and loot-box rules.

If you ever sell Pearls or cosmetics for real money, revisit:

- app-store payment rules
- consumer law on virtual currency (refunds, price display)
- loot-box laws in some countries, if anything randomized is added

## 5. Your own license

The root `package.json` says `"license": "UNLICENSED"`, meaning all rights are reserved by you. If you want to open-source it, pick a license (MIT is common) and add a `LICENSE` file. The third-party licenses above allow either choice.
