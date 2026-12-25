import "server-only";
import { cache } from "react";
import { interpolate, MESSAGES, type MessageKey, type TranslatableSetting, type Translator } from "./messages";
import type { Settings } from "../settings";

type Dictionary = Record<string, string>;
export interface Locale {
  code: string;
  dir: "ltr" | "rtl";
  name: string;
  dictionary: Dictionary;
}

/** Single-owner installation: interface copy is English-only. */
export const getLocale = cache(async (): Promise<Locale> => ({
  code: "en", dir: "ltr", name: "English", dictionary: {},
}));

export async function getT(): Promise<Translator> {
  return (key: MessageKey, vars) => interpolate(MESSAGES[key], vars);
}

export async function getClientMessages(): Promise<Record<string, string>> {
  return { ...MESSAGES };
}

export async function localSetting(settings: Settings, key: TranslatableSetting): Promise<string> {
  return String(settings[key] ?? "");
}
