declare global {
  interface Dasher {
    uuid: string;
    type: "audio" | "video";
    name: string;
    url: string;
  }

  interface DasherQueue {
    image?: string;
    transaction: Pick<Twitch.ext.BitsTransaction, "displayName" | "transactionReceipt">;
    data: Dasher;
  }

  interface DasherQueued {
    image?: string;
    transaction: Pick<Twitch.ext.BitsTransaction, "displayName"> & {
      product: Pick<Twitch.ext.BitsTransaction["product"], "cost">;
    };
    data: Dasher;
  }

  interface DasherQueuedEvent {
    type: "queued";
    data: DasherQueued;
  }

  interface DasherQueueItem extends DasherQueued {
    queueId: number;
  }
}

export {};
