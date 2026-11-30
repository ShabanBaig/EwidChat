# Security

## Reporting a problem

Please don't post security problems, keys or private documents in a public issue.

Open the repository's **Security** tab and select **Report a vulnerability**. If you don't see that button, private reporting isn't turned on. Open an issue that only asks the owner for a private way to contact them, without any details.

## If a key or password leaks

1. Revoke the API key at your provider and create a new one.
2. Change `APP_PASSWORD` and restart the app.
3. Check your provider's usage page.

Deleting the file from GitHub is not enough.

## Scope

One shared password, no user accounts, and limits held in memory for one server process.
This project has not had an independent security audit. See [Security and privacy](docs/HOW-IT-WORKS.md#security-and-privacy).
