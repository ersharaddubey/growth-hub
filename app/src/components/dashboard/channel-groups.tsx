"use client";

import { useActionState } from "react";
import { deleteChannelGroupAction, saveChannelGroupAction } from "@/app/actions/dashboard/channel-groups";
import { initialFormState } from "@/app/actions/types";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n/client";
import type { ChannelGroup } from "@/lib/channel-groups";
import { ActionButton } from "./actions";

const field = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm";

export function ChannelGroups({ workspaceId, groups, channels, canManage }: { workspaceId: number; groups: ChannelGroup[]; channels: Array<{ id: number; label: string }>; canManage: boolean }) {
  const t = useT();
  const [state, action, pending] = useActionState(saveChannelGroupAction, initialFormState);
  const labelOf = new Map(channels.map((c) => [c.id, c.label]));
  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
      {groups.length ? (
        <ul className="divide-y divide-line">
          {groups.map((g) => (
            <li key={g.id} className="flex items-start justify-between gap-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="font-semibold">{g.name}</p>
                <p className="text-xs text-muted">{g.channelIds.map((id) => labelOf.get(id)).filter(Boolean).join(", ")}</p>
              </div>
              {canManage ? (
                <ActionButton action={deleteChannelGroupAction} fields={{ wid: workspaceId, group: g.id }} confirmText={t("dash.groups.deleteConfirm")}>
                  {t("dash.groups.delete")}
                </ActionButton>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">{t("dash.groups.empty")}</p>
      )}
      {canManage && channels.length ? (
        <form action={action} className="space-y-3 border-t border-line pt-4">
          <input type="hidden" name="wid" value={workspaceId} />
          <input name="name" required maxLength={60} placeholder={t("dash.groups.name")} aria-label={t("dash.groups.name")} className={field} />
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
            {channels.map((c) => (
              <label key={c.id} className="flex items-center gap-1.5 text-sm">
                <input type="checkbox" name="channel" value={c.id} />
                {c.label}
              </label>
            ))}
          </fieldset>
          <textarea name="first_comment" rows={2} maxLength={2000} placeholder={t("dash.groups.firstComment")} aria-label={t("dash.groups.firstComment")} className={field} />
          {state.error ? <Alert tone="error">{state.error}</Alert> : null}
          {state.success ? <Alert tone="success">{state.success}</Alert> : null}
          <Button type="submit" disabled={pending}>
            {t("dash.groups.save")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
