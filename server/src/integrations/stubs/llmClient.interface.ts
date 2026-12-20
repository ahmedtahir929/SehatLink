/**
 * TYPE-ONLY STUB — Assigned to Rana Muhammad Ahmad in Sprint 5 (`US-29`, `US-30`, `US-31`).
 */
export interface LlmClientAdapter {
  completeStructured<T>(prompt: string, schemaName: string): Promise<T>;
  streamReply(prompt: string, onChunk: (chunk: string) => void): Promise<void>;
}
