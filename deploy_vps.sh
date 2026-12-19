#!/usr/bin/env bash
set -e

VPS_IP="147.93.86.146"
VPS_PASS="Remixbrown18@"

echo "=================================================="
echo "🚀 [AudioDrop Push] Deploying latest updates to VPS ($VPS_IP)"
echo "=================================================="

echo "📦 1/4. Bundling Expo Web Application..."
(cd apps/mobile && npx expo export --platform web)

echo "🛠️ 2/4. Compiling API TypeScript..."
(cd apps/api && npm run build)

echo "📡 3/4. Syncing files to VPS..."
for i in {1..3}; do
  if sshpass -p "$VPS_PASS" rsync -avz --delete \
    --exclude 'node_modules' \
    --exclude 'apps/mobile/node_modules' \
    --exclude 'apps/api/node_modules' \
    --exclude '.git' \
    --exclude '.wwebjs_auth' \
    --exclude 'apps/mobile/android' \
    --exclude 'apps/mobile/ios' \
    -e "ssh -o StrictHostKeyChecking=no -o ConnectTimeout=15 -o ServerAliveCountMax=5" \
    ./ root@$VPS_IP:/var/www/audiodrop/; then
    echo "✅ Sync successful."
    break
  fi
  echo "⚠️ Sync attempt $i failed, retrying in 2 seconds..."
  sleep 2
done

echo "🔄 4/4. Reloading services on VPS..."
sshpass -p "$VPS_PASS" ssh -o StrictHostKeyChecking=no -o ConnectTimeout=15 -o ServerAliveInterval=5 root@$VPS_IP "
  cd /var/www/audiodrop
  bash deploy_code.sh
"

echo "=================================================="
echo "🎉 [AudioDrop Push] PUSH SUCCESSFUL!"
echo "🌐 Web App:  https://audiodrop.cloud  (http://$VPS_IP)"
echo "📱 Admin QR: https://api.audiodrop.cloud/whatsapp/qr (http://$VPS_IP/whatsapp/qr)"
echo "=================================================="
