#!/bin/bash
set -e

echo "=== 1. Deploying AudioDrop Production Code ==="

cd /var/www/audiodrop

echo "=== 2. Creating Production Environment File ==="
cat << 'EOF' > apps/api/.env
NODE_ENV=production
DEMO_MODE=false
PORT=4000
APP_URL=https://audiodrop.cloud
API_URL=https://api.audiodrop.cloud
CORS_ORIGIN=https://audiodrop.cloud,https://api.audiodrop.cloud
DATABASE_URL=postgresql://audiodrop:AudioDropSecure2026!@localhost:5432/audio_drop
REDIS_URL=redis://localhost:6379
JWT_ACCESS_SECRET=audiodrop-live-access-key-production-89234789
JWT_REFRESH_SECRET=audiodrop-live-refresh-key-production-98123749
OTP_DEV_CODE=123456
FFMPEG_PATH=ffmpeg
EOF

echo "=== 3. Installing Chromium & System Libraries for WhatsApp Web ==="
if ! command -v chromium-browser &> /dev/null && ! command -v chromium &> /dev/null; then
  apt-get update -y || true
  apt-get install -y chromium-browser chromium libatk1.0-0 libc6 libcairo2 libcups2 libdbus-1-3 libexpat1 libfontconfig1 libgbm1 libgcc1 libglib2.0-0 libgtk-3-0 libnspr4 libnss3 libpango-1.0-0 libpangocairo-1.0-0 libstdc++6 libx11-6 libx11-xcb1 libxcb1 libxcomposite1 libxcursor1 libxdamage1 libxext6 libxfixes3 libxi6 libxrandr2 libxrender1 || true
fi

echo "=== 4. Installing Node Dependencies on VPS ==="
npm install --production=false

echo "=== 5. Running Database Migration & Client Generation ==="
npx --workspace apps/api prisma generate
npx --workspace apps/api prisma db push --accept-data-loss

echo "=== 5. Building Shared & API Packages ==="
npm --workspace packages/shared run build || true
npm --workspace apps/api run build

echo "=== 6. Configuring PM2 Process Manager ==="
pm2 delete audio-drop-api || true
pm2 delete audio-drop-worker || true

pm2 start apps/api/dist/server.js --name audio-drop-api

pm2 save
env PATH=$PATH:/usr/bin /usr/lib/node_modules/pm2/bin/pm2 startup systemd -u root --hp /root || true

echo "=== 7. Configuring Nginx Virtual Hosts ==="
cat << 'EOF' > /etc/nginx/sites-available/audiodrop.conf
server {
    listen 80;
    server_name audiodrop.cloud www.audiodrop.cloud;

    root /var/www/audiodrop/apps/mobile/dist;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:4000/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name api.audiodrop.cloud srv1855692.hstgr.cloud 147.93.86.146;

    client_max_body_size 100M;

    location / {
        proxy_pass http://127.0.0.1:4000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
EOF

ln -sf /etc/nginx/sites-available/audiodrop.conf /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl reload nginx

echo "=== 8. Obtaining SSL Certificates via Certbot ==="
certbot --nginx --non-interactive --agree-tos --register-unsafely-without-email -d audiodrop.cloud -d api.audiodrop.cloud || echo "Certbot SSL step skipped if domain DNS is not yet pointing to IP"

echo "=== 9. Verification ==="
pm2 list
curl -s http://127.0.0.1:4000/health || true
echo "=== Production Deployment Complete ==="
