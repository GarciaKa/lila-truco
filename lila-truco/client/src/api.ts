// Cliente HTTP tipado do Lila Truco. Cada ação é validada no servidor.
import type { Actions } from "../../server/src/actions";
import type { z } from "zod";

type RequestOf<T> = T extends { request: infer R extends z.ZodType } ? z.infer<R> : never;
type ResponseOf<T> = T extends { response: infer R extends z.ZodType } ? z.infer<R> : never;
type Api = { [K in keyof typeof Actions]: (args: RequestOf<(typeof Actions)[K]>) => Promise<ResponseOf<(typeof Actions)[K]>> };

export const api = new Proxy({}, { get: (_target, action: string) => async (args: unknown) => {
  const response = await fetch("/actions", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, args }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(typeof payload.error === "string" ? payload.error : "Não foi possível concluir a ação.");
  return payload.data;
} }) as Api;

export type ApiRequest<T extends keyof Api> = Parameters<Api[T]>[0];
export type ApiResponse<T, K extends keyof Api> = Awaited<ReturnType<Api[K]>>;
