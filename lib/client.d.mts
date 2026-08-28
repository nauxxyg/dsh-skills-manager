//#region src/client/index.d.ts
/** Locale namespace owned by this plugin. */
declare const NS = "dsh-skills-manager";
/** Required services (fiber inject waiting); the side-card service is injected lazily via ctx.inject. */
declare const inject: string[];
declare function apply(ctx: any): void;
//#endregion
export { NS, apply, inject };
//# sourceMappingURL=client.d.mts.map