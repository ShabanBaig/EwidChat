# Troubleshooting

[Back to the main page](../README.md)

**Start here:** run `npm run check` in the project folder. It points out common settings mistakes.

On a VPS set up as in the [hosting guide](DEPLOYMENT.md#b-vps-with-nginx), only the app's user can read `.env`. Run this instead, and check the log with `sudo journalctl -u ewidchat`:

```bash
cd /opt/ewidchat && sudo -u ewidchat /usr/bin/node scripts/check.js
```

## Starting the app

| Problem | Fix |
|---|---|
| `node` or `npm` is not recognised | Install Node.js, then open a new terminal |
| PowerShell says running scripts is disabled | Use Command Prompt (`cmd`), or type `npm.cmd` instead of `npm` |
| `npm` can't find `package.json` | Open the terminal in the folder that contains `package.json` |
| `No API key found` | Put a key in `.env`, not in `.env.example`. Check the name isn't `.env.txt` |
| `More than one API key is filled in` | Set `PROVIDER` |
| The safety check says Git was not found | Install [Git](https://git-scm.com/downloads) and open a new terminal |
| `Set APP_PASSWORD` | Run `npm run password` (or `npm run password -- off` on your own computer) |
| Port is already in use | Stop the other copy, or change `PORT` |
| The page doesn't open | Keep the terminal with `npm start` running. Open `http://localhost:3000`, using your `PORT` if you changed it |

## A correct password is rejected

You can type your own password into `.env`. You don't have to use `npm run password`. Write it like this, with 12 or more characters and nothing after it:

```ini
APP_PASSWORD="your own long password"
```

For Docker, leave out the quotes. These common mistakes cause problems: a note after an unquoted password, one extra quote mark, `;` at the end, `:` instead of `=`, a `#` at the start of the line, or editing `.env.example`. Also stop any older copy of the app that is still running, and restart after every change. Your browser may fill in an old saved password.


1. Run `npm run check`. It shows the password length. It also warns when a computer or host setting **replaces** the one in `.env`.
2. Run `npm run password` to make a new one, then restart the app.
3. Select **Show** on the login screen to see what you typed.
4. After 10 wrong tries, login locks for 10 minutes. Restarting the app clears the lock.
5. On a hosting platform, your computer's `.env` has no effect. Change `APP_PASSWORD` in the platform's settings and redeploy.

## Asking questions

| Message or problem | Fix |
|---|---|
| API key rejected | Check that the key belongs to that provider, then restart |
| No credit left | Add credit or check your quota at the provider |
| Model name not found | Check the spelling of your `..._MODEL` and `QUICK_MODEL` lines |
| Provider rejected the request | Read the server log. Clear `EFFORT` or lower `FULL_READ_KB` |
| Provider is rate limiting or has an error | Wait and try again |
| Reply was cut off or couldn't be read | Ask a narrower question, or use a stronger model |
| "I don't know", but the answer is there | Ask with the document's own words. Check the page has readable text |
| No readable text | The PDF is probably a scan. Run OCR on it |

## Voice

| Problem | Fix |
|---|---|
| No voice buttons | Check that `VOICE` isn't `false`, then restart. Use an up-to-date Chrome or Safari |
| "This browser can't take voice questions" | The browser has no speech recognition. Type instead; **Listen** may still work |
| "The microphone is blocked" | Allow the microphone for this site in the browser, and for the browser in your computer or phone settings. Online, use `https://` |
| "No microphone was found" | Connect or choose a microphone in your system settings |
| "This browser didn't allow speech recognition" | Check the browser's microphone and dictation settings. On Apple devices, check that Siri or Dictation is on. Or try Chrome |
| "The browser's speech service couldn't be reached" | Check your internet. Some browsers need it for voice |
| "This browser can't listen in that language" | Choose another **Voice language** |
| "I didn't hear anything" | Wait for **Listening**, then speak closer to the microphone |
| Voice input couldn't start | Close other apps using the microphone, reload, and try again |
| Wrong words | Choose the right language. Use the single microphone button to check words before asking |
| No sound | Turn up the volume, select **Listen**, and check that your device has a voice for the language |
| It hears itself or others | Use headphones in a quiet place |

## Hosting

| Problem | Fix |
|---|---|
| Works on your computer but not online | Set `HOST=0.0.0.0` on app platforms and read the platform log |
| "only accepts requests from its own computer" | Set a password |
| Large uploads fail behind Nginx | Add `client_max_body_size 9m;` |

## Still stuck?

[Open an issue](../../../issues). Include your system, Node.js version, provider name and the exact error. **Never include API keys, passwords, your `.env` file or private documents.**
