# Getting started

[Back to the main page](../README.md)

## What you need

- A computer with Windows, macOS or Linux (so far the app has been tested only on Linux)
- [Node.js](https://nodejs.org) **22 or newer** (the LTS download is a good choice)
- An API key from one AI provider: Anthropic, OpenRouter, Google Gemini, OpenAI, or another OpenAI-compatible service

You get the key from your provider's website. Providers may charge for use, so set a spending limit there.

## 1. Download

**ZIP:** on the project's GitHub page, click **Code**, then **Download ZIP**. Unzip it. The folder is usually named `ewidchat-main`.

**Or with Git:**

```bash
git clone https://github.com/ShabanBaig/ewidchat.git
cd ewidchat
```

## 2. Open a terminal in the folder

Use the folder that contains `package.json`.

- **Windows:** open the folder in File Explorer, click the address bar, type `cmd`, press Enter.
- **macOS:** open **Terminal**, type `cd ` (with a space), drag the folder onto the window, press Enter.
- **Linux:** right-click in the folder and choose **Open in Terminal**, or use `cd`.

Check Node.js:

```bash
node --version
```

It must show `v22` or higher.

## 3. Create your settings file

| System | Create the file | Open it |
|---|---|---|
| Windows | `copy .env.example .env` | `notepad .env` |
| macOS | `cp .env.example .env` | `open -e .env` |
| Linux | `cp .env.example .env` | `nano .env` |

**Do the copy only once.** Doing it again replaces your settings.

Files whose names start with a dot can be hidden. In macOS Finder, press `Cmd + Shift + .` to show them.

## 4. Add your API key

Paste your key after the `=` in **one** section. For example, for Gemini:

```ini
GEMINI_API_KEY=paste-your-key-here
```

Leave the other keys empty, then save. The file must be named exactly `.env`, not `.env.txt`.

**Optional Live Talk:** to enable real-time voice conversation, also add `OPENAI_API_KEY=your-openai-key`. If you use a different provider for PDF answers, set `PROVIDER` to that provider's name (for example `PROVIDER=anthropic`) so EwidChat knows which key to use for document chat. Live Talk uses OpenAI Realtime separately and has separate usage charges.

Put real keys in `.env` only. **Never** put them in `.env.example`.

For other providers or a different model, see [Settings](CONFIGURATION.md).

## 5. Set a password

```bash
npm run password
```

Copy the password it shows and keep it somewhere safe. For your own password, or none on your own computer, see [Password](CONFIGURATION.md#password).

## 6. Check and start

```bash
npm run check
npm start
```

You don't need `npm install`.

Open <http://localhost:3000>. Keep the terminal open while you use the app. To stop it, press `Ctrl + C`. Next time, you only need `npm start`.

## 7. Try it

A fictional sample handbook is loaded. Click one of the example questions. Then add your own PDF; the sample is removed.

To test your key and model on 10 set scenarios, stop the app or open a second terminal and run:

```bash
npm run live-test
```

This makes about 18 to 25 real model calls, which your provider may charge for.

## Update to a new version

- **Git:** run `git pull`, then restart the app. Your `.env` stays.
- **ZIP:** download the new ZIP into a new folder, copy your old `.env` into it, then start it.

If something fails, see [Troubleshooting](TROUBLESHOOTING.md).
