import { z } from "zod";
import type { ZodTypeAny, infer as Infer } from "zod";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
export { z };
export type Ctx = { db: <T>() => NodePgDatabase<any>; invalidateQueries: () => void };
type Definition<R extends ZodTypeAny, S extends ZodTypeAny> = { description?: string; request: R; response: S; handler: (ctx: Ctx, args: Infer<R>) => Promise<Infer<S>> | Infer<S> };
export function defineAction<R extends ZodTypeAny, S extends ZodTypeAny>(definition: Definition<R,S>): Definition<R,S> { return definition; }
export type ActionsModule = Record<string, Definition<ZodTypeAny,ZodTypeAny>>;
