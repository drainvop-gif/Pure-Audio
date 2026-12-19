import React from "react";
import { Ionicons } from "@expo/vector-icons";

type IconProps = {
  color?: string;
  size?: number;
};

function makeIcon(name: React.ComponentProps<typeof Ionicons>["name"]) {
  return function Icon({ color = "#111827", size = 24 }: IconProps) {
    return <Ionicons name={name} color={color} size={size} />;
  };
}

export const AudioWaveform = makeIcon("pulse-outline");
export const Building2 = makeIcon("business-outline");
export const Check = makeIcon("checkmark-outline");
export const CheckCircle2 = makeIcon("checkmark-circle-outline");
export const Clock3 = makeIcon("time-outline");
export const CreditCard = makeIcon("card-outline");
export const FileAudio = makeIcon("musical-notes-outline");
export const Home = makeIcon("home-outline");
export const InformationCircle = makeIcon("information-circle-outline");
export const LogOut = makeIcon("log-out-outline");
export const MessageCircle = makeIcon("logo-whatsapp");
export const PauseCircle = makeIcon("pause-circle-outline");
export const PlayCircle = makeIcon("play-circle-outline");
export const Plus = makeIcon("add-outline");
export const ShieldCheck = makeIcon("shield-checkmark-outline");
export const Trash2 = makeIcon("trash-outline");
export const Upload = makeIcon("cloud-upload-outline");
export const User = makeIcon("person-outline");
export const Video = makeIcon("videocam-outline");
export const XCircle = makeIcon("close-circle-outline");
