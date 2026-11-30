\<div align="center">\
\
\# EwidChat\
\
\### Ask questions about your PDFs. Get answers with source-page citations.\
\
\*\*EwidChat is a document question-answering app that grounds its answers in your PDFs, checks quoted evidence, and says “I don't know” when it cannot support an answer.\*\*\
\
[![CI]\(https\://github.com/ShabanBaig/ewidchat/actions/workflows/test.yml/badge.svg?branch=main)]\(https\://github.com/ShabanBaig/ewidchat/actions/workflows/test.yml)\
[![Node.js 22+]\(https\://img.shields.io/badge/Node.js-22%2B-339933?logo=nodedotjs&logoColor=white)]\(https\://nodejs.org/)\
[![License: PolyForm Strict]\(https\://img.shields.io/badge/License-PolyForm%20Strict%201.0.0-blue)]\(LICENSE)\
[![Source available]\(https\://img.shields.io/badge/Source-Available-informational)]\(LICENSE)\
\
[Get started]\(#quick-start) · [See screenshots]\(#screenshots) · [Read the guides]\(#documentation) · [License]\(#license)\
\
\</div>\
\
\---\
\
\## See EwidChat\
\
![EwidChat showing a question, an answer with source-page references, and a highlighted quote]\(docs/images/chat-light.png)\
\
\*The screenshots use the included fictional sample handbook. The displayed answer is a demonstration, not a live AI response.\*\
\
\## What it does\
\
Upload PDF documents, ask questions in everyday language, and review answers alongside the source pages and highlighted quotes used as evidence.\
\
\- \*\*Answers with citations:\*\* statements include file and page references that open the source page.\
\- \*\*Evidence checks:\*\* the server checks that each quoted passage exists in the cited source. A second AI check reviews whether the quote supports the statement.\
\- \*\*Honest unknowns:\*\* unsupported statements are removed; when no supported answer remains, EwidChat says \*\*“I don't know.”\*\*\
\- \*\*Multiple AI providers:\*\* use Anthropic, OpenRouter, Google Gemini, OpenAI, or another compatible service.\
\- \*\*Simple local setup:\*\* Node.js 22 or newer; no database, build step, or \`npm install\` required.\
\- \*\*Password and usage controls:\*\* shared-password protection, per-minute limits, and a daily question limit.\
\- \*\*Responsive interface:\*\* light mode, dark mode, and a phone layout.\
\
\> \*\*Important:\*\* AI can still misread a real quote. Always open the cited page and verify important information yourself.\
\
\## Screenshots\
\
\| Light mode | Dark mode |\
\|---|---|\
\| ![EwidChat in light mode]\(docs/images/chat-light.png) | ![EwidChat in dark mode]\(docs/images/chat-dark.png) |\
\
\| Sign-in screen | Phone layout |\
\|---|---|\
\| ![EwidChat password screen]\(docs/images/login.png) | \<img src="docs/images/chat-phone.png" alt="EwidChat on a phone" width="260"> |\
\
\## Quick start\
\
\### Requirements\
\
\- Windows, macOS, or Linux\
\- [Node.js 22 or newer]\(https\://nodejs.org/)\
\- An API key from one supported AI provider. Providers may charge for usage; set a spending limit with your provider.\
\
\### 1. Download the project\
\
\- \*\*ZIP:\*\* select \*\*Code → Download ZIP\*\* on this GitHub page, then extract the archive.\
\- \*\*Git:\*\*\
\
&#x20; \`\`\`bash\
&#x20; git clone https\://github.com/ShabanBaig/ewidchat.git\
&#x20; cd ewidchat\
&#x20; \`\`\`\
\
\### 2. Create your private settings file\
\
Open a terminal in the project folder (the folder containing \`package.json\`). Then create \`.env\` from the example:\
\
\*\*Windows (Command Prompt):\*\*\
\
\`\`\`bat\
copy .env.example .env\
\`\`\`\
\
\*\*macOS / Linux:\*\*\
\
\`\`\`bash\
cp .env.example .env\
\`\`\`\
\
Open \`.env\` in a text editor. Add your API key to \*\*one\*\* provider section, then save. Keep real keys and passwords in \`.env\` only. \*\*Never commit or share \`.env\`.\*\*\
\
\### 3. Set a password and start\
\
\`\`\`bash\
npm run password\
npm run check\
npm start\
\`\`\`\
\
Copy the generated password and keep it somewhere safe. Open [http\://localhost:3000]\(http\://localhost:3000) in your browser and enter the password. Keep the terminal running while you use EwidChat; press \`Ctrl + C\` to stop it.\
\
You do not need to run \`npm install\` for this project.\
\
\*\*First time using EwidChat?\*\* Follow the complete [Getting Started guide]\(docs/GETTING-STARTED.md) for step-by-step instructions on Windows, macOS, and Linux.\
\
\## How to use it\
\
1\. Open EwidChat and unlock it with your app password.\
2\. Try an example question using the fictional sample handbook.\
3\. Select \*\*Add your PDFs\*\* or drag PDF files into the upload area. Adding your own PDFs removes the sample.\
4\. Ask a question about the documents.\
5\. Select a \*\*file · page\*\* citation to open the source page and inspect the highlighted quote.\
6\. Use \*\*Copy\*\*, \*\*New chat\*\*, \*\*View\*\*, \*\*Stop\*\*, and \*\*Lock\*\* as needed.\
\
For the full walkthrough and limits, see the [User Guide]\(docs/USER-GUIDE.md).\
\
\## How answer checking works\
\
1\. The browser extracts text from each PDF page.\
2\. Your question and extracted document text are sent to your EwidChat server when you ask a question.\
3\. Small document collections are read completely. Larger collections are searched for relevant passages first.\
4\. The AI drafts statements with supporting quotes.\
5\. The server removes statements whose quotes do not appear in the cited passage. A loosely copied quote can receive one retry under the same check.\
6\. A second AI check reviews whether each quote supports its statement and answers the question.\
7\. EwidChat returns the supported answer, a partial answer, or \*\*“I don't know.”\*\*\
\
An error does not become an unchecked answer. However, AI checks are not a guarantee of correctness; verify important answers against the original PDF.\
\
\## Privacy, security, and limits\
\
\- PDF files stay in the visitor's browser. Extracted text and the question are sent to your EwidChat server and then to the selected AI provider (through OpenRouter if configured).\
\- The server does not save documents or questions. Your hosting provider, proxy, or AI provider may have its own data handling and logging policies.\
\- There is one shared app password, not individual user accounts. Anyone with the password can use the configured AI account and its credits.\
\- Use HTTPS when hosting publicly. Never use no-password mode on a hosted server or behind a tunnel/proxy.\
\- Set an AI-provider spending limit. The app's daily question count resets when the server restarts.\
\- Scanned PDFs need OCR before upload. Tables, columns, and right-to-left text may not be read accurately.\
\- Current limits: 40 MB and 800 pages per PDF; up to 20 files, 2,000 pages, about 5 million characters and 8 MB per question; up to 4 questions at once.\
\- Chat and uploaded files are cleared when the page reloads.\
\- This project has \*\*not\*\* had an independent security audit.\
\
Read [How It Works]\(docs/HOW-IT-WORKS.md) for the full data-flow explanation and [Security]\(SECURITY.md) for responsible reporting.\
\
\## AI providers and configuration\
\
EwidChat supports:\
\
\| Provider | \`.env\` key | Provider value (when selecting among multiple keys) |\
\|---|---|---|\
\| Anthropic | \`ANTHROPIC_API_KEY\` | \`anthropic\` |\
\| OpenRouter | \`OPENROUTER_API_KEY\` | \`openrouter\` |\
\| Google Gemini | \`GEMINI_API_KEY\` | \`gemini\` |\
\| OpenAI | \`OPENAI_API_KEY\` | \`openai\` |\
\| Other OpenAI-compatible service | \`CUSTOM_API_KEY\` | \`custom\` |\
\
You can select a model and configure the password, host, port, request limits, and retrieval settings in \`.env\`. See the complete [Configuration Guide]\(docs/CONFIGURATION.md) before changing advanced settings.\
\
\## Documentation\
\
\| Guide | Contents |\
\|---|---|\
\| [Getting Started]\(docs/GETTING-STARTED.md) | Download, requirements, setup, first run, and updates |\
\| [User Guide]\(docs/USER-GUIDE.md) | Login, PDF uploads, asking questions, citations, and controls |\
\| [Configuration]\(docs/CONFIGURATION.md) | API keys, providers, models, password, and environment settings |\
\| [How It Works]\(docs/HOW-IT-WORKS.md) | Answer verification, privacy, data flow, limits, project structure, and tests |\
\| [Hosting and Deployment]\(docs/DEPLOYMENT.md) | Node.js platforms, VPS with Nginx, and Docker |\
\| [Troubleshooting]\(docs/TROUBLESHOOTING.md) | Common setup, login, PDF, provider, and hosting problems |\
\| [Publishing on GitHub]\(docs/PUBLISHING.md) | Repository setup, safe publishing, releases, and owner guidance |\
\| [Security Policy]\(SECURITY.md) | How to report a vulnerability and respond to leaked credentials |\
\| [Contributing]\(CONTRIBUTING.md) | How to report bugs and suggest ideas under the project license |\
\| [Changelog]\(CHANGELOG.md) | Version history |\
\| [Third-party Notices]\(THIRD-PARTY-NOTICES.md) | Notices and licenses for included third-party software |\
\
\## Run checks\
\
The automated test suite uses a mock AI provider and does not need a real API key:\
\
\`\`\`bash\
npm test\
\`\`\`\
\
Check local environment settings without printing their values:\
\
\`\`\`bash\
npm run check\
\`\`\`\
\
To test your own provider key and model, run:\
\
\`\`\`bash\
npm run live-test\
\`\`\`\
\
This makes approximately 18–25 real AI calls and may incur provider charges. The browser end-to-end test has separate Python and Playwright requirements; see [How It Works → Tests]\(docs/HOW-IT-WORKS.md#tests).\
\
\## Hosting\
\
EwidChat needs a Node.js server process that stays running. It can be hosted on a Node.js application platform, VPS, or Docker host. \*\*GitHub Pages and PHP-only shared hosting cannot run the server.\*\* Serverless hosting requires code changes.\
\
Public hosting requires HTTPS, a strong app password, and private environment-variable settings on the host. Follow the [Deployment Guide]\(docs/DEPLOYMENT.md). Its live-hosting, Docker, and Nginx steps have not yet been tested on a live server.\
\
\## Project structure\
\
\`\`\`text\
ewidchat/\
├── .github/             # GitHub Actions workflow and issue templates\
├── docs/                # Setup, usage, configuration, deployment, and help\
│   └── images/          # README and guide screenshots\
├── lib/                 # Core logic, environment handling, AI providers\
├── public/              # Browser app, styles, sample PDF, bundled PDF.js\
├── scripts/             # Check, password, safety, and live-test commands\
├── test/                # Automated tests and test scenarios\
├── server.js            # Node.js application server\
├── .env.example         # Blank environment-variable template\
├── Dockerfile           # Docker image definition\
├── LICENSE              # PolyForm Strict 1.0.0 terms\
└── README.md\
\`\`\`\
\
\## License and permitted use\
\
EwidChat is \*\*source-available, not open source\*\*. The repository is licensed under the [PolyForm Strict License 1.0.0]\(LICENSE), copyright 2026 Shaban Baig.\
\
\- Noncommercial use is permitted under the license terms.\
\- Commercial use, including use by a business, requires a separate commercial license from the owner.\
\- The license does not grant permission to modify or redistribute the project.\
\- Included third-party components retain their own licenses; see [Third-party notices]\(THIRD-PARTY-NOTICES.md).\
\
GitHub's platform terms may allow users to view or fork a public repository on GitHub; that does not grant additional rights under the project's license. Read the full [LICENSE]\(LICENSE) before using EwidChat. For commercial licensing questions, contact the owner privately rather than posting confidential details in a public issue.\
\
\---\
\
\<div align="center">\
\
\*\*EwidChat · Chat with your PDFs, with sources.\*\*\
\
[Back to top]\(#ewidchat)\
\
\</div>\
&#x20;
