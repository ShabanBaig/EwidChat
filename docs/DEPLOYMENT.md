# Hosting

[Back to the main page](../README.md)

> These steps have not yet been tried on a live server, Docker or Nginx. Test your setup before others use it.

You need hosting that runs a **Node.js server that stays on**.

| Hosting type | Works? |
|---|---|
| VPS or cloud server | Yes |
| Node.js app platform or Docker platform | Yes |
| GitHub Pages or other static hosting | **No**, it can't run the server |
| PHP-only shared hosting | **No** |
| Serverless functions (such as Vercel or Netlify functions) | Not without changing the code |

**Always use HTTPS** on a public address. Without it, your password and document text travel unencrypted.

On a server, use a password. Don't use the "no password" mode.

## A. Node.js app platform

1. Connect your GitHub repository.
2. Leave the build command empty. If one is required, use `npm install` (there are no packages to install).
3. Set the start command to `npm start`.
4. Choose Node.js 22 or newer.
5. Add these in the platform's environment settings:
   - your API key, such as `GEMINI_API_KEY`
   - `APP_PASSWORD` (12 or more characters)
   - `HOST=0.0.0.0`
6. Set the health check path to `/api/health`.

If the platform sets `PORT`, don't change it. Don't upload `.env`.

Keep `TRUST_PROXY=false` unless you know the platform's proxy adds the visitor IP as the last `X-Forwarded-For` entry. With `false`, visitors behind one proxy may share the per-minute limit and the wrong-password lock.

Run **one** copy of the app. Limits are held in memory.

## B. VPS with Nginx

This example is for a Linux server with systemd.

Copy the project to `/opt/ewidchat`. Create `/opt/ewidchat/.env` with your API key, `APP_PASSWORD`, `HOST=127.0.0.1` and `TRUST_PROXY=true`. Then protect it:

```bash
sudo useradd --system --no-create-home ewidchat
sudo chown ewidchat /opt/ewidchat/.env
sudo chmod 600 /opt/ewidchat/.env
```

Create `/etc/systemd/system/ewidchat.service`. Check your Node.js path with `which node`. A Node.js installed inside a home folder may not be usable by this user.

```ini
[Unit]
Description=EwidChat
After=network.target

[Service]
WorkingDirectory=/opt/ewidchat
ExecStart=/usr/bin/node server.js
User=ewidchat
Restart=on-failure
RestartSec=5
NoNewPrivileges=true

[Install]
WantedBy=multi-user.target
```

Start it. The last command shows the log; press `Ctrl + C` to leave it.

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now ewidchat
sudo journalctl -u ewidchat -f
```

Add this Nginx site with your domain. Then add HTTPS with a certificate tool such as Certbot.

```nginx
server {
    listen 80;
    server_name docs.example.com;
    client_max_body_size 9m;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_http_version 1.1;
        proxy_buffering off;
        proxy_read_timeout 600s;
    }
}
```

If another proxy or CDN is in front of Nginx, the last IP address will be that proxy's.

## C. Docker

Run these in the project folder, after creating `.env`:

```bash
docker build -t ewidchat .
docker run -d --name ewidchat --restart unless-stopped --env-file .env -e HOST=0.0.0.0 -p 127.0.0.1:3000:3000 ewidchat
```

For Docker, **don't put quotes** around values in `.env`. `npm run password` adds quotes around `APP_PASSWORD`, so remove them.

The app is then available only on that computer. Put an HTTPS proxy in front of it for public use.

## After you go online

1. Open `https://your-address/api/health`. It should show `{"ok":true}`.
2. Check that the password screen appears and a wrong password is refused.
3. Ask a question whose answer is in a document, and one whose answer isn't.
4. Set a spending limit with your AI provider.
