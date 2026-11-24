/** Log estruturado: apenas ids e contagens, nunca conteúdo do usuário, tokens ou chaves. */
export const log = (event: string, fields: Record<string, unknown> = {}) =>
  console.log(JSON.stringify({ t: new Date().toISOString(), event, ...fields }));
