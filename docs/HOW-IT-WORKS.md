# How it works

[Back to the main page](../README.md)

## From PDF to answer

1. Your browser reads the text of each PDF page.
2. When you ask, the question and the text go to your EwidChat server.
3. A small library is read completely. For a large one, the app searches for the closest passages.
4. The AI model drafts statements, each with a quote.
5. The checks below run before you see the answer.

## How "I don't know" works

1. The model may reply that the documents don't state the answer.
2. Every statement needs a quote. The server removes it unless the quote is in the cited passage. If a quote was copied loosely, the model gets one retry under the same check.
3. A second AI check removes statements that the quote doesn't support or that don't answer the question.
4. If nothing remains, the answer is "I don't know". If an error happens, you see an error message, not an unchecked answer.

**It can still be wrong.** Both AI steps can misread a real quote. In a partial answer, the note about what is missing has no citation. Check important answers on the source page.

## Security and privacy

- There is one shared password and no user accounts. Anyone with the password can use your AI credit.
- **Set a spending limit with your provider.** The app's daily count resets on restart.
- PDF files stay in the visitor's browser. Their **extracted text** goes to your server and then to your AI provider (through OpenRouter, if you use it). Their data policies apply.
- The server doesn't save documents or questions, and its code doesn't log them. Provider error messages are logged. Your host or proxy may keep its own logs.
- The browser keeps the password in session storage for that tab.
- Limits are held in memory, so run one server process.
- Use HTTPS on a public address.
- The project has not had an independent security audit.

## Voice

Voice adds no new AI call and no key. The browser turns speech into text, the text goes through the same source checks as a typed question, and the browser reads the checked result aloud. The browser may use online services for both steps. The optional **Live Talk** feature is different: it uses OpenAI Realtime for direct speech-to-speech conversations over WebRTC. The microphone audio goes from the browser to OpenAI, not through the EwidChat server. The server creates a short-lived client secret; the standard OpenAI API key stays server-side. Live Talk is a general assistant and is not connected to the PDF source-checking pipeline. It requires `OPENAI_API_KEY`, uses the `gpt-realtime-2.1` model and has separate usage charges.

## Limits

- Scanned PDFs need OCR first. Tables, columns and right-to-left text may not be read well.
- Each file: up to 40 MB and 800 pages.
- Each question: up to 20 files, 2,000 pages, about 5 million characters and 8 MB of data. The question can be up to 2,000 characters.
- Up to 4 questions can run at once.
- Files and chat are cleared when the page reloads.

## Project files

| Path | What it is |
|---|---|
| `server.js` | Web server, password and limits |
| `lib/core.js` | Search, AI instructions and source checks |
| `public/voice.js` | Multilingual browser-based voice questions and spoken answers |
| `public/live.js` | Real-time speech-to-speech Live Talk over WebRTC |
| `lib/providers.js` | Connections to AI providers |
| `lib/env.js` | Reads the `.env` settings |
| `public/` | The web page, sample PDF and bundled PDF reader |
| `scripts/` | The `npm run` helper commands |
| `test/` | Automated tests |
| `docs/` | These guides |
| `.env.example` | Blank settings template. Safe to share only while keys and password are empty |
| `.env` | Your private settings. You create it. **Never share or upload it** |
| `Dockerfile` | Builds the Docker image |
| `.github/` | Automatic tests and issue forms |

## Tests

Logic and server tests use a fake AI and need no key:

```bash
npm test
```

To test your own key and model (this may cost money):

```bash
npm run live-test
```

### Browser test

This needs Python. Install the tools once. On Windows, type `python` instead of `python3`, and run the test with `python -X utf8 test/e2e.py`. So far it has been run only on Linux.

```bash
python3 -m pip install playwright reportlab
python3 -m playwright install chromium
python3 test/e2e.py
```

The voice browser tests use a pretend microphone and speaker. Real voice recognition has not been tested.

The automated tests check the app. They don't measure how good a live AI model is.
