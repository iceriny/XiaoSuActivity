/**
 * XSA_Chess 的資料來自其他玩家的 Hidden 訊息，任何人都能自行組出內容，
 * 渲染前必須確認型別與尺寸（與 {@link Chess.newCheckerboard} 一致的 19x19）。
 */
export function isChessPayload(value: unknown): value is ChessDictionaryEntry {
    if (!value || typeof value !== "object") return false;
    const info = value as Record<string, unknown>;
    const board = info.Checkerboard;
    return Number.isInteger(info.Player1)
        && (info.Player2 === null || Number.isInteger(info.Player2))
        && Number.isInteger(info.sender)
        && Number.isInteger(info.Round) && (info.Round as number) >= 0
        && typeof info.start === "boolean"
        && Array.isArray(board) && board.length === 19
        && board.every(row => Array.isArray(row) && row.length === 19
            && row.every(cell => cell === null || typeof cell === "boolean"));
}
