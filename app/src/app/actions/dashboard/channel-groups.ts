"use server";

import { revalidatePath } from "next/cache";
import { deleteChannelGroup, saveChannelGroup } from "@/lib/channel-groups";
import { guardWorkspace } from "@/lib/dashboard";
import { getT } from "@/lib/i18n/server";
import type { FormState } from "../types";
import { idOf, ids, str } from "./helpers";

export async function saveChannelGroupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardWorkspace(formData.get("wid"), { capability: "channels.manage" });
  if (!guard.ok) return { error: guard.error };
  const t = await getT();
  const result = await saveChannelGroup(guard.workspace.id, {
    name: str(formData.get("name")),
    channelIds: ids(formData.getAll("channel")),
    firstComment: str(formData.get("first_comment")),
  });
  if (result !== "ok") return { error: t(result === "limit" ? "dash.groups.err.limit" : "dash.groups.err.invalid") };
  revalidatePath(`/dashboard/w/${guard.workspace.id}/channels`);
  return { success: t("dash.groups.saved") };
}

export async function deleteChannelGroupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const guard = await guardWorkspace(formData.get("wid"), { capability: "channels.manage" });
  if (!guard.ok) return { error: guard.error };
  await deleteChannelGroup(guard.workspace.id, idOf(formData.get("group")));
  revalidatePath(`/dashboard/w/${guard.workspace.id}/channels`);
  return { success: "" };
}
