// Server-only LiveKit token minting for voice channels. Both the web and
// mobile token endpoints validate membership, then call mintVoiceToken to sign
// a room-scoped access token. Requires LIVEKIT_API_KEY / LIVEKIT_API_SECRET and
// a LiveKit URL (NEXT_PUBLIC_LIVEKIT_URL or LIVEKIT_URL).

import "server-only";
import { AccessToken } from "livekit-server-sdk";

export function livekitUrl(): string {
  return process.env.NEXT_PUBLIC_LIVEKIT_URL || process.env.LIVEKIT_URL || "";
}

export function livekitConfigured(): boolean {
  return !!(process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET && livekitUrl());
}

/** Sign a LiveKit access token granting the user audio access to one room. */
export async function mintVoiceToken(opts: {
  identity: string;
  name: string;
  room: string;
}): Promise<{ token: string; url: string }> {
  const at = new AccessToken(process.env.LIVEKIT_API_KEY!, process.env.LIVEKIT_API_SECRET!, {
    identity: opts.identity,
    name: opts.name,
    ttl: "2h",
  });
  at.addGrant({
    roomJoin: true,
    room: opts.room,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  });
  return { token: await at.toJwt(), url: livekitUrl() };
}
