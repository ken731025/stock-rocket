import { formatTaipeiDateKey } from '../admin/metrics';
import type { DifficultyId, MarketEventType, ScenarioId } from './types';

export interface ScenarioPhase {
  /** 此波段覆蓋的結束世界 X 座標（超過最後一段後無縫接續隨機盤） */
  untilX: number;
  eventType: MarketEventType;
  /** 期望斜率比例：負值＝上漲（往右上），正值＝下跌（往右下），範圍 -0.95 ~ +0.95 */
  slopeBias: number;
  /** 波段專屬標題（顯示於頂部行情條） */
  bannerTitle: string;
  bannerSubtitle: string;
}

export interface HistoricalScenario {
  id: ScenarioId;
  icon: string;
  year: string;
  name: string;
  shortName: string;
  difficulty: DifficultyId;
  seed: number;
  tagline: string;
  historyFact: string;
  targetSurviveX: number;
  phases: readonly ScenarioPhase[];
}

export const HISTORICAL_SCENARIOS: readonly HistoricalScenario[] = [
  {
    id: 'covid_2020',
    icon: '🦠',
    year: '2020',
    name: '2020 疫情熔斷深 V',
    shortName: '2020 深 V',
    difficulty: 'trader',
    seed: 20200316,
    tagline: '四次美股熔斷急殺，接著無限 QE 暴力 V 轉！',
    historyFact:
      '2020 年 3 月美股在兩週內觸發 4 次熔斷大崩盤，隨後聯準會祭出無限量化寬鬆（QE）與零利率，股市在半年內奇蹟深 V 創歷史新高。',
    targetSurviveX: 9800,
    phases: [
      {
        untilX: 1400,
        eventType: 'NORMAL',
        slopeBias: -0.1,
        bannerTitle: '2020/02｜高檔盤整前夕',
        bannerSubtitle: '市場尚未意識到即將來臨的黑天鵝…',
      },
      {
        untilX: 3900,
        eventType: 'FLASH_CRASH',
        slopeBias: 0.72,
        bannerTitle: '🦠 2020/03｜連環熔斷恐慌急殺！',
        bannerSubtitle: '鬆開噴射控制緩降，挺住歷史級大崩盤！',
      },
      {
        untilX: 5400,
        eventType: 'WHIPSAW',
        slopeBias: 0.05,
        bannerTitle: '🏦 聯準會緊急出手｜無限 QE 救市',
        bannerSubtitle: '多空激烈築底震盪，隨時準備反攻！',
      },
      {
        untilX: 9800,
        eventType: 'BULL_RUN',
        slopeBias: -0.74,
        bannerTitle: '🚀 史詩深 V 反轉｜資金狂潮噴射！',
        bannerSubtitle: '全力噴氣拉升，見證歷史級牛市起飛！',
      },
    ],
  },
  {
    id: 'gme_2021',
    icon: '🎮',
    year: '2021',
    name: '2021 GameStop 軋空',
    shortName: 'GME 軋空',
    difficulty: 'trader',
    seed: 20210128,
    tagline: '散戶團結對決華爾街空頭，暴力軋空與雙巴震盪！',
    historyFact:
      '2021 年初 Reddit 散戶大舉買進遭華爾街對沖基金過度放空的 GameStop（GME），引發史詩級逼空（Short Squeeze），股價在數週內暴漲逾 15 倍！',
    targetSurviveX: 9800,
    phases: [
      {
        untilX: 1800,
        eventType: 'SQUEEZE',
        slopeBias: -0.15,
        bannerTitle: '🎮 2021/01｜散戶集結・空單爆表',
        bannerSubtitle: '通道收斂蓄勢，軋空導火線即將點燃！',
      },
      {
        untilX: 4600,
        eventType: 'BULL_RUN',
        slopeBias: -0.78,
        bannerTitle: '💎 史詩軋空啟動｜TO THE MOON！',
        bannerSubtitle: '空頭被迫回補，垂直狂拉千萬別落隊！',
      },
      {
        untilX: 7400,
        eventType: 'WHIPSAW',
        slopeBias: 0.08,
        bannerTitle: '⚡ 券商拔網線｜多空極限雙巴！',
        bannerSubtitle: '高頻劇烈洗盤，考驗極致鑽石手控油門！',
      },
      {
        untilX: 9800,
        eventType: 'FLASH_CRASH',
        slopeBias: 0.58,
        bannerTitle: '📉 狂熱退潮｜高檔劇烈回吐',
        bannerSubtitle: '穩住緩降節奏，安全落地守住獲利！',
      },
    ],
  },
  {
    id: 'ai_2024',
    icon: '🤖',
    year: '2024',
    name: '2024 AI 晶片狂潮',
    shortName: 'AI 狂潮',
    difficulty: 'trader',
    seed: 20240618,
    tagline: '超長多頭陡升＋高空急回檔，控油門終極考驗！',
    historyFact:
      '生成式 AI 爆發帶動 GPU 算力需求井噴，AI 晶片龍頭市值一路狂飆突破 3 兆美元，但高估值也讓每次財報與獲利了結都伴隨劇烈震盪。',
    targetSurviveX: 10200,
    phases: [
      {
        untilX: 4200,
        eventType: 'BULL_RUN',
        slopeBias: -0.68,
        bannerTitle: '🤖 AI 算力井噴｜主升段狂飆！',
        bannerSubtitle: '財報連番超預期，點火緊跟陡峭多頭！',
      },
      {
        untilX: 5900,
        eventType: 'FLASH_CRASH',
        slopeBias: 0.62,
        bannerTitle: '⚠️ 高檔獲利了結｜泡沫質疑急殺',
        bannerSubtitle: '放開空白鍵急降閃避頂部邊界！',
      },
      {
        untilX: 8400,
        eventType: 'BULL_RUN',
        slopeBias: -0.72,
        bannerTitle: '🔥 新一代晶片發表｜再創新高！',
        bannerSubtitle: '機構加碼追買，再次衝向歷史天際線！',
      },
      {
        untilX: 10200,
        eventType: 'SQUEEZE',
        slopeBias: -0.1,
        bannerTitle: '📊 三兆市值關卡｜高空窄幅盤整',
        bannerSubtitle: '通道收斂 x2 倍分，穩穩收割高分！',
      },
    ],
  },
  {
    id: 'lehman_2008',
    icon: '💥',
    year: '2008',
    name: '2008 雷曼金融海嘯',
    shortName: '2008 海嘯',
    difficulty: 'wallstreet',
    seed: 20080915,
    tagline: '華爾街極限地獄！次貸連環崩盤＋雷射閘與黑天鵝全開！',
    historyFact:
      '2008 年 9 月 15 日雷曼兄弟宣布破產，引爆全球金融海嘯，信用市場凍結、股市腰斬，成為現代金融史上最驚心動魄的風險控管教科書。',
    targetSurviveX: 10500,
    phases: [
      {
        untilX: 2800,
        eventType: 'FLASH_CRASH',
        slopeBias: 0.7,
        bannerTitle: '💥 2008/09｜雷曼兄弟倒閉！',
        bannerSubtitle: '次貸海嘯席捲華爾街・避開熔斷雷射閘！',
      },
      {
        untilX: 5200,
        eventType: 'WHIPSAW',
        slopeBias: 0.25,
        bannerTitle: '💣 信用市場凍結｜黑天鵝滿天飛',
        bannerSubtitle: '空頭地雷與急彈急殺並存，活下去就是贏家！',
      },
      {
        untilX: 7800,
        eventType: 'FLASH_CRASH',
        slopeBias: 0.68,
        bannerTitle: '📉 恐慌拋售潮｜絕望主跌段',
        bannerSubtitle: '穩住呼吸，抓準道具護盾衝出黑暗！',
      },
      {
        untilX: 10500,
        eventType: 'BULL_RUN',
        slopeBias: -0.62,
        bannerTitle: '🌅 2009 曙光重現｜十年長牛起點',
        bannerSubtitle: '撐過史上最大股災，迎向復甦反彈！',
      },
    ],
  },
];

export const SCENARIO_MAP: Record<ScenarioId, HistoricalScenario> = HISTORICAL_SCENARIOS.reduce(
  (acc, s) => {
    acc[s.id] = s;
    return acc;
  },
  {} as Record<ScenarioId, HistoricalScenario>
);

export function getTodayDailyDateKey(now: Date = new Date()): string {
  return formatTaipeiDateKey(now.getTime());
}

/**
 * 將 YYYY-MM-DD 日期字串轉為全球一致的 32-bit 確定性亂數種子
 */
export function getDailyChallengeSeed(dateKey: string): number {
  const input = `STOCK_ROCKET_DAILY_${dateKey.trim()}`;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h >>> 0) || 20261225;
}

export function getScenarioPhaseAt(
  scenario: HistoricalScenario,
  worldX: number
): ScenarioPhase | null {
  for (const phase of scenario.phases) {
    if (worldX <= phase.untilX) {
      return phase;
    }
  }
  return null;
}
