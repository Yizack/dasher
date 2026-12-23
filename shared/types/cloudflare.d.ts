import type { Response as CloudflareResponse, DurableObject, DurableObjectState } from "@cloudflare/workers-types";

type SourceDurableObject = DurableObject & { ctx: DurableObjectState };

declare module "nuxt/server" {
  interface RequestEventContext {
    cloudflare?: {
      durable?: SourceDurableObject;
      durableFetch?: (request: Request) => Promise<CloudflareResponse>;
    };
  }
}

export {};
