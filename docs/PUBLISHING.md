# Publishing on GitHub

[Back to the main page](../README.md)

This guide is for the project owner.

## What to upload

Upload everything **inside** the `ewidchat` folder, including names that start with a dot (`.github`, `.env.example`, `.gitignore`, `.gitattributes`, `.dockerignore`). Don't upload the ZIP file itself.

**Never upload `.env`**, not even an empty one. `.env.example` is the blank settings file for other people. Never add private PDFs.

**Use GitHub Desktop or Git, not drag-and-drop on the website.** The website takes at most 100 files at a time, and this project has more. Drag-and-drop also doesn't apply `.gitignore`.

## Before the first upload

The web addresses use the GitHub username `ShabanBaig` and the repository name `ewidchat`. If yours are different, change them in `README.md`, `package.json`, `docs/GETTING-STARTED.md` and this guide.

## Option 1: GitHub Desktop

Button names may differ a little between versions.

The safety check also needs [Node.js](https://nodejs.org) and [Git](https://git-scm.com/downloads) installed on your computer. GitHub Desktop alone may not be enough. Open a new terminal after installing them.

1. Install [GitHub Desktop](https://desktop.github.com) and sign in.
2. Choose **File**, then **Add local repository**, and select the `ewidchat` folder.
3. When it says the folder isn't a Git repository, choose the link to create one. Don't add a README, `.gitignore` or license there. Create the repository.
4. **Before publishing**, open a terminal in the folder and run `npm run safe-to-push`. Stop if it reports a problem.
5. Select **Publish repository**. Choose private or public with the **Keep this code private** box.

## Option 2: Git commands

Create an **empty** repository on GitHub (no README, `.gitignore` or license). Then, in the project folder:

```bash
git init
git add .
git status
npm run safe-to-push
git commit -m "EwidChat 1.0.0"
git branch -M main
git remote add origin https://github.com/ShabanBaig/ewidchat.git
git push -u origin main
```

In the `git status` list, `.env` must **not** appear. If `npm run safe-to-push` reports a problem, stop and don't commit.

If Git asks who you are, run these with your own details, then commit again:

```bash
git config user.name "Your Name"
git config user.email "you@example.com"
```

For each later change:

```bash
git add .
npm run safe-to-push
git commit -m "Describe your change"
git push
```

Continue only if the safety check passes. It knows common key formats and the secrets in your `.env`. It can't recognise every possible secret, so also look at the list of files yourself.

**If a key is ever uploaded, revoke it at the provider and make a new one.** If a password is uploaded, change it. Deleting the file isn't enough, because Git keeps history.

## After the upload

- **Tests:** open the **Actions** tab. The workflow runs the safety check and the tests. It needs no API key.
- **Description:** next to **About**, add: "Chat with your PDFs. Answers cite source pages, or say they don't know."
- **Security reports** (public repositories): go to **Settings**, then **Advanced Security**, and enable **Private vulnerability reporting** ([GitHub's guide](https://docs.github.com/en/code-security/how-tos/report-and-fix-vulnerabilities/configure-vulnerability-reporting/configure-for-a-repository)).

## Make a release

On your repository page, open **Releases** and draft a new release. Create the tag `v1.0.0`, copy the notes from `CHANGELOG.md`, and publish it. GitHub adds the source code downloads automatically.

For later versions, update `CHANGELOG.md` and the `version` in `package.json` first.

## Can other people change my project?

They **can't change your repository** unless you give them access. In a public repository, other people can view it and fork it on GitHub.

## Your license

The `LICENSE` file is **PolyForm Strict 1.0.0**. It allows noncommercial use. It doesn't give permission to change or share the code. It isn't an open-source license, so don't call the project open source.

- A business, including a paying client, needs a separate **commercial license** from you. Put it in writing, and include permission to change the code if they need branding or other changes.
- If you want others to be allowed to change and share the code for noncommercial purposes, compare [PolyForm Noncommercial 1.0.0](https://spdx.org/licenses/PolyForm-Noncommercial-1.0.0.html) instead.
- Check that the name in `LICENSE` is your correct legal name.
- Keep `THIRD-PARTY-NOTICES.md` and the license files under `public/vendor/`.

This isn't legal advice. Ask a lawyer before relying on a license for paid work.
