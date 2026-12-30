/** The parts of the Workers runtime that the proxy uses. Its full types clash with those of the DOM. */
declare module "cloudflare:workers" {
  /** `Stored` names the keys that the object uses, and the type of the value of each one. */
  export interface DurableObjectState<Stored> {
    readonly id: { readonly name?: string; toString(): string };
    readonly storage: {
      readonly kv: {
        get<Key extends keyof Stored>(key: Key): Stored[Key] | undefined;
        put<Key extends keyof Stored>(key: Key, value: Stored[Key]): void;
        delete(key: keyof Stored): boolean;
      };
      setAlarm(time: number): Promise<void>;
      deleteAll(): Promise<void>;
    };
  }

  export abstract class DurableObject<Env, Stored> {
    protected readonly ctx: DurableObjectState<Stored>;
    protected readonly env: Env;
    constructor(ctx: DurableObjectState<Stored>, env: Env);
  }

  export interface DurableObjectNamespace<Stub> {
    newUniqueId(): { toString(): string };
    idFromString(id: string): { toString(): string };
    get(id: { toString(): string }): Stub;
    getByName(name: string): Stub;
  }
}
