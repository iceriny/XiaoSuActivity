import { createConfig } from "./rollup.shared.mjs";

// 輸出到本機 Bondage Club 的 Mod 資料夾；路徑可用環境變數 XSA_LOCAL_DEV_OUT 覆寫。
const outFile = process.env.XSA_LOCAL_DEV_OUT
    ?? "../../source/Bondage-College/BondageClub/Mod/XiaoSuActivity_dev.js";

export default createConfig({
    debug: true,
    mainFile: outFile,
    terserOptions: { ecma: 2020 },
});
