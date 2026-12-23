import { createError, defineEventHandler } from "nuxt/server";
import { getValidatedRouterParams } from "~~/server/utils/validate";

export default defineEventHandler(async (event) => {
  const params = await getValidatedRouterParams(event, z.object({
    user: z.string()
  }).parse);

  await ensureTwitchExtension(event);

  // TODO: Remove serve implementation when nuxthub supports nuxt 5
  const pathname = `dasher/${params.user}.json`;

  const arrayBuffer = await blob.driver.getArrayBuffer(pathname);
  if (!arrayBuffer) {
    throw createError({ message: "File not found", statusCode: 404 });
  }

  const meta = await blob.driver.head(pathname);
  const contentType = meta?.contentType || "application/octet-stream";

  event.res.headers.set("Content-Type", contentType);
  event.res.headers.set("Content-Length", arrayBuffer.byteLength.toString());

  if (meta?.httpEtag) {
    event.res.headers.set("etag", meta.httpEtag);
  }

  return new ReadableStream({
    start (controller) {
      controller.enqueue(new Uint8Array(arrayBuffer));
      controller.close();
    }
  }) as unknown as Dasher[];
});
