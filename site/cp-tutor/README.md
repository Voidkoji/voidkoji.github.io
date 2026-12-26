# CP Tutor

A coach for Codeforces practice. Live at https://voidkoji.github.io/cp-tutor/

It is a plain web page. It asks free AI services (Gemini first, Groq as the backup) and reads public data from Codeforces. It does not use Claude, and there is nothing to pay or renew. Keys, conversations and progress stay in the browser.

| To change | File |
|---|---|
| How the coach teaches, hint levels, what it may say | `coach.js` |
| Which AI models it asks, how it picks problems | `brain.js` |
| Screens and buttons | `app.js` |
| Rounds, breaks, height, the balloon, sound | `flight.js` |
| The sky behind the page (it reuses `../world` and `../outfits`) | `sky.js` |
| Colours and layout | `style.css` |

To change something with a free chatbot, paste this file, then the file from the table, then what you want. Ask for the whole file back.

**If a model is retired** the tutor finds the current ones by itself. To use a different service, open Settings and fill in "Add another service".

**If every service is down** press "Copy to a chatbot" and carry on in any chatbot with the same rules.

**After changing a file,** raise the number after `?v=` in `index.html`, so browsers load the new version.
