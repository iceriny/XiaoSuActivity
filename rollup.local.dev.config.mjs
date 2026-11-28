// rollup.config.js
import typescript from "rollup-plugin-typescript2";
import commonjs from "@rollup/plugin-commonjs";
import resolve from "@rollup/plugin-node-resolve";
import terser from "@rollup/plugin-terser";
import progress from "rollup-plugin-progress";
import { createRequire } from "node:module";
import json from "@rollup/plugin-json";

// Node 22 起不再支援 `assert { type: "json" }`，改用與其他 rollup 設定相同的寫法。
const require = createRequire(import.meta.url);
const packageJson = require("./package.json");

export default {
    input: "src/main.ts", // 入口文件路径
    output: {
        file: "../../source/Bondage-College/BondageClub/Mod/XiaoSuActivity_dev.js", // 输出文件路径
        format: "iife", // 输出格式
        sourcemap: true,
        name: "XiaoSuActivity", // 全局变量名称
        intro: async () => {
            let XSActivity_VERSION = packageJson.version;
            XSActivity_VERSION =
                XSActivity_VERSION.length > 0 && XSActivity_VERSION[0] == "v"
                    ? XSActivity_VERSION
                    : "v" + XSActivity_VERSION;
            return `const XSActivity_VERSION="${XSActivity_VERSION}";
      const DEBUG=true;`;
        },
        plugins: [
            terser({
                mangle: false,
                ecma: 2020,
            }),
        ],
    },
    plugins: [
        progress({ clearLine: true }),
        resolve({ browser: true }),
        typescript({ tsconfig: "./tsconfig.json", inlineSources: true }), // 使用 TypeScript 插件
        commonjs(),
        json(),
    ],
};
