# EwidChat

**Chat with your PDFs, with sources.** Add documents and ask questions. Each statement in an answer links to a source page. When the answer isn't in your documents, EwidChat says **"I don't know"**.

![EwidChat showing an answer, its source page with the quote highlighted, and an "I don't know" reply](docs/images/chat-light.png)

*The pictures use the fictional sample handbook and a stand-in for the AI.*

## Features

- **Talk to your PDFs:** ask by voice, hear the answer and its source, or use turn-taking voice chat in [supported browsers](docs/USER-GUIDE.md#use-your-voice)
- **Live Talk:** real-time speech-to-speech conversation with interruption support, powered by OpenAI Realtime. Requires `OPENAI_API_KEY` and separate API usage; it is a general assistant and does not have access to uploaded PDFs or verified citations.
- **Source pages:** click a citation to open the page and see the quote
- **Checked answers:** each quote must exist in the document, then a second AI check reviews it. AI can still be wrong, so check important answers
- **Your own AI key:** Anthropic, OpenRouter, Google Gemini, OpenAI or another OpenAI-compatible service
- **Simple to run:** needs only Node.js 22 or newer. No `npm install`, database or build step
- **Password protection**, request limits, and light, dark and phone layouts
- **No outside page requests:** the PDF reader is included. Document text is sent to your server and your AI provider when you ask. Optional browser voice may use online speech services. Live Talk sends microphone audio directly to OpenAI over WebRTC

## Download

| Way | How |
|---|---|
| ZIP (easiest) | On this GitHub page, click **Code**, then **Download ZIP**, and unzip it |
| Git | `git clone https://github.com/ShabanBaig/ewidchat.git` |
| A numbered version | Open [Releases](../../releases), if the owner has published one |

## Quick start

1. Install [Node.js](https://nodejs.org) 22 or newer.
2. Open a terminal in the project folder (the one that contains `package.json`).
3. Make your settings file.

   Windows:

   ```bat
   copy .env.example .env
   ```

   macOS or Linux:

   ```bash
   cp .env.example .env
   ```

4. Open `.env` in a text editor. Paste your API key into **one** provider section and save.
5. Run these commands. The first makes your app password and shows it once. The second checks your settings. The third starts the app.

   ```bash
   npm run password
   npm run check
   npm start
   ```

6. Open <http://localhost:3000> and enter the password.

You need your own API key. AI providers may charge for each question.

New to this? Follow the [step-by-step setup guide](docs/GETTING-STARTED.md).

## Guides

| Guide | What is in it |
|---|---|
| [Getting started](docs/GETTING-STARTED.md) | Download, install and first run on Windows, Mac and Linux |
| [User guide](docs/USER-GUIDE.md) | Adding PDFs, asking questions, reading answers |
| [Settings](docs/CONFIGURATION.md) | API keys, changing the AI model, password, all options |
| [Hosting](docs/DEPLOYMENT.md) | Put it online with a Node.js platform, VPS or Docker |
| [Troubleshooting](docs/TROUBLESHOOTING.md) | Common errors and fixes |
| [How it works](docs/HOW-IT-WORKS.md) | "I don't know" checks, privacy, limits, project files |
| [Publishing](docs/PUBLISHING.md) | For the owner: upload to GitHub and release versions |

## More screenshots

| Dark mode | Phone | Login |
|---|---|---|
| ![Dark mode](docs/images/chat-dark.png) | <img src="docs/images/chat-phone.png" alt="Phone layout" width="220"> | ![Login screen](docs/images/login.png) |

## Project

- [Contributing](CONTRIBUTING.md): report problems or suggest changes
- [Security](SECURITY.md): report security problems
- [Changelog](CHANGELOG.md): what changed in each version

## License

EwidChat is **source-available, not open source**. It is licensed under the [PolyForm Strict License 1.0.0](LICENSE). Copyright 2026 Shaban Baig.

In short (the [LICENSE](LICENSE) text is what counts):

| | |
|---|---|
| Use for noncommercial purposes, such as personal study or hobby projects | Allowed |
| Use by schools, charities, public research and government bodies | Allowed |
| Commercial use, such as use in a business | Not allowed without a separate commercial license from the owner |
| Change the code or build new work from it | Not allowed by this license |
| Share or redistribute copies | Not allowed by this license |

GitHub's own terms still let people view and fork a public repository on GitHub. For commercial use, ask the owner through [Issues](../../issues) without posting private details.

Included third-party software keeps its own license. See [Third-party notices](THIRD-PARTY-NOTICES.md).
