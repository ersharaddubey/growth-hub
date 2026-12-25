import { PLATFORM_CAPABILITIES } from "@/social/platforms";
import { DriverError, type DriverChannel, type DriverContext, type MetricsRequest, type MetricsResult, type PublishInput, type PublishResult } from "@/social/types";
import type { PlatformDriver } from "./extras";
import { asNumber, asRecord, asString, call, errorMessage, isoIn, requireApp, type CallOptions, type HttpResponse } from "./http";

/**
 * Pinterest API v5. OAuth connects the user's Pinterest account and exposes each owned board
 * as a channel, so the existing multi-account composer can target a specific board.
 * Image Pins are created from the public HTTPS media URL already stored by Growth Hub.
 */

const P = "pinterest" as const;
const API = "https://api.pinterest.com/v5";
const AUTHORIZE = "https://www.pinterest.com/oauth/";

function pinterestError(ctx: DriverContext, res: HttpResponse): DriverError {
  const message = errorMessage(res.data, `HTTP ${res.status}`);
  const d = asRecord(res.data);
  const code = asString(d.code) || asString(d.error);
  const base = { status: res.status, code, platform: P };
  if (res.status === 401) return new DriverError(message, "auth", base);
  if (res.status === 403) return new DriverError(message, "validation", base);
  if (res.status === 429) return new DriverError(message, "rate_limit", { ...base, retryAfterMs: 60_000 });
  if (res.status === 413) return new DriverError(message, "media", base);
  if (res.status >= 500) return new DriverError(message, "network", base);
  return new DriverError(message, "validation", base);
}

function api<T = Record<string, unknown>>(ctx: DriverContext, path: string, token: string, options: CallOptions = {}) {
  return call<T>(ctx, P, path.startsWith("http") ? path : `${API}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${token}`, ...(options.headers ?? {}) },
    mapError: (r) => pinterestError(ctx, r),
  });
}

function basicAuth(ctx: DriverContext): Record<string, string> {
  const app = requireApp(ctx, P);
  return { Authorization: `Basic ${btoa(`${app.clientId}:${app.clientSecret}`)}` };
}

async function tokenRequest(ctx: DriverContext, form: Record<string, string>) {
  return call(ctx, P, `${API}/oauth/token`, {
    method: "POST",
    headers: basicAuth(ctx),
    form,
    mapError: (r) => pinterestError(ctx, r),
  });
}

function tokenCredentials(ctx: DriverContext, data: Record<string, unknown>, previousRefresh?: string, previousRefreshExpiry?: string) {
  const accessToken = asString(data.access_token);
  const refreshToken = asString(data.refresh_token) || previousRefresh || "";
  const expiresAt = isoIn(ctx, asNumber(data.expires_in) ?? 30 * 86_400);
  const refreshExpiresAt = isoIn(ctx, asNumber(data.refresh_token_expires_in)) || previousRefreshExpiry || null;
  return {
    credentials: {
      accessToken,
      refreshToken,
      expiresAt,
      refreshExpiresAt,
      tokenType: asString(data.token_type) || "bearer",
      scopes: asString(data.scope).split(/[ ,]+/).filter(Boolean),
    },
    expiresAt,
    refreshExpiresAt,
  };
}

async function listBoards(ctx: DriverContext, token: string): Promise<Array<Record<string, unknown>>> {
  const boards: Array<Record<string, unknown>> = [];
  let bookmark = "";
  for (let page = 0; page < 20; page++) {
    const res = await api(ctx, `/boards`, token, { query: { page_size: "250", ...(bookmark ? { bookmark } : {}) } });
    const items = Array.isArray(res.data.items) ? res.data.items : [];
    for (const item of items) boards.push(asRecord(item));
    bookmark = asString(res.data.bookmark);
    if (!bookmark) break;
  }
  return boards;
}

const accessToken = (channel: DriverChannel) => {
  if (!channel.credentials.accessToken) throw new DriverError("The Pinterest access token is missing: reconnect the account.", "auth", { platform: P });
  return channel.credentials.accessToken;
};

function boardsFor(channel: DriverChannel): Array<{ id: string; name: string; url: string }> {
  const raw = Array.isArray(channel.meta.boards) ? channel.meta.boards : [];
  return raw.flatMap((item) => {
    const board = asRecord(item);
    const id = asString(board.id);
    return id ? [{ id, name: asString(board.name) || id, url: asString(board.url) }] : [];
  });
}

function boardId(channel: DriverChannel, requested?: string): string {
  const boards = boardsFor(channel);
  const id = requested || asString(channel.meta.defaultBoardId) || boards[0]?.id || "";
  if (!id || !boards.some((board) => board.id === id)) {
    throw new DriverError("Choose a Pinterest board connected to this account.", "validation", { platform: P, code: "board" });
  }
  return id;
}

const pinUrl = (id: string) => `https://www.pinterest.com/pin/${encodeURIComponent(id)}/`;

export const pinterestDriver: PlatformDriver = {
  platform: P,

  async connectStart(ctx, input) {
    const app = requireApp(ctx, P);
    const url = new URL(AUTHORIZE);
    url.searchParams.set("client_id", app.clientId);
    url.searchParams.set("redirect_uri", ctx.redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", PLATFORM_CAPABILITIES.pinterest.auth.scopes.join(","));
    url.searchParams.set("state", input.state);
    return { kind: "redirect", url: url.toString() };
  },

  async connectFinish(ctx, input) {
    if (input.query.error) throw new DriverError(input.query.error_description || "The Pinterest connection was cancelled.", "auth", { platform: P, code: input.query.error });
    if (!input.query.code) throw new DriverError("Pinterest returned no authorization code.", "auth", { platform: P });
    const tokenRes = await tokenRequest(ctx, { grant_type: "authorization_code", code: input.query.code, redirect_uri: ctx.redirectUri });
    const tokenData = asRecord(tokenRes.data);
    const { credentials, expiresAt, refreshExpiresAt } = tokenCredentials(ctx, tokenData);
    if (!credentials.accessToken) throw new DriverError("Pinterest returned no access token.", "auth", { platform: P });

    const [meRes, boards] = await Promise.all([
      api(ctx, "/user_account", credentials.accessToken),
      listBoards(ctx, credentials.accessToken),
    ]);
    const me = asRecord(meRes.data);
    const username = asString(me.username);
    const userId = asString(me.id);
    const boardList = boards.filter((board) => asString(board.id)).map((board) => ({
      id: asString(board.id),
      name: asString(board.name) || asString(board.id),
      url: asString(board.url),
    }));
    if (!userId) throw new DriverError("Pinterest returned no account id.", "auth", { platform: P });
    if (!boardList.length) throw new DriverError("This Pinterest account has no boards yet. Create a board on Pinterest, then connect again.", "validation", { platform: P, code: "no_boards" });

    return [{
      externalId: userId,
      name: username || userId,
      handle: username ? `@${username}` : userId,
      avatarUrl: asString(me.profile_image),
      profileUrl: username ? `https://www.pinterest.com/${username}/` : "https://www.pinterest.com/",
      credentials,
      tokenExpiresAt: expiresAt,
      meta: { username, pinterestUserId: userId, boards: boardList, defaultBoardId: boardList[0].id, accountType: asString(me.account_type), refreshExpiresAt },
    }];
  },

  async refresh(ctx, channel) {
    const refreshToken = channel.credentials.refreshToken;
    if (!refreshToken) throw new DriverError("The Pinterest refresh token is missing: reconnect the account.", "auth", { platform: P });
    const res = await tokenRequest(ctx, { grant_type: "refresh_token", refresh_token: refreshToken });
    const { credentials, expiresAt, refreshExpiresAt } = tokenCredentials(ctx, asRecord(res.data), refreshToken, channel.credentials.refreshExpiresAt ?? undefined);
    if (!credentials.accessToken) throw new DriverError("Pinterest did not return a refreshed access token.", "auth", { platform: P });
    return {
      credentials: { ...channel.credentials, ...credentials },
      tokenExpiresAt: expiresAt,
    };
  },

  async testConnection(ctx, channel) {
    try {
      const [meRes, boards] = await Promise.all([
        api(ctx, "/user_account", accessToken(channel)),
        listBoards(ctx, accessToken(channel)),
      ]);
      const me = asRecord(meRes.data);
      const boardList = boards.filter((board) => asString(board.id)).map((board) => ({
        id: asString(board.id),
        name: asString(board.name) || asString(board.id),
        url: asString(board.url),
      }));
      const savedDefault = asString(channel.meta.defaultBoardId);
      const defaultBoardId = boardList.some((board) => board.id === savedDefault) ? savedDefault : boardList[0]?.id || "";
      return {
        ok: true,
        account: {
          name: asString(me.username) || channel.name,
          handle: asString(me.username) ? `@${asString(me.username)}` : channel.handle,
          avatarUrl: asString(me.profile_image) || "",
          profileUrl: asString(me.username) ? `https://www.pinterest.com/${asString(me.username)}/` : "https://www.pinterest.com/",
          meta: { ...channel.meta, username: asString(me.username), boards: boardList, defaultBoardId },
        },
      };
    } catch (error) {
      return { ok: false, error: error instanceof DriverError ? error : new DriverError(String(error), "unknown", { platform: P }) };
    }
  },

  async publish(ctx, input: PublishInput): Promise<PublishResult> {
    const { channel, content } = input;
    const token = accessToken(channel);
    const saved = asRecord(input.target.uploadState.pinterestPin);
    if (asString(saved.id)) return { externalId: asString(saved.id), permalink: pinUrl(asString(saved.id)) };
    const selectedBoardId = boardId(channel, content.options.pinterest?.boardId);

    const image = input.media.find((asset) => asset.kind === "image" && /^image\/(jpeg|png)$/i.test(asset.mime));
    if (!image) throw new DriverError("Pinterest requires one JPEG or PNG image for an Image Pin.", "media", { platform: P });
    if (!/^https:\/\//i.test(image.url)) throw new DriverError("Pinterest must be able to fetch the image from a public HTTPS media URL.", "media", { platform: P });
    if (input.media.filter((asset) => asset.kind === "image").length > 1 || input.media.some((asset) => asset.kind !== "image")) {
      throw new DriverError("Pinterest Image Pins support one image. Select one image for this Pinterest board.", "validation", { platform: P });
    }
    const pinOptions = content.options.pinterest;
    const title = (pinOptions?.title || content.text.trim().split("\n")[0]).slice(0, 100);
    const link = pinOptions?.link || content.link;
    const payload = {
      board_id: selectedBoardId,
      title,
      description: content.text.trim().slice(0, 800),
      ...(link ? { link: link.slice(0, 2048) } : {}),
      ...(image.altText ? { alt_text: image.altText.slice(0, 500) } : {}),
      media_source: { source_type: "image_url", url: image.url, is_standard: true },
    };
    await input.saveState({ pinterestCreating: true });
    const res = await api(ctx, "/pins", token, { method: "POST", json: payload });
    const id = asString(res.data.id);
    if (!id) throw new DriverError("Pinterest did not return the new Pin id.", "unknown", { platform: P });
    await input.saveState({ pinterestPin: { id } });
    return { externalId: id, permalink: pinUrl(id) };
  },

  async revoke(ctx, channel) {
    const tokens = [channel.credentials.accessToken, channel.credentials.refreshToken].filter((value): value is string => Boolean(value));
    let revoked = false;
    for (const token of tokens) {
      try {
        await call(ctx, P, `${API}/oauth/token/revoke`, {
          method: "POST",
          headers: basicAuth(ctx),
          form: { token },
          mapError: (r) => pinterestError(ctx, r),
        });
        revoked = true;
      } catch {
        // Disconnect must still complete if Pinterest requires app-owner 2FA for revocation.
      }
    }
    return revoked;
  },

  async deleteRemote(ctx, channel, externalId) {
    await api(ctx, `/pins/${encodeURIComponent(externalId)}`, accessToken(channel), { method: "DELETE" });
  },

  async fetchMetrics(_ctx, _channel, _items: MetricsRequest[]): Promise<MetricsResult[]> {
    return [];
  },

  async findExisting(ctx, input) {
    const saved = asRecord(input.uploadState.pinterestPin);
    if (asString(saved.id)) return { externalId: asString(saved.id), permalink: pinUrl(asString(saved.id)) };
    if (!input.uploadState.pinterestCreating) return null;
    const token = accessToken(input.channel);
    const selectedBoardId = boardId(input.channel, input.content.options.pinterest?.boardId);
    const since = Date.parse(input.since);
    const expected = input.content.text.trim();
    if (!expected) return null;
    let bookmark = "";
    for (let page = 0; page < 3; page++) {
      const res = await api(ctx, `/boards/${encodeURIComponent(selectedBoardId)}/pins`, token, {
        query: { page_size: "100", ...(bookmark ? { bookmark } : {}) },
      });
      const items = Array.isArray(res.data.items) ? res.data.items : [];
      for (const raw of items) {
        const pin = asRecord(raw);
        const created = Date.parse(asString(pin.created_at));
        if (Number.isFinite(since) && Number.isFinite(created) && created < since - 60_000) continue;
        if (asString(pin.description).trim() === expected && asString(pin.id)) {
          const id = asString(pin.id);
          return { externalId: id, permalink: pinUrl(id) };
        }
      }
      bookmark = asString(res.data.bookmark);
      if (!bookmark) break;
    }
    return null;
  },
};
