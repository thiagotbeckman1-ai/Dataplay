/** Erro do pipeline. `retryable` decide entre reenfileirar ou falhar (com devolução do crédito). */
export class PipelineError extends Error {
  constructor(public code: string, message: string, public retryable: boolean) {
    super(message);
  }
}

/** Classifica respostas HTTP de provedores externos. */
export function httpError(status: number, where: string): PipelineError {
  const retryable = status === 408 || status === 429 || status >= 500;
  return new PipelineError(`${where}_http_${status}`, `${where} respondeu ${status}`, retryable);
}
