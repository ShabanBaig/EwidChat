# Settings

[Back to the main page](../README.md)

Settings live in the file `.env`, next to `server.js`. On a hosting platform, use its **environment variables** or **secrets** settings.

**After any change, restart the app:** press `Ctrl + C`, then run `npm start`.

`npm run check` shows what the app can read. It never prints your keys or password.

## API keys

Fill in **one** section. If you fill in several keys, set `PROVIDER` to choose one.

| Provider | Key line | `PROVIDER` | Default model |
|---|---|---|---|
| Anthropic | `ANTHROPIC_API_KEY` | `anthropic` | `claude-sonnet-5-5` |
| OpenRouter | `OPENROUTER_API_KEY` | `openrouter` | `anthropic/claude-sonnet-5.5` |
| Google Gemini | `GEMINI_API_KEY` | `gemini` | `gemini-3.8-flash` |
| OpenAI | `OPENAI_API_KEY` | `openai` | `gpt-6.2-sol` |
| Other | `CUSTOM_API_KEY` | `custom` | you choose |

For large libraries, a quick model writes search keywords: `claude-haiku-5-5` (Anthropic), `anthropic/claude-haiku-5.5` (OpenRouter), `gemini-3.8-flash` (Gemini) and `gpt-6-luna` (OpenAI).

## Change the AI model

Write the exact model name on your provider's line, then restart:

| Provider | Line |
|---|---|
| Anthropic | `ANTHROPIC_MODEL=` |
| OpenRouter | `OPENROUTER_MODEL=` |
| Google Gemini | `GEMINI_MODEL=` |
| OpenAI | `OPENAI_MODEL=` |
| Other | `CUSTOM_MODEL=` |

Leave it empty to use the default. When you set your own model, it also writes the search keywords unless you set `QUICK_MODEL`.

Copy model names from your provider's model page, because names change over time. Your account needs access to the model. After a change, run `npm run live-test` (paid).

## Other OpenAI-compatible services

The service must accept `POST <CUSTOM_BASE_URL>/chat/completions` with a Bearer key. The address must start with `https://`, unless the service runs on your own computer.

```ini
PROVIDER=custom
CUSTOM_API_KEY=your-key
CUSTOM_BASE_URL=https://your-service.example/v1
CUSTOM_MODEL=exact-model-name
```

For a model on your own computer, use its local address, such as `http://localhost:PORT/v1` (replace `PORT`), and any word without spaces, in plain English characters, as the key (such as `local`). If the model has a small context window, lower `FULL_READ_KB` (for example `40`). Some services and small models don't follow the reply format well.

## Password

There is one shared password. There are no usernames or admin accounts.

You can choose your own password **or** make a random one. To type your own, put it in `.env` with nothing after it, then restart:

```ini
APP_PASSWORD="your own long password"
```

For Docker, leave out the quotes. Or use a command:

| You want | Command |
|---|---|
| A new random password | `npm run password` |
| Your own password (12 or more characters) | `npm run password -- "your own long password"` |
| **No password**, on your own computer only | `npm run password -- off` |
| Turn the password on again | `npm run password` |

In your own password, don't use `"`, `$`, `!`, `%`, backticks or backslashes. Your terminal may change them before the app gets them. Your terminal may also keep a typed password in its history. A random password is shown once and saved in `.env`.

**No password** sets `HOST=127.0.0.1` and `ALLOW_NO_PASSWORD=true`. The app then refuses other host names and requests with proxy headers. **Never use it on a hosted server or behind a tunnel**, because outside visitors can look local.

To do it by hand:

```ini
APP_PASSWORD=
ALLOW_NO_PASSWORD=true
HOST=127.0.0.1
```

Capital letters matter. Spaces at the start or end are ignored. If a correct password is rejected, see [Troubleshooting](TROUBLESHOOTING.md#a-correct-password-is-rejected).

## All other settings

| Name | Default | Meaning |
|---|---|---|
| `HOST` | `127.0.0.1` | Use `0.0.0.0` for Docker and hosting platforms |
| `PORT` | `3000` | Most platforms set this for you |
| `RATE_LIMIT_PER_MINUTE` | `10` | Questions per visitor IP address per minute |
| `DAILY_LIMIT` | `200` | Questions per day for the whole server (UTC day; resets on restart) |
| `TRUST_PROXY` | `false` | `true` only behind your own reverse proxy |
| `VOICE` | `true` | `false` hides the voice buttons. See [Use your voice](USER-GUIDE.md#use-your-voice) |
| `FULL_READ_KB` | `300` | Libraries up to this much text are read completely (20 to 600) |
| `EFFORT` | empty | `low`, `medium` or `high`, for models that support it |
| `QUICK_MODEL` | provider default | Writes search keywords for large libraries |
| `MODEL_TIMEOUT_MS` | `180000` | Time limit for each model call, in milliseconds |

A value already set in your computer or host settings is used **instead of** the one in `.env`.

One question usually makes 2 model calls, and sometimes 3 or 4. The app limits count questions, not money. **Set a spending limit with your provider too.**

## Better accuracy

- Use a strong model. Compare models using your own documents, including questions whose answer isn't there.
- Try `EFFORT=high` if your model supports it. It is slower and can cost more.
- Raise `FULL_READ_KB` so more text is read completely. It costs more, and your model needs room for it.
- Add only the documents you need.
- Ask specific questions.
- Run OCR on scanned PDFs first.
