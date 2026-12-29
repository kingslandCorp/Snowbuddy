import { Capacitor } from "@capacitor/core";

// The website serves camera images from its own address. Inside the phone app
// there is no server, so the app has to ask the live site for them.
const ORIGIN = Capacitor.isNativePlatform() ? "https://www.snowbuddy.co.uk" : "";

export function snapshotUrl(slug: string, tier: string): string {
  return `${ORIGIN}/webcam-snapshot/${slug}/${tier}.jpg`;
}
