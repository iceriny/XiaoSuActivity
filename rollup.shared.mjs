// 三份 rollup 設定（正式／dev／本機 dev）共用的建置邏輯，只剩輸出位置與 DEBUG 旗標不同。
import typescript from "rollup-plugin-typescript2";
import commonjs from "@rollup/plugin-commonjs";
import resolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import progress from "rollup-plugin-progress";
import json from "@rollup/plugin-json";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const packageJson = require("./package.json");

function versionIntro(debug) {
    return async () => {
        let version = packageJson.version;
        version = version.length > 0 && version[0] == "v" ? version : "v" + version;
        return `const XSActivity_VERSION="${version}";
      const DEBUG=${debug};`;
    };
}

/**
 * @param {object} options
 * @param {boolean} options.debug 是否為 dev 版（寫入 DEBUG 常數）
 * @param {string} options.mainFile 主程式輸出路徑
 * @param {string | null} [options.workerFile] emoji worker 輸出路徑；null 表示不建置 worker
 * @param {object} [options.terserOptions] 傳給 terser 的選項
 */
export function createConfig({ debug, mainFile, workerFile = null, terserOptions = {} }) {
    const minify = () => terser({ mangle: false, ...terserOptions });
    const configs = [{
        input: "src/main.ts", // 入口文件路径
        output: {
            file: mainFile, // 输出文件路径
            format: "iife", // 输出格式
            sourcemap: true,
            name: "XiaoSuActivity", // 全局变量名称
            intro: versionIntro(debug),
            plugins: [minify()],
        },
        plugins: [
            progress({ clearLine: true }),
            resolve({ browser: true }),
            // include／exclude 明確指定：插件預設的 `+(|x)` pattern 在 picomatch 2.3.2 之後比對不到 .ts
            typescript({ tsconfig: "./tsconfig.json", inlineSources: true, include: ["**/*.ts"], exclude: ["**/*.d.ts"] }),
            commonjs(),
            json(),
        ],
    }];
    if (workerFile) {
        configs.push({
            // emoji worker：把 fuse.js 與 emoji.json 打包内联成自包含的经典 worker（消除 import）
            input: "src/workers/emojiWorkers.js",
            output: {
                file: workerFile,
                format: "iife",
                plugins: [minify()],
            },
            plugins: [resolve({ browser: true }), commonjs(), json()],
        });
    }
    return configs;
}
