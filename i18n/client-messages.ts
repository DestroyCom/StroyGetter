import type { AbstractIntlMessages } from "next-intl";

/**
 * Namespaces used by client components ("use client" + useTranslations).
 * Only these are serialized into every page; server components read the full
 * catalog on the server. A unit test checks this list against the code.
 */
export const CLIENT_MESSAGE_NAMESPACES = [
  "featurePoll",
  "getterInput",
  "nav",
  "tiktokPhoto",
  "videoSelect",
] as const;

export function pickClientMessages(messages: AbstractIntlMessages): AbstractIntlMessages {
  const picked: AbstractIntlMessages = {};
  for (const ns of CLIENT_MESSAGE_NAMESPACES) {
    if (ns in messages) picked[ns] = messages[ns];
  }
  return picked;
}
