/**
 * 解析 ExtensionStorage 解壓縮後的文字。
 * 存檔損毀（解壓縮失敗、不是合法 JSON、不是物件、缺少 version）時回傳 null，
 * 讓呼叫端退回預設資料，而不是讓整個 mod 載入失敗。
 */
export function parseStoredData(text: string | null | undefined): Record<string, unknown> | null {
    if (typeof text !== "string" || text.length === 0) return null;
    try {
        const parsed: unknown = JSON.parse(text);
        if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null;
        if (typeof (parsed as Record<string, unknown>).version !== "string") return null;
        return parsed as Record<string, unknown>;
    } catch {
        return null;
    }
}
