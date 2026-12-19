import axios from "axios";
import pkg from "whatsapp-web.js";
import qrcode from "qrcode";
import qrcodeTerminal from "qrcode-terminal";
import fs from "fs";
import path from "path";
import { getPublicApiUrl } from "../config/env.js";
import { completeWhatsAppUserActivation } from "./whatsappService.js";

const { Client, LocalAuth, MessageMedia } = pkg;

export type WhatsAppClientState = "initializing" | "qr_required" | "authenticated" | "ready" | "disconnected";

let clientInstance: InstanceType<typeof Client> | null = null;
let clientState: WhatsAppClientState = "initializing";
let latestQrCode: string | null = null;
let latestQrDataUrl: string | null = null;

export function getWhatsAppStatus() {
  return {
    status: clientState,
    qrCode: latestQrCode,
    qrDataUrl: latestQrDataUrl,
    pairedPhone: getAdminPhoneNumber()
  };
}

export function getAdminPhoneNumber(): string | null {
  if (!clientInstance || clientState !== "ready") return null;
  const widUser = (clientInstance.info as any)?.wid?.user;
  if (widUser) return widUser.replace(/\D/g, "");
  return null;
}

export function initWhatsAppClient() {
  if (clientInstance) return clientInstance;

  console.log("[AudioDrop] Initializing whatsapp-web.js client for admin WhatsApp number...");

  const candidatePaths = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/chromium-browser",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/google-chrome",
    "/snap/bin/chromium"
  ].filter((p): p is string => Boolean(p && fs.existsSync(p)));

  const executablePath = candidatePaths[0];
  console.log(`[AudioDrop] WhatsApp Puppeteer executable path resolved: ${executablePath || "default bundled puppeteer"}`);

  try {
    clientInstance = new Client({
      authStrategy: new LocalAuth({ dataPath: "./.wwebjs_auth" }),
      puppeteer: {
        headless: true,
        ...(executablePath ? { executablePath } : {}),
        args: [
          "--no-sandbox",
          "--disable-setuid-sandbox",
          "--disable-dev-shm-usage",
          "--disable-accelerated-2d-canvas",
          "--no-first-run",
          "--no-zygote",
          "--disable-gpu",
          "--disable-software-rasterizer"
        ]
      }
    });

    clientInstance.on("qr", async (qr) => {
      clientState = "qr_required";
      latestQrCode = qr;
      try {
        latestQrDataUrl = await qrcode.toDataURL(qr);
      } catch (err) {
        latestQrDataUrl = null;
      }

      console.log("\n==================================================");
      console.log("[AudioDrop] WhatsApp Admin Pairing QR Code:");
      console.log("Scan this QR code with the admin WhatsApp account:");
      qrcodeTerminal.generate(qr, { small: true });
      console.log("Or view QR in browser at http://localhost:3000/whatsapp/qr");
      console.log("==================================================\n");
    });

    clientInstance.on("authenticated", () => {
      clientState = "authenticated";
      latestQrCode = null;
      latestQrDataUrl = null;
      console.log("[AudioDrop] WhatsApp Admin client authenticated successfully.");
    });

    clientInstance.on("ready", () => {
      clientState = "ready";
      latestQrCode = null;
      latestQrDataUrl = null;
      console.log("[AudioDrop] WhatsApp Admin client is READY to handle activation messages and send voice notes!");
    });

    clientInstance.on("disconnected", (reason) => {
      clientState = "disconnected";
      latestQrCode = null;
      latestQrDataUrl = null;
      console.warn(`[AudioDrop] WhatsApp Admin client disconnected: ${reason}`);
      clientInstance = null;
    });

    const processedMsgIds = new Set<string>();

    const handleIncomingMessage = async (msg: any) => {
      if (!msg || !msg.body || msg.fromMe) return;
      const msgId = msg.id?._serialized || `${msg.from}_${msg.timestamp}`;
      if (processedMsgIds.has(msgId)) return;
      processedMsgIds.add(msgId);
      if (processedMsgIds.size > 500) {
        const first = processedMsgIds.values().next().value;
        if (first) processedMsgIds.delete(first);
      }

      console.log(`[AudioDrop] Incoming WhatsApp message from ${msg.from}: "${msg.body.slice(0, 80)}"`);

      let senderPhone: string | null = null;
      const rawFrom = String(msg.author || msg.from || "");

      // Priority 1: Standard chats ending with @c.us (e.g. "2348145252265@c.us")
      if (rawFrom.includes("@c.us")) {
        const cleanDigits = rawFrom.split("@")[0].replace(/\D/g, "");
        if (cleanDigits.length >= 8) {
          senderPhone = `+${cleanDigits}`;
        }
      }

      // Priority 2: Contact number from contact.getContact()
      if (!senderPhone) {
        try {
          const contact = await msg.getContact();
          if (contact?.number) {
            const digits = contact.number.replace(/\D/g, "");
            if (digits.length >= 8) {
              senderPhone = `+${digits}`;
            }
          } else if (contact?.id?.server === "c.us" && contact?.id?.user) {
            const digits = contact.id.user.replace(/\D/g, "");
            if (digits.length >= 8) {
              senderPhone = `+${digits}`;
            }
          }
        } catch (contactErr) {
          console.warn("[AudioDrop] Contact resolution via getContact() skipped:", contactErr);
        }
      }

      // Priority 3: Fallback raw digits if not @lid
      if (!senderPhone && !rawFrom.includes("@lid")) {
        const cleanNumber = rawFrom.split("@")[0].replace(/\D/g, "");
        if (cleanNumber.length >= 8) {
          senderPhone = `+${cleanNumber}`;
        }
      }

      if (!senderPhone) {
        console.warn(`[AudioDrop] Could not resolve international phone number for message from ${msg.from}`);
        return;
      }

      // Auto-correct Cape Verde 238 country code typo to Nigeria 234 if applicable
      if (senderPhone.startsWith("+23814")) {
        senderPhone = "+234" + senderPhone.slice(5);
      }

      const isActivationMsg = /Activation Code:/i.test(msg.body) || /<[A-Za-z0-9_-]{10,}>/.test(msg.body);
      if (!isActivationMsg) {
        // Do not auto-respond to arbitrary chat messages, greetings, or non-activation text
        return;
      }

      console.log(`[AudioDrop] Processing WhatsApp activation code for verified sender: ${senderPhone}`);
      try {
        const user = await completeWhatsAppUserActivation(senderPhone, msg.body);
        const activePhone = user?.phone || senderPhone;

        await msg.reply(
          `🎉 *Welcome to AudioDrop!*\n\nYour WhatsApp number (${activePhone}) has been verified successfully. Return to AudioDrop to start converting videos into voice notes!`
        );
        console.log(`[AudioDrop] Successfully activated user for ${activePhone}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Activation failed";
        console.error(`[AudioDrop] Failed activation for ${senderPhone}:`, message);
      }
    };

    clientInstance.on("message", handleIncomingMessage);
    clientInstance.on("message_create", handleIncomingMessage);

    clientInstance.initialize().catch((err) => {
      console.error("[AudioDrop] Error initializing whatsapp-web.js client:", err);
      clientState = "disconnected";
    });
  } catch (error) {
    console.error("[AudioDrop] Failed to instantiate WhatsApp client:", error);
    clientState = "disconnected";
  }

  return clientInstance;
}

export async function sendWhatsAppStatusNotice(targetPhone: string, text: string) {
  if (clientState !== "ready" || !clientInstance) return;
  const cleanPhone = targetPhone.replace(/\D/g, "");
  if (!cleanPhone) return;
  const chatId = `${cleanPhone}@c.us`;
  try {
    await clientInstance.sendMessage(chatId, text);
  } catch (err) {
    console.warn(`[AudioDrop] Status notice to ${chatId} skipped:`, err);
  }
}

let vaultGroupId: string | null = null;

async function getOrCreateVaultGroup(): Promise<string | null> {
  if (vaultGroupId) return vaultGroupId;
  if (!clientInstance || clientState !== "ready") return null;

  try {
    const chats = await clientInstance.getChats();
    const existingGroup = chats.find((c) => c.isGroup && (c.name === "AudioDrop Conversions" || c.name === "AudioDrop Vault"));
    if (existingGroup) {
      vaultGroupId = existingGroup.id._serialized;
      return vaultGroupId;
    }

    console.log("[AudioDrop] Creating dedicated WhatsApp Vault Group 'AudioDrop Conversions'...");
    const result = await clientInstance.createGroup("AudioDrop Conversions", []);
    const createdId = typeof result === "string" ? result : (result as any)?.gid?._serialized || (result as any)?.id?._serialized;
    if (createdId) {
      vaultGroupId = createdId;
      console.log(`[AudioDrop] Created dedicated WhatsApp Vault Group: ${vaultGroupId}`);
      return vaultGroupId;
    }
  } catch (err) {
    console.warn("[AudioDrop] Vault Group resolution/creation notice:", err);
  }
  return null;
}

export async function sendVoiceNoteMedia(targetPhone: string, localFilePathOrUrl: string, publicDownloadUrl?: string) {
  let cleanPhone = targetPhone.replace(/\D/g, "");
  if (!cleanPhone) {
    throw new Error("Invalid destination phone number for WhatsApp voice note transmission");
  }

  if (clientState !== "ready" || !clientInstance) {
    console.error(`[AudioDrop] WhatsApp Admin client is not ready (current state: '${clientState}'). Visit https://api.audiodrop.cloud/whatsapp/qr to pair the admin WhatsApp account.`);
    throw new Error(`WhatsApp Admin service is not paired or connected (state: ${clientState}). Please pair QR code at /whatsapp/qr`);
  }

  // Generate candidates for JID resolution (auto-correcting 238 country code typos to 234)
  const candidatePhones: string[] = [];
  if (cleanPhone.startsWith("23814")) {
    candidatePhones.push("234" + cleanPhone.slice(3));
  }
  candidatePhones.push(cleanPhone);

  let chatId = `${candidatePhones[0]}@c.us`;
  let resolvedJid = false;

  for (const cand of candidatePhones) {
    try {
      const isRegistered = await clientInstance.isRegisteredUser(cand);
      if (isRegistered) {
        const numberId = await clientInstance.getNumberId(cand);
        if (numberId?._serialized) {
          chatId = numberId._serialized;
          resolvedJid = true;
          console.log(`[AudioDrop] Resolved registered WhatsApp JID for ${cand}: ${chatId}`);
          break;
        }
      }
    } catch (lookupErr) {
      console.warn(`[AudioDrop] JID lookup failed for candidate ${cand}:`, lookupErr);
    }
  }

  if (!resolvedJid) {
    console.warn(`[AudioDrop] No registered JID returned via lookup. Defaulting send to ${chatId}`);
  }

  let media: InstanceType<typeof MessageMedia>;
  if (fs.existsSync(localFilePathOrUrl)) {
    const stat = fs.statSync(localFilePathOrUrl);
    if (stat.size === 0) {
      throw new Error(`Voice note file is empty (0 bytes): ${localFilePathOrUrl}`);
    }
    const b64data = fs.readFileSync(localFilePathOrUrl, { encoding: "base64" });
    media = new MessageMedia("audio/ogg", b64data, null as any, null as any);
  } else if (localFilePathOrUrl.startsWith("http://") || localFilePathOrUrl.startsWith("https://")) {
    const resp = await axios.get(localFilePathOrUrl, { responseType: "arraybuffer" });
    const b64data = Buffer.from(resp.data).toString("base64");
    media = new MessageMedia("audio/ogg", b64data, null as any, null as any);
  } else {
    throw new Error(`Voice note file does not exist on server: ${localFilePathOrUrl}`);
  }

  const rawName = path.basename(localFilePathOrUrl.split("?")[0]);
  const defaultOpusFileName = rawName.endsWith(".opus") ? rawName : `${rawName}.opus`;

  // Configure clean WhatsApp PTT voice note metadata (audio/ogg with null filename for PTT waveform mode)
  media.mimetype = "audio/ogg";
  media.filename = null as any;
  delete (media as any).filename;
  delete (media as any).filesize;

  let sentMessage: any = null;
  // Primary Attempt: Native WhatsApp PTT Voice Note (Active Push-To-Play waveform player)
  try {
    sentMessage = await clientInstance.sendMessage(chatId, media, { sendAudioAsVoice: true });
    console.log(`[AudioDrop] Native Push-To-Play WhatsApp Voice Note delivered successfully to ${chatId}`);
  } catch (pttErr: any) {
    console.warn(`[AudioDrop] Primary PTT send notice: ${pttErr?.message || pttErr}. Retrying PTT delivery...`);
    try {
      media.filename = null as any;
      delete (media as any).filename;
      sentMessage = await clientInstance.sendMessage(chatId, media, { sendAudioAsVoice: true });
      console.log(`[AudioDrop] Secondary PTT delivered successfully to ${chatId}`);
    } catch (secondaryErr: any) {
      console.error(`[AudioDrop] Voice Note PTT delivery attempt for ${chatId} failed:`, secondaryErr);
      throw new Error(`WhatsApp voice note delivery failed for ${targetPhone}: ${secondaryErr?.message || secondaryErr}`);
    }
  }

  // Also send .opus file + download link to dedicated Vault Group
  try {
    const groupJid = await getOrCreateVaultGroup();
    if (groupJid) {
      delete (media as any).filename;
      media.mimetype = "audio/ogg; codecs=opus";
      await clientInstance.sendMessage(groupJid, media, { sendAudioAsVoice: true });
      const downloadUrl = publicDownloadUrl || (localFilePathOrUrl.startsWith("http") ? localFilePathOrUrl : null);
      if (downloadUrl) {
        await clientInstance.sendMessage(
          groupJid,
          `🎙️ *AudioDrop Voice Note Vault*\n📱 Phone: ${targetPhone}\n📄 File: ${defaultOpusFileName}\n🔗 .opus Download Link:\n${downloadUrl}`
        );
      }
      console.log(`[AudioDrop] Dispatched voice note + download link to Vault Group (${groupJid})`);
    }
  } catch (groupErr) {
    console.warn("[AudioDrop] Group dispatch notice:", groupErr);
  }

  return { providerMessageId: sentMessage?.id?.id ?? `wwebjs-${Date.now()}` };
}
