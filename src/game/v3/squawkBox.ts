export type SquawkSentiment = 'BULLISH' | 'BEARISH' | 'WHIPSAW' | 'MYSTERY';

export interface SquawkMutationCommand {
  eventType: 'BULL_RUN' | 'FLASH_CRASH' | 'WHIPSAW' | 'SQUEEZE';
  /** 建議疊加於賽道的斜率微調（上漲負值、下跌正值） */
  slopeNudge: number;
  durationSec: number;
  bannerColor: string;
  label: string;
}

export interface SquawkNewsItem {
  id: string;
  sentiment: SquawkSentiment;
  tag: string;
  headline: string;
  voiceText: string;
  mutationCommand: SquawkMutationCommand;
}

export interface ActiveSquawkAlert {
  item: SquawkNewsItem;
  countdownSec: number;
  totalCountdownSec: number;
  triggered: boolean;
  isLiveFeed: boolean;
}

export interface SquawkBoxOptions {
  voiceEnabled?: boolean;
  rng?: () => number;
  minIntervalSec?: number;
  maxIntervalSec?: number;
  countdownSec?: number;
}

function makeCommand(sentiment: SquawkSentiment): SquawkMutationCommand {
  switch (sentiment) {
    case 'BULLISH':
      return {
        eventType: 'BULL_RUN',
        slopeNudge: -0.42,
        durationSec: 6.5,
        bannerColor: '#00ff88',
        label: '🚀 利多狂噴！資金湧入拉升',
      };
    case 'BEARISH':
      return {
        eventType: 'FLASH_CRASH',
        slopeNudge: 0.46,
        durationSec: 6.0,
        bannerColor: '#ff3366',
        label: '📉 利空突襲！主力倒貨急殺',
      };
    case 'WHIPSAW':
      return {
        eventType: 'WHIPSAW',
        slopeNudge: 0.08,
        durationSec: 7.0,
        bannerColor: '#fbbf24',
        label: '⚡ 多空雙巴！高頻劇烈洗盤',
      };
    case 'MYSTERY':
      return {
        eventType: 'SQUEEZE',
        slopeNudge: -0.15,
        durationSec: 6.5,
        bannerColor: '#c084fc',
        label: '🔮 神秘異動！籌碼極限收斂',
      };
  }
}

function createNewsItem(
  id: string,
  sentiment: SquawkSentiment,
  tag: string,
  headline: string,
  voiceText?: string
): SquawkNewsItem {
  return {
    id,
    sentiment,
    tag,
    headline,
    voiceText: voiceText ?? `${tag.replace(/[【】]/g, '')}，${headline}`,
    mutationCommand: makeCommand(sentiment),
  };
}

/**
 * 36 條繁體中文超爆笑財經對講機快訊庫（9 利多 / 9 利空 / 9 震盪 / 9 神秘消息）
 */
export const SQUAWK_NEWS_BANK: readonly SquawkNewsItem[] = [
  // === 利多 BULLISH (9) ===
  createNewsItem('b1', 'BULLISH', '【緊急快訊】', '央行宣布把印鈔機超頻到 240Hz，熱錢全面湧進！'),
  createNewsItem('b2', 'BULLISH', '【科技爆發】', 'AI 晶片執行長穿新皮衣登台，全場機構直接市價敲進！'),
  createNewsItem('b3', 'BULLISH', '【散戶奇蹟】', '知名反指標大師高喊崩盤，大盤聞訊垂直暴漲！'),
  createNewsItem('b4', 'BULLISH', '【財報驚喜】', '護國神山法說會只說了兩個字「很好」，外資連夜調升目標價！'),
  createNewsItem('b5', 'BULLISH', '【資金狂潮】', '全球退休基金誤把買單多打三個零，引爆史詩級軋空！'),
  createNewsItem('b6', 'BULLISH', '【加密狂喜】', '巨鯨把十年冷錢包密碼找回來了，宣布全倉鎖倉不賣！'),
  createNewsItem('b7', 'BULLISH', '【神秘利多】', '某工程師在上班時間偷飛股海火箭，公司股價離奇暴漲 8%！'),
  createNewsItem('b8', 'BULLISH', '【併購傳聞】', '兩大科技巨頭宣布聯手開發月球算力中心，多頭全面點火！'),
  createNewsItem('b9', 'BULLISH', '【股息豪發】', '董事會喝太嗨宣布今年現金股利翻倍，存股族集體起立鼓掌！'),

  // === 利空 BEARISH (9) ===
  createNewsItem('r1', 'BEARISH', '【央行突襲】', '聯準會主席皺了一下眉頭，演算法瞬間解讀為升息五碼！'),
  createNewsItem('r2', 'BEARISH', '【主力出貨】', '外資報告上午喊買進、下午反手倒貨十萬張，多頭防線失守！'),
  createNewsItem('r3', 'BEARISH', '【法說變法會】', '董事長在鏡頭前嘆了一口長氣，大盤三秒內自由落體！'),
  createNewsItem('r4', 'BEARISH', '【黑天鵝警報】', '某對沖基金實習生按錯鍵把整個科技板塊市價全砍了！'),
  createNewsItem('r5', 'BEARISH', '【融資斷頭】', '大盤跌破整數關卡，券商追繳簡訊塞爆全台電信基地台！'),
  createNewsItem('r6', 'BEARISH', '【泡沫破滅】', '知名迷因幣創辦人宣布去種田，槓桿多軍集體蒸發！'),
  createNewsItem('r7', 'BEARISH', '【通膨復燃】', '街口珍奶漲破九十元，市場恐慌通膨失控大舉拋售！'),
  createNewsItem('r8', 'BEARISH', '【財報爆雷】', 'CFO 在財報會議上忘記關麥克風說了聲「完了」，股價瞬間跳水！'),
  createNewsItem('r9', 'BEARISH', '【監管重拳】', '證交所宣布啟動特別關切模式，投機資金火速撤退！'),

  // === 震盪 WHIPSAW (9) ===
  createNewsItem('w1', 'WHIPSAW', '【多空雙巴】', '最新 CPI 數據跟預期分毫不差，多頭與空頭當場互毆！'),
  createNewsItem('w2', 'WHIPSAW', '【烏龍快訊】', '外媒先報降息又在兩秒後更正，量化程式集體精神錯亂！'),
  createNewsItem('w3', 'WHIPSAW', '【期權結算】', '今日四巫日結算開打，莊家把指數精準釘在最痛的點位洗盤！'),
  createNewsItem('w4', 'WHIPSAW', '【當沖大亂鬥】', '隔日沖主力與當沖散戶正面對撞，K 線畫出超完美心電圖！'),
  createNewsItem('w5', 'WHIPSAW', '【口水戰開打】', '兩位華爾街大老在直播互嗆看多看空，行情一秒天堂一秒地獄！'),
  createNewsItem('w6', 'WHIPSAW', '【消息反轉】', '傳聞中的重磅利多被公司澄清「還在評估」，短線籌碼劇烈換手！'),
  createNewsItem('w7', 'WHIPSAW', '【高頻洗盤】', '交易室冷氣故障過熱，高頻交易機器人開始上下瘋狂抽插！'),
  createNewsItem('w8', 'WHIPSAW', '【盤中插針】', '比特幣十秒內先漲 5% 再跌 6%，多空雙邊合約同時爆倉！'),
  createNewsItem('w9', 'WHIPSAW', '【量能暴衝】', '尾盤最後五分鐘爆出神秘巨量，無人知道誰在買誰在賣！'),

  // === 神秘消息 MYSTERY (9) ===
  createNewsItem('m1', 'MYSTERY', '【神秘內線】', '茶水間阿姨突然把定存全部解約，市場屏息等待大行情！'),
  createNewsItem('m2', 'MYSTERY', '【籌碼收斂】', '連續十分鐘成交量靜止如水面，暴風雨前的極致窒息量來了！'),
  createNewsItem('m3', 'MYSTERY', '【暗池異動】', '華爾街暗池出現十億美元神秘掛單，通道正在急速收窄！'),
  createNewsItem('m4', 'MYSTERY', '【玄學看盤】', '華爾街交易員改看水逆星象下單，布林通道縮到比頭髮還細！'),
  createNewsItem('m5', 'MYSTERY', '【外星訊號】', '交易所伺服器收到來自月球基地的限價單，即將爆發大波動！'),
  createNewsItem('m6', 'MYSTERY', '【主力鎖籌】', '大股東連續三十天只買不賣，籌碼高度集中準備變盤！'),
  createNewsItem('m7', 'MYSTERY', '【極秘會議】', '各國央行總裁密室會談超過四小時，全市場緊盯出口大門！'),
  createNewsItem('m8', 'MYSTERY', '【停牌預告】', '權值龍頭宣布重大訊息待公布，投資人雙手合十祈禱中！'),
  createNewsItem('m9', 'MYSTERY', '【宇宙訊號】', '某散戶忘記設停損就出門旅遊，冥冥之中正醞釀宇宙級變盤！'),
] as const;

const BULL_KEYWORDS = ['漲', '創高', '降息', '利多', '爆發', '買進', '突破', 'rally', 'surge', 'bull', 'record high'];
const BEAR_KEYWORDS = ['跌', '崩', '升息', '利空', '危機', '暴跌', '重挫', 'crash', 'plunge', 'drop', 'bear', 'inflation'];
const WHIPSAW_KEYWORDS = ['震盪', '雙巴', '拉鋸', '反轉', 'volatile', 'whipsaw', 'mixed'];

/**
 * 根據新聞標題關鍵字推論市場情緒，供真實公開新聞快訊自動轉換為賽道異變指令
 */
export function classifyHeadlineSentiment(headline: string): SquawkSentiment {
  const lower = headline.toLowerCase();
  let bullHits = 0;
  let bearHits = 0;
  let whipHits = 0;

  for (const kw of BULL_KEYWORDS) {
    if (lower.includes(kw)) bullHits++;
  }
  for (const kw of BEAR_KEYWORDS) {
    if (lower.includes(kw)) bearHits++;
  }
  for (const kw of WHIPSAW_KEYWORDS) {
    if (lower.includes(kw)) whipHits++;
  }

  if (whipHits > 0 || (bullHits > 0 && bearHits > 0)) return 'WHIPSAW';
  if (bullHits > bearHits) return 'BULLISH';
  if (bearHits > bullHits) return 'BEARISH';
  return 'MYSTERY';
}

export class SquawkBoxManager {
  private voiceEnabled: boolean;
  private readonly rng: () => number;
  private readonly minIntervalSec: number;
  private readonly maxIntervalSec: number;
  private readonly defaultCountdownSec: number;

  private liveQueue: SquawkNewsItem[] = [];
  private usedIds = new Set<string>();
  private nextBroadcastInSec = 0;
  private activeAlert: ActiveSquawkAlert | null = null;
  private alertLingerSec = 0;

  constructor(options: SquawkBoxOptions = {}) {
    this.voiceEnabled = options.voiceEnabled ?? true;
    this.rng = options.rng ?? Math.random;
    this.minIntervalSec = Math.max(5, options.minIntervalSec ?? 22);
    this.maxIntervalSec = Math.max(this.minIntervalSec, options.maxIntervalSec ?? 32);
    this.defaultCountdownSec = Math.max(1, options.countdownSec ?? 3);
    this.reset();
  }

  public setVoiceEnabled(enabled: boolean): void {
    this.voiceEnabled = enabled;
    if (!enabled) {
      this.stopSpeech();
    }
  }

  public isVoiceEnabled(): boolean {
    return this.voiceEnabled;
  }

  public reset(): void {
    this.usedIds.clear();
    this.activeAlert = null;
    this.alertLingerSec = 0;
    this.nextBroadcastInSec = this.pickNextInterval();
    this.stopSpeech();
  }

  /**
   * 載入財經頭條快訊：預設直接安全使用內建 36 條繁中爆笑快訊庫（避免瀏覽器對不支援 CORS 的外部網址報錯）；
   * 若呼叫端明確傳入自訂 `fetcher`（例如測試替身或已開 CORS 的代理端點），則照常解析並注入快訊佇列。
   */
  public async fetchLiveHeadlines(
    fetcher?: (url: string) => Promise<{ ok: boolean; json: () => Promise<unknown> }>,
    feedUrl = ''
  ): Promise<{ loadedLive: number; usingFallback: boolean }> {
    if (!fetcher) {
      return { loadedLive: 0, usingFallback: true };
    }

    try {
      const res = await fetcher(feedUrl);
      if (!res.ok) {
        return { loadedLive: 0, usingFallback: true };
      }
      const data = (await res.json()) as {
        Data?: Array<{ id?: string | number; title?: string }>;
        items?: Array<{ title?: string }>;
      };
      const rawList = Array.isArray(data.Data)
        ? data.Data
        : Array.isArray(data.items)
          ? data.items
          : [];

      const parsed: SquawkNewsItem[] = [];
      for (let i = 0; i < Math.min(12, rawList.length); i++) {
        const title = (rawList[i]?.title ?? '').trim();
        if (!title) continue;
        const sentiment = classifyHeadlineSentiment(title);
        parsed.push(
          createNewsItem(
            `live_${i}_${title.slice(0, 8)}`,
            sentiment,
            '【全球即時快訊】',
            title.slice(0, 68),
            `即時財經快訊，${title.slice(0, 68)}`
          )
        );
      }

      if (parsed.length === 0) {
        return { loadedLive: 0, usingFallback: true };
      }
      this.liveQueue = parsed;
      return { loadedLive: parsed.length, usingFallback: false };
    } catch {
      return { loadedLive: 0, usingFallback: true };
    }
  }

  /**
   * 立刻發出一則無線電快訊並啟動 3 秒異變倒數
   */
  public triggerNow(customItem?: SquawkNewsItem): ActiveSquawkAlert {
    let isLiveFeed = false;
    let item = customItem;

    if (!item) {
      if (this.liveQueue.length > 0) {
        item = this.liveQueue.shift()!;
        isLiveFeed = true;
      } else {
        item = this.pickRandomBankItem();
      }
    }

    this.activeAlert = {
      item,
      countdownSec: this.defaultCountdownSec,
      totalCountdownSec: this.defaultCountdownSec,
      triggered: false,
      isLiveFeed,
    };
    this.alertLingerSec = 3.2;
    this.nextBroadcastInSec = this.pickNextInterval();

    this.speak(item.voiceText);
    return { ...this.activeAlert };
  }

  /**
   * 每幀更新：自動依 22~32 秒週期播報快訊，並於 3 秒倒數結束時回傳賽道異變指令
   */
  public update(dtSec: number): {
    newAlert: ActiveSquawkAlert | null;
    mutationTriggered: SquawkMutationCommand | null;
    activeAlert: ActiveSquawkAlert | null;
  } {
    const safeDt = Math.max(0, Math.min(0.5, dtSec));
    let newAlert: ActiveSquawkAlert | null = null;
    let mutationTriggered: SquawkMutationCommand | null = null;

    if (this.activeAlert) {
      if (!this.activeAlert.triggered) {
        this.activeAlert.countdownSec = Math.max(0, this.activeAlert.countdownSec - safeDt);
        if (this.activeAlert.countdownSec <= 0) {
          this.activeAlert.triggered = true;
          mutationTriggered = { ...this.activeAlert.item.mutationCommand };
        }
      } else {
        this.alertLingerSec -= safeDt;
        if (this.alertLingerSec <= 0) {
          this.activeAlert = null;
        }
      }
    } else {
      this.nextBroadcastInSec -= safeDt;
      if (this.nextBroadcastInSec <= 0) {
        newAlert = this.triggerNow();
      }
    }

    return {
      newAlert,
      mutationTriggered,
      activeAlert: this.getActiveAlert(),
    };
  }

  public getActiveAlert(): ActiveSquawkAlert | null {
    return this.activeAlert ? { ...this.activeAlert } : null;
  }

  public stopSpeech(): void {
    if (typeof window === 'undefined' || typeof window.speechSynthesis === 'undefined') return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // 忽略環境不支援例外
    }
  }

  private speak(text: string): void {
    if (!this.voiceEnabled) return;
    if (
      typeof window === 'undefined' ||
      typeof window.speechSynthesis === 'undefined' ||
      typeof SpeechSynthesisUtterance === 'undefined'
    ) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'zh-TW';
      utter.rate = 1.24; // 急促交易室廣播語速
      utter.pitch = 1.06;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // 靜默容錯，不影響遊戲主迴圈
    }
  }

  private pickNextInterval(): number {
    return this.minIntervalSec + this.rng() * (this.maxIntervalSec - this.minIntervalSec);
  }

  private pickRandomBankItem(): SquawkNewsItem {
    const unused = SQUAWK_NEWS_BANK.filter((item) => !this.usedIds.has(item.id));
    const pool = unused.length > 0 ? unused : SQUAWK_NEWS_BANK;
    if (unused.length === 0) {
      this.usedIds.clear();
    }
    const idx = Math.floor(this.rng() * pool.length) % pool.length;
    const chosen = pool[idx];
    this.usedIds.add(chosen.id);
    return chosen;
  }
}
