# 🎙️ AudioDrop

> **Drop a video, receive a WhatsApp voice note.**  
> AudioDrop transforms short videos into native WhatsApp voice notes (Push-to-Talk audio) delivered directly to user WhatsApp chats using an admin WhatsApp client powered by `whatsapp-web.js`.

---

## ⚡ 100% Clear System Architecture & Flow

AudioDrop operates on a decoupled monorepo architecture:
- **Mobile Client (`apps/mobile`)**: Built with React Native & Expo Router. Generates activation links and handles video pickers & status tracking.
- **API Engine (`apps/api`)**: Node.js, Express, Prisma, BullMQ, FFmpeg transcoding engine, and an embedded `whatsapp-web.js` headless WhatsApp client.
- **Shared Contracts (`packages/shared`)**: Shared TypeScript domain models & API types.

```
                  +-----------------------------------+
                  |   Admin Phone (WhatsApp App)     |
                  +-----------------------------------+
                                    |
                    (1. Admin scans QR code once)
                                    v
+------------------+     +----------------------------------+     +-------------------+
|  Mobile User     |     |   AudioDrop API Server           |     |  PostgreSQL /     |
|  (Expo Mobile)   |     |   (Node.js + whatsapp-web.js)    |     |  Redis & Storage  |
+------------------+     +----------------------------------+     +-------------------+
         |                                |                                 |
         | (2. Requests Activation Code)  |                                 |
         |------------------------------->|                                 |
         |                                |                                 |
         | (3. Opens WhatsApp with code)  |                                 |
         |===============================>| (Admin WhatsApp receives text)  |
         |  "Activation Code: <XXXX>"     |-------------------------------->|
         |                                | (Verifies sender & links user)  |
         |                                |<--------------------------------|
         | (4. Auto Welcome Reply sent)   |                                 |
         |<===============================|                                 |
         |                                |                                 |
         | (5. Uploads short video)       |                                 |
         |------------------------------->| (Extracts OGG Opus via FFmpeg)  |
         |                                |-------------------------------->|
         | (6. Converted Voice Note)      | (Stores audio & enqueues job)   |
         |<===============================|                                 |
         |  (Delivered as native PTT)     |                                 |
         +--------------------------------+---------------------------------+
```

---

## 🔄 End-to-End User & System Flows

### Flow A: Admin Pairing Flow (One-Time Setup)
```
[Start API] ──► [Launch Headless Chromium] ──► [Generate Pairing QR Code]
                                                          │
   ┌──────────────────────────────────────────────────────┴──────────────────────────────────────────────────────┐
   │                                                                                                             │
   ▼                                                                                                             ▼
[Terminal ASCII QR]                                                                              [Browser QR Page]
"Scan QR in CLI output"                                                                 "http://localhost:4000/whatsapp/qr"
   │                                                                                                             │
   └──────────────────────────────────────────────────────┬──────────────────────────────────────────────────────┘
                                                          │
                                                          ▼
                                            [Admin Scans Linked Devices]
                                                          │
                                                          ▼
                                    [Session Saved in .wwebjs_auth Directory]
                                                          │
                                                          ▼
                                          🟢 Admin Client State: READY
```

### Flow B: User Account Verification Flow
```
1. User enters phone number (+2348012345678) in AudioDrop app.
2. AudioDrop creates hashed activation code in DB & builds `wa.me` link:
   https://wa.me/<ADMIN_PHONE>?text=Activation%20Code:%20%3Ccode%3E
3. App redirects user to WhatsApp with prefilled message:
   "Activation Code: <uvMPz4SueppnbrofXdJP>
    *Do not Edit this code! Press Send to register!*"
4. User taps Send.
5. Admin WhatsApp client (whatsapp-web.js) intercepts incoming message:
   - Extracts sender phone number & activation code.
   - Compares bcrypt hash with DB records.
   - Links user account & marks status as VERIFIED.
6. Admin WhatsApp client instantly replies:
   "🎉 Welcome to AudioDrop! Your phone number has been verified successfully.
    Videos you convert will be delivered straight to this chat as voice notes."
```

### Flow C: Video Transcoding & Voice Note Delivery Flow
```
1. User picks a short video file (< 5 mins for free tier).
2. Video is uploaded to AudioDrop storage (`/uploads/videos` or S3).
3. BullMQ queue worker triggers FFmpeg transcoding:
   ffmpeg -i input-video -vn -acodec libopus -b:a 32k -f ogg voice-note.ogg
4. AudioDrop passes the local `.ogg` file path to `whatsapp-web.js`:
   client.sendMessage(chatId, MessageMedia.fromFilePath(voiceNotePath), { sendAudioAsVoice: true });
5. User receives a native WhatsApp Push-to-Talk (PTT) voice note in their chat!
```

---

## 🌐 Live VPS Infrastructure & DNS Configuration

AudioDrop is fully deployed and configured on Hostinger VPS:

### VPS Server Details
| Property | Value |
| :--- | :--- |
| **Server IPv4** | `147.93.86.146` |
| **Hostname** | `srv1855692.hstgr.cloud` |
| **Location** | United Kingdom - Manchester |
| **OS** | Ubuntu 22.04 LTS (Kernel 5.15) |
| **SSH User** | `root` |
| **SSH Password** | `Remixbrown18@` |
| **Web Root** | `/var/www/audiodrop` |

### Required DNS A Record Mappings
Point your domain DNS records at your domain registrar (e.g. Hostinger / Cloudflare) to the VPS IP address `147.93.86.146`:

| Record Type | Host / Subdomain | Target IP | Description |
| :--- | :--- | :--- | :--- |
| **A Record** | `@` (`audiodrop.cloud`) | `147.93.86.146` | Live Expo Web App Frontend |
| **A Record** | `api` (`api.audiodrop.cloud`) | `147.93.86.146` | Node.js Engine & Admin QR Endpoint |
| **A Record** | `www` (`www.audiodrop.cloud`) | `147.93.86.146` | Redirects to root domain |

### Live Endpoints & Download Links
- 🌐 **Web Application (Domain)**: [https://audiodrop.cloud](https://audiodrop.cloud)
- 🌐 **Web Application (Direct IP)**: [http://147.93.86.146](http://147.93.86.146)
- 📱 **Admin QR Pairing Code (Domain)**: [https://api.audiodrop.cloud/whatsapp/qr](https://api.audiodrop.cloud/whatsapp/qr)
- 📱 **Admin QR Pairing Code (Direct IP)**: [http://147.93.86.146/whatsapp/qr](http://147.93.86.146/whatsapp/qr)
- 📦 **Download Release APK**: [http://147.93.86.146/audiodrop-release.apk](http://147.93.86.146/audiodrop-release.apk)
- 💓 **API Health Status**: [http://147.93.86.146/health](http://147.93.86.146/health)

---

## 🛠️ Complete Setup Guide (From Scratch)

### Prerequisites

Ensure you have installed:
- **Node.js**: v20.x or higher
- **npm**: v10.x or higher
- **FFmpeg**: Installed locally (`ffmpeg -version`) or accessible via system PATH
- **Docker** *(Optional, for Postgres & Redis)*: `docker compose`

---

### Step 1: Clone & Install Dependencies

```bash
# Clone repository & enter workspace directory
cd "Pure Audio"

# Install all monorepo dependencies (bypasses browser download issues)
PUPPETEER_SKIP_DOWNLOAD=true npm install
```

---

### Step 2: Environment Configuration

Create `.env` files for both API and Mobile apps:

#### API Environment (`apps/api/.env`)
```env
NODE_ENV=development
DEMO_MODE=false
PORT=4000
APP_URL=http://localhost:8081
API_URL=http://localhost:4000
CORS_ORIGIN=*

# Database & Cache
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/audio_drop
REDIS_URL=redis://localhost:6379

# Authentication Secrets
JWT_ACCESS_SECRET=dev-access-secret-change-me-123456
JWT_REFRESH_SECRET=dev-refresh-secret-change-me-123456
OTP_DEV_CODE=123456

# Optional Storage (falls back to local ./uploads directory in dev)
# S3_ENDPOINT=
# S3_REGION=auto
# S3_BUCKET=audio-drop
# S3_ACCESS_KEY_ID=
# S3_SECRET_ACCESS_KEY=
# S3_PUBLIC_BASE_URL=

# FFmpeg binary path (if ffmpeg is in your system PATH, use "ffmpeg")
FFMPEG_PATH=ffmpeg
```

#### Mobile Environment (`apps/mobile/.env`)
```env
EXPO_PUBLIC_API_URL=http://localhost:4000
EXPO_PUBLIC_DEMO_MODE=false
```

---

### Step 3: Start Infrastructure & Database (Optional Docker Setup)

If using Docker for PostgreSQL & Redis:
```bash
docker compose up -d
npm --workspace apps/api run prisma:migrate
```

---

### Step 4: How to Scan Your Number as Admin (Step-by-Step)

This is how you link your admin WhatsApp phone to act as the server for AudioDrop:

1. **Start the API Server**:
   ```bash
   npm run dev:api
   ```
2. **Observe Terminal Output**:
   You will see the AudioDrop initialization banner and an ASCII QR code rendered right in your terminal window:
   ```text
   ==================================================
   [AudioDrop] WhatsApp Admin Pairing QR Code:
   Scan this QR code with the admin WhatsApp account:
   
   ▄▄▄▄▄▄▄ ▄  ▄▄ ▄▄▄▄▄▄▄
   █ ▄▄▄ █ ▀█ ▄█ █ ▄▄▄ █
   █ ███ █ ▀▀▀ █ █ ███ █
   ...
   Or view QR in browser at http://localhost:4000/whatsapp/qr
   ==================================================
   ```
3. **Alternatively, Open in Browser**:
   Open [http://localhost:4000/whatsapp/qr](http://localhost:4000/whatsapp/qr) in any browser to see a styled, self-refreshing QR code webpage.
4. **Scan with Admin Phone**:
   - Open WhatsApp on your Admin Phone.
   - Go to **Settings** ➔ **Linked Devices**.
   - Tap **Link a Device**.
   - Point your camera at the QR code in the terminal or browser.
5. **Pairing Confirmation**:
   - The terminal will display:
     ```text
     [AudioDrop] WhatsApp Admin client authenticated successfully.
     [AudioDrop] WhatsApp Admin client is READY to handle activation messages and send voice notes!
     ```
   - Session credentials are stored locally in `.wwebjs_auth/`. Subsequent server restarts will automatically resume session without requiring a rescan.

---

### Step 5: Start Mobile App & Run Full Test

1. **Start Mobile Development Server**:
   ```bash
   npm run dev:mobile
   ```
2. **Open App**:
   - Launch on iOS Simulator, Android Emulator, Expo Go on your mobile device, or press `w` for Expo Web (`http://localhost:8081`).
3. **Verify Phone Number**:
   - Enter a test user phone number (e.g., `+2348012345678`).
   - Tap **Open WhatsApp**.
   - Send the pre-formatted activation message to your Admin WhatsApp number.
   - Observe immediate welcome reply from Admin WhatsApp.
4. **Convert Video**:
   - Select a video file from your device library.
   - Tap **Convert Audio**.
   - Watch real-time processing screen.
   - Check the destination WhatsApp chat: your extracted audio will arrive as an interactive **native WhatsApp voice note**!

---

## 📡 API Reference & Admin Monitoring

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `GET /health` | `GET` | API Health status (`service: "audio-drop-api"`). |
| `GET /whatsapp/status` | `GET` | Returns current admin WhatsApp status (`initializing`, `qr_required`, `ready`). |
| `GET /whatsapp/qr` | `GET` | Renders styled HTML QR code page for admin pairing. |
| `POST /auth/whatsapp-activation/start` | `POST` | Generates activation code & `wa.me` deep link for user phone. |
| `GET /auth/whatsapp-activation/:id` | `GET` | Polls verification status of user activation code. |
| `POST /videos/upload` | `POST` | Uploads raw video file for transcoding. |
| `POST /conversions` | `POST` | Enqueues video-to-audio conversion job. |

---

## ❓ Troubleshooting & FAQs

#### Q1: What if the QR Code expires before I can scan it?
> The browser page (`http://localhost:4000/whatsapp/qr`) automatically reloads every 15 seconds. If scanning fails, refresh the browser page or check the latest terminal output.

#### Q2: How do I unpair or log out the Admin WhatsApp session?
> Delete the `./.wwebjs_auth` directory inside `apps/api` and restart `npm run dev:api`. The server will generate a fresh QR code.

#### Q3: Why does `sendAudioAsVoice: true` matter?
> Without `sendAudioAsVoice: true`, WhatsApp sends audio files as attachment documents (`.ogg` download links). With AudioDrop, `whatsapp-web.js` converts the Opus payload into a native WhatsApp **voice note waveform** with Push-to-Talk playback controls directly in chat!

#### Q4: How do I run typechecks and production builds?
```bash
# Type check all workspaces
npm run typecheck

# Production build of API engine
npm --workspace apps/api run build
```

---

*AudioDrop — Built with TypeScript, Expo Router, Express, BullMQ, FFmpeg, and `whatsapp-web.js`.*
