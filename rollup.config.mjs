import { createConfig } from "./rollup.shared.mjs";

export default createConfig({
    debug: false,
    mainFile: "dist/XSActivity.js",
    workerFile: "dist/emojiWorkers.js",
});
