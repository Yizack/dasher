import type { DurableObjectNamespace, DurableObjectState } from "@cloudflare/workers-types";
import type { ServerRequest } from "nitro/types";
import { createError, defineEventHandler, readValidatedBody } from "nuxt/server";
import { getValidatedRouterParams } from "~~/server/utils/validate";

const isServerRequest = (request: Request): request is ServerRequest => "runtime" in request;

const isDurableObjectState = (value: unknown): value is Pick<DurableObjectState, "getWebSockets"> =>
  typeof value === "object"
  && value !== null
  && "getWebSockets" in value
  && typeof value.getWebSockets === "function";

const isDurableObjectNamespace = (value: unknown): value is Pick<DurableObjectNamespace, "get" | "idFromName"> =>
  typeof value === "object"
  && value !== null
  && "get" in value
  && typeof value.get === "function"
  && "idFromName" in value
  && typeof value.idFromName === "function";

export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, z.object({
    transaction: z.object({
      displayName: z.string(),
      transactionReceipt: z.string()
    }),
    image: z.string().optional(),
    data: z.object({
      uuid: z.uuid(),
      type: z.enum(["audio", "video"]),
      name: z.string(),
      url: z.string()
    })
  }).parse);

  const payload = await verifyTwitchTransaction(body.transaction.transactionReceipt);
  const TOLERANCE_MINUTES = 1;

  if (!payload
    || Math.abs(Date.now() - parseTwitchTime(payload.data.time)) >= TOLERANCE_MINUTES * 60 * 1000
  ) {
    throw createError({
      status: StatusCode.BAD_REQUEST,
      message: "Invalid Twitch transaction"
    });
  }

  const params = await getValidatedRouterParams(event, z.object({
    user: z.string().min(1)
  }).parse);

  const cloudflare = isServerRequest(event.req) ? event.req.runtime?.cloudflare : undefined;
  const durableState = cloudflare?.context;
  if (isDurableObjectState(durableState)) {
    const user = params.user.trim().toLowerCase();
    const topic = `source:${user}`;

    for (const socket of durableState.getWebSockets()) {
      const attachment = socket.deserializeAttachment() as { t?: Set<string> } | null;
      if (!attachment?.t?.has(topic)) continue;

      socket.send(JSON.stringify({
        type: "queued",
        data: {
          transaction: {
            displayName: body.transaction.displayName,
            product: {
              cost: {
                amount: String(payload.data.product.cost.amount),
                type: payload.data.product.cost.type
              }
            }
          },
          image: body.image,
          data: body.data
        } satisfies DasherQueued
      }));
    }

    event.res.status = StatusCode.NO_CONTENT;
    return null;
  }

  await ensureTwitchExtension(event);

  const durableNamespace = cloudflare?.env.$DurableObject;
  if (!isDurableObjectNamespace(durableNamespace)) {
    throw createError({
      status: StatusCode.SERVICE_UNAVAILABLE,
      message: "Durable Object service unavailable"
    });
  }

  // Nitro's WebSocket adapter routes connections to this named instance.
  const durableObject = durableNamespace.get(durableNamespace.idFromName("server"));
  const publishResponse = await durableObject.fetch(SITE.host + event.url.pathname, {
    method: "POST",
    headers: {
      "content-type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!publishResponse.ok) {
    throw createError({
      status: StatusCode.BAD_GATEWAY,
      message: "Failed to publish queued clip"
    });
  }

  event.res.status = StatusCode.ACCEPTED;

  return { success: true };
});
