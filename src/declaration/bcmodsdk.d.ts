// Bondage Club 本體已內建 ModSDK 1.2.0（Scripts/lib/bcmodsdk.min.js），插件不再打包一份。
// 這裡只宣告本插件用到的型別，摘自 bondage-club-mod-sdk（MIT License, Copyright (c) 2022 Jomshir98）。

type AnyFunction = (...args: any) => any;

type GetDotedPathType<Base, DotedKey extends string> =
    DotedKey extends `${infer Key1}.${infer Key2}`
        ? GetDotedPathType<GetDotedPathType<Base, Key1>, Key2>
        : DotedKey extends keyof Base ? Base[DotedKey] : never;

type PatchHook<TFunction extends AnyFunction = AnyFunction> =
    (args: [...Parameters<TFunction>], next: (args: [...Parameters<TFunction>]) => ReturnType<TFunction>) => ReturnType<TFunction>;

interface ModSDKModAPI {
    unload(): void;
    hookFunction<TFunctionName extends string>(functionName: TFunctionName, priority: number, hook: PatchHook<GetDotedPathType<typeof globalThis, TFunctionName>>): () => void;
    patchFunction<TFunctionName extends string>(functionName: TFunctionName, patches: GetDotedPathType<typeof globalThis, TFunctionName> extends AnyFunction ? Record<string, string | null> : never): void;
}

interface ModSDKGlobalAPI {
    registerMod(info: { name: string; fullName: string; version: string; repository?: string }, options?: { allowReplace?: boolean }): ModSDKModAPI;
}

declare const bcModSdk: ModSDKGlobalAPI;
