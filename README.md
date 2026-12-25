# Priyam Kundu's portfolio

**Live at [voidkoji.github.io](https://voidkoji.github.io)**

[![A painted rooftop town with the name Priyam Kundu in the sky](site/media/share-priyam-kundu.jpg)](https://voidkoji.github.io)

An anime series about a first-year engineering student. The page is a painted rooftop town that lives through one day as you scroll. Each semester is a season, each finished thing is an episode, and photographs are the windows of a passing local train. Built with Claude. Plain HTML, CSS, JavaScript and WebGL, with no libraries and no build tools.

The rest of this page is for Priyam.

---

## 1. Set up the editor (once, 5 minutes)

The site is filled from **the Wardrobe**, an editor that runs on your own computer. No code needed.

1. Install **Node.js** from [nodejs.org](https://nodejs.org/en/download) (the LTS version) and **Git** from [git-scm.com](https://git-scm.com/downloads). Keep the default options in both.
2. Use the project folder you already have. It is connected to this repository. On a new computer, run `git clone https://github.com/Voidkoji/voidkoji.github.io` instead.
3. Double-click **start.bat** on Windows, or **start.command** on a Mac. (Mac: if it is blocked, right-click it and choose Open.) On Linux run `npm start`.

A black window opens and stays open while you work, and the Wardrobe opens in your browser.

## 2. Add things

| You want to | In the Wardrobe |
|---|---|
| Add photos | **Photos**, then drop them in. Each one is resized, its camera settings are filled in, and the hidden location is removed. The painted stand-ins disappear with your first photo. |
| Add a project, hackathon, win or certificate | **Episodes**, then Add an episode. |
| Move to a new semester | **Episodes**, then Heading and settings. Fill in the start date and the site changes over by itself on that day. |
| Add a skill, or move one to Unlocked | **Abilities**. |
| Switch a section on or off, or move it | Turn it on inside the section, and drag it by the dots in the menu. Reels, Notes and a Blank page are waiting in the closet. |
| Change the weather and colours | **Outfits**. |
| Undo something | **Publish**, then Older versions. |

Press **Save** (Ctrl+S). The mirror on the right shows the result.

## 3. Put your changes online

Open **Publish** in the Wardrobe and press **Publish**. About a minute later the change is on [voidkoji.github.io](https://voidkoji.github.io). The first time, sign in to GitHub when a window asks.

If it says GitHub has changes this computer does not have, open a terminal in this folder and run `git pull --rebase origin main`, then publish again. That happens after someone, or an AI, has changed the site from another place.

**Good to know**
- This repository is public, so anyone can read your files, including things you switched off or hid. Keep private things out of the Wardrobe.
- Hosting is GitHub Pages: free, no card, no expiry. It is already switched on.
- To use your own domain later, buy one and add it under Settings, Pages, Custom domain. Then put the new address into **You**, under When someone shares your site.

**Try a bigger change safely:** on GitHub, press the pencil, edit, then choose **Create a new branch and start a pull request** when you commit. The change waits there while GitHub checks it. A green tick means it is safe, so press **Merge pull request** and it goes live.

## 4. Edit from your phone

**At home:** close the black window, open a terminal in this folder and run `npm run phone`. It prints an address and a password. Open that address on your phone, on the same Wi-Fi, and add photos straight from the gallery. Use this on your own Wi-Fi only.

**From anywhere (optional):** host the same folder on Vercel, which has a free plan for personal projects. The editor then lives at `your-site.vercel.app/wardrobe/` and saves straight to this repository.

1. On GitHub: Settings, Developer settings, Personal access tokens, **Fine-grained tokens**. Make one that can see **only this repository**, with **Contents: Read and write**.
2. On [vercel.com](https://vercel.com) import the repository. Before you press Deploy, add three environment variables:
   - `GITHUB_REPO`: `Voidkoji/voidkoji.github.io`
   - `GITHUB_TOKEN`: the token from step 1
   - `WARDROBE_PASSWORD`: a long password only you know
3. After editing this way, run `git pull` in this folder before you edit on your computer again.

Never put the token or the password in any file here, in a chat, or in a screenshot. If one leaks, delete it on GitHub and make another.

## 5. Change how it looks or works

Open **CLAUDE.md**. It explains the whole project to an AI, and has ready-made requests you can paste into free Claude.

## If something goes wrong

- **The page is blank or says browsers block it:** you opened `index.html` directly. Use start.bat or start.command.
- **"The program is not running":** the black window was closed. Start it again. Nothing saved is lost.
- **A photo will not upload:** iPhones save HEIC files. Set Camera to Most Compatible, or export as JPEG.
- **The site did not change after Publish:** wait a minute, then press Ctrl+F5 on the site, because browsers keep the old page for up to ten minutes. If it is still old, open the Actions tab in this repository. A red mark there has the reason inside.
- **A red mark in the Actions tab after you edited a file on GitHub:** the site noticed a mistake and stayed as it was. Open the red run, then the red step. It names the file and what to fix, such as a missing comma, a wrong date or a picture that is not there.
- **You broke something in the code:** run `npm test`. It names what is wrong. GitHub also has every older version.

## What is in the box

```
content/     the words, one small file per section
site/        what visitors get
  media/     photos and project pictures
  outfits/   one file per outfit: colours, weather, clothes
  pieces/    one folder per section
  world/     the painting and the code that lights it
  wardrobe/  the editor
server/      the back end: saving, uploads, login, publishing
api/         the same back end, for Vercel
tests/       npm test
```

No libraries, no database and no build tools, so nothing here goes out of date by itself. The art was made for this site. The fonts are Reggae One, Zen Maru Gothic and Klee One, free under the SIL Open Font License (see `site/fonts/LICENSE.txt`).
