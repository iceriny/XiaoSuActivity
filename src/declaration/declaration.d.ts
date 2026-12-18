declare const XSActivity_VERSION: string;
declare const DEBUG: boolean;
declare function TranslationSwitchLanguage(languageCode: ServerChatRoomLanguage | "TW"): void;
interface Window {
	XSActivity_Loaded?: boolean;
	XSActivity_Loading?: boolean;
	XSActivity_Error?: string;
	XSActivity_VERSION?: string;
	BROWSER_NAME?: string;
	BROWSER_VERSION?: number;
	MODULES?: { [key: string]: unknown };
	XSA_STRINGS?: unknown;

	Emoji: unknown;

	AddChatRightClickEvent?: (div: HTMLDivElement) => void;
}
/**
 * mod模块名称定义
 */
type XS_ModuleName = "Base" | "TimerProcessInjector" | "ActivityModule"
	| "ChatroomModule" | "CommandsModule" | "DataModule" | 'DrawModule' | 'ChessModule';

//  vvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvvv  //

/**
 * **MOD本地数据**
 * 在线公开数据见:
 * @see XSA_OnlineSharedSettingsData
 */

type XSASettingAndData = {
	version: string;
	settings: XSA_SettingsData;
	data: XSA_Data;
}

type XSA_SettingsData = {
	[key: string]: any;
	/** 颜文字快捷按钮(kaomoji-button)是否显示, 默认 false 即默认隐藏, 可通过 /xsa kaomoji show 显示 */
	kaomojiButtonVisible?: boolean;
}
type XSA_Data = {
	[key: string]: any;
	haveWombTattoos: boolean;
	wombTattoosAppliedEffects: WombTattoosEffect[];
	sensitiveLevel: number
	resistCount: number;
	player_Progress: number
}
type XSA_DataKey = Extract<keyof XSA_Data, string>;

type WombTattoosEffect = 'sensitive' | 'pinkShock' | 'trance'

interface PlayerCharacter {
	XSA?: XSASettingAndData;
}

/**
 * **MOD在线公开数据**
 * @ 本地数据见VVV
 * @see XSASettingAndData
 */
type XSA_OnlineSharedSettingsData = {
	wombTattoosAppliedEffects: WombTattoosEffect[];
	sensitiveLevel: number
}

interface CharacterOnlineSharedSettings {
	XSA?: XSA_OnlineSharedSettingsData;
}

type emojiItem = {
	"name": string,
	"zh_name": string,
	"emoji": string,
	"Rank": number,
	"Category": string,
	"Subcategory": string
}

type emojiItemKey = Extract<keyof emojiItem, string>;

interface emojiHandleEventData {
	keyword: string;
	emoji: unknown;
}

/** BC Scripts/Common.js；bc-stubs 尚未收錄 */
declare function CommonRegEscape(input: string): string;
