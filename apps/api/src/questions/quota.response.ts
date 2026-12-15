/** How many questions a user can still ask. */
export type QuotaResponse = {
  /** Questions allowed in any 24 hours. */
  limit: number;
  /** Questions left right now. */
  remaining: number;
  /**
   * When the oldest question that still counts stops counting, so one more
   * can be asked. Null when no question counts.
   */
  resetsAt: string | null;
};
