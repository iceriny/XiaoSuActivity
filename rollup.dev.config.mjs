import { createConfig } from "./rollup.shared.mjs";

export default createConfig({
    debug: true,
    mainFile: "dist/dev/XSActivity_dev.js",
    workerFile: "dist/dev/emojiWorkers.js",
    terserOptions: { ecma: 2020 },
});
