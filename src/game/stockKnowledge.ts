import type { HitCause, MarketEventType, PowerupKind } from './types';

export type KnowledgeCategory = 'chart' | 'event' | 'risk' | 'invest';

export interface KnowledgeCard {
  id: string;
  category: KnowledgeCategory;
  icon: string;
  title: string;
  enName: string;
  oneLiner: string;
  plainExplain: string;
  rookieTip: string;
  unlockHint: string;
}

export interface QuizQuestion {
  id: string;
  cardId: string;
  question: string;
  options: readonly [string, string, string];
  correctIndex: 0 | 1 | 2;
  explanation: string;
}

export interface RunKnowledgeContext {
  hitCause: HitCause;
  seenEvents: readonly MarketEventType[];
  seenPowerups: readonly PowerupKind[];
  maxCombo: number;
}

export const KNOWLEDGE_CATEGORY_META: Record<
  KnowledgeCategory,
  { label: string; color: string }
> = {
  chart: { label: '📊 看盤走勢', color: '#00ff88' },
  event: { label: '⚡ 市場事件', color: '#c084fc' },
  risk: { label: '🛡️ 風險控管', color: '#38bdf8' },
  invest: { label: '💰 價值投資', color: '#fbbf24' },
};

/**
 * 開局預設贈送解鎖的 2 張新手基礎觀念卡
 */
export const DEFAULT_UNLOCKED_CARD_IDS: readonly string[] = ['red_green', 'bull_bear'];

/**
 * 20 張新手友善白話股票知識卡（4 大分類 × 5 張）
 */
export const KNOWLEDGE_CARDS: readonly KnowledgeCard[] = [
  // ==================== 📊 看盤與走勢 (5) ====================
  {
    id: 'red_green',
    category: 'chart',
    icon: '🚦',
    title: '紅綠漲跌怎麼看？',
    enName: 'Green Up / Red Down',
    oneLiner: '美股與加密貨幣是「綠漲紅跌」，台灣與日韓股市則是「紅漲綠跌」！',
    plainExplain:
      '本遊戲採用美股與國際看盤軟體習慣：上漲變綠色往右上衝，下跌變紅色往下墜。看不同市場的報價時，記得先確認顏色方向才不會高興錯或嚇一跳。',
    rookieTip: '新手看盤第一步：別只看顏色，直接看數字前面的「+」跟「-」號最準！',
    unlockHint: '新手入門預設解鎖',
  },
  {
    id: 'bull_bear',
    category: 'chart',
    icon: '🐂',
    title: '牛市（多頭）與熊市（空頭）',
    enName: 'Bull Market & Bear Market',
    oneLiner: '公牛由下往上頂角代表大漲；大熊由上往下揮掌代表大跌。',
    plainExplain:
      '當大盤持續上漲、大家樂觀搶買，稱為「牛市（多頭）」；當大盤從高點跌幅超過 20%、悲觀氣氛瀰漫，則稱為「熊市（空頭）」。',
    rookieTip: '牛市裡別太驕傲以為自己是股神，熊市裡也別把所有好公司都嚇到亂賣。',
    unlockHint: '新手入門預設解鎖',
  },
  {
    id: 'bollinger',
    category: 'chart',
    icon: '🎯',
    title: '布林通道（Bollinger Bands）',
    enName: 'Bollinger Bands',
    oneLiner: '就像遊戲裡上下發光的軌道，用來觀察股價目前波動是大還是小。',
    plainExplain:
      '布林通道由中間的「移動平均線」與上下兩條「標準差邊界」組成。當通道突然越縮越窄（布林收斂），就像彈簧被壓緊，接下來往往容易出現一波劇烈大漲或大跌！',
    rookieTip: '看到盤面風平浪靜、通道變超窄時別鬆懈，大行情通常就在後面。',
    unlockHint: '在遊戲中經歷「🎯 布林收斂」事件或答對相關題目解鎖',
  },
  {
    id: 'moving_average',
    category: 'chart',
    icon: '〰️',
    title: '均線與順勢而為',
    enName: 'Moving Average (MA)',
    oneLiner: '把過去一段時間的平均成交價連成線，看出股價大方向往哪走。',
    plainExplain:
      '例如「20 日線（月線）」代表過去 20 天買進的人的平均成本。股價穩穩站在均線上方代表多數人有賺錢、氣氛偏多；就像遊戲裡貼著中間主線飛能拿高倍率一樣！',
    rookieTip: '看大趨勢比猜明天漲跌容易得多，順著趨勢走勝率通常較高。',
    unlockHint: '在遊戲中將精準跟單倍率提升至 x2.0 以上或答題解鎖',
  },
  {
    id: 'volume',
    category: 'chart',
    icon: '📶',
    title: '成交量代表什麼？',
    enName: 'Trading Volume',
    oneLiner: '成交量就是「今天有多少人真金白銀進場交易」，畫面底部的柱子就是它。',
    plainExplain:
      '如果股價大漲同時成交量也明顯放大（價漲量增），代表買氣很扎實；如果沒什麼成交量卻亂跳，通常比較容易是假突破或流動性不足。',
    rookieTip: '冷門成交量超低的股票，想買時買不到、想賣時可能也賣不掉，新手先避開。',
    unlockHint: '在遊戲中經歷「⚡ 多空激戰｜劇烈震盪」事件或答題解鎖',
  },

  // ==================== ⚡ 市場大事件 (5) ====================
  {
    id: 'circuit_breaker',
    category: 'event',
    icon: '⚡',
    title: '美股熔斷機制',
    enName: 'Circuit Breaker',
    oneLiner: '大盤暴跌太慘時強制「拔插頭暫停交易」，讓全市場冷靜 15 分鐘！',
    plainExplain:
      '美股 S&P 500 指數單日下跌達 7% 或 13% 會暫停交易 15 分鐘，跌達 20% 則直接提前收盤。就像家裡跳電的保險絲一樣，避免恐慌踩踏讓股市瞬間崩壞。',
    rookieTip: '真正遇到熔斷時千萬別慌張亂按市價單砍倉，先深呼吸確認手頭風險。',
    unlockHint: '在「華爾街極限」撞上熔斷雷射閘，或答對相關題目解鎖',
  },
  {
    id: 'black_swan',
    category: 'event',
    icon: '🦢',
    title: '黑天鵝效應',
    enName: 'Black Swan Event',
    oneLiner: '事前幾乎沒人預測得到，但一旦發生就震撼全球股市的突發重大衝擊。',
    plainExplain:
      '以前歐洲人以為天鵝全都是白色的，直到在澳洲發現黑天鵝。金融市場裡如突發疫情、大型金融機構突然倒閉等極端意外，都像遊戲裡突然飄來的空頭地雷一樣防不勝防。',
    rookieTip: '黑天鵝無法預測，唯一能做的就是永遠留有緊急預備金、絕不把身家全壓滿。',
    unlockHint: '在「華爾街極限」撞上空頭黑天鵝地雷，或答對相關題目解鎖',
  },
  {
    id: 'earnings',
    category: 'event',
    icon: '📑',
    title: '財報季為什麼會暴漲暴跌？',
    enName: 'Earnings Season',
    oneLiner: '上市公司每季交一次「成績單」，重點不只看賺多少，更看有沒有「超乎預期」！',
    plainExplain:
      '哪怕公司賺大錢，如果市場原本期待它考 95 分、結果只考 90 分，股價照樣可能大跌；反之只要表現與未來展望優於預期，就可能像遊戲的「🚀 財報利多」一樣一路衝高。',
    rookieTip: '財報公布隔天波動最劇烈，新手不要在開獎前夕盲目重押賭方向。',
    unlockHint: '在遊戲中經歷「🚀 財報超預期｜多頭飆漲」事件或答題解鎖',
  },
  {
    id: 'fed_rate',
    category: 'event',
    icon: '🏦',
    title: '聯準會升息與降息',
    enName: 'Fed Interest Rate',
    oneLiner: '升息讓借錢變貴、錢回流定存（股市常承壓）；降息讓資金變便宜（常利多股市）。',
    plainExplain:
      '美國聯準會（Fed）就像全球資金的水龍頭。當通膨太高時會透過升息替經濟降溫；經濟轉弱時則降息刺激消費與投資，所以每次開會都讓全球股市屏息以待。',
    rookieTip: '聽懂「升息收水、降息放水」這八個字，就能看懂一半以上的國際財經新聞！',
    unlockHint: '在遊戲中經歷「📉 突發利空｜大盤閃崩」事件或答題解鎖',
  },
  {
    id: 'qe_expand',
    category: 'event',
    icon: '📈',
    title: '量化寬鬆（QE）',
    enName: 'Quantitative Easing',
    oneLiner: '央行大規模印鈔買債把資金灌進市場，就像遊戲裡讓安全通道整個變寬！',
    plainExplain:
      '當利率已經降到接近 0 還不夠救經濟時，央行會啟動 QE 直接向市場注入大量流動性。資金變充裕往往推升股票與資產價格，但也可能帶來後續通貨膨脹。',
    rookieTip: '資金派對終有散場時（QE 縮表），千萬別把寬鬆行情當成永遠不會跌的常態。',
    unlockHint: '在遊戲中拾取「📈 量化寬鬆 QE」道具或答題解鎖',
  },

  // ==================== 🛡️ 風險控管 (5) ====================
  {
    id: 'stop_loss',
    category: 'risk',
    icon: '🛡️',
    title: '停損單（Stop Loss）',
    enName: 'Stop-Loss Order',
    oneLiner: '進場前先設好「最多能虧多少就自動出場」，就像你的免死避險護盾！',
    plainExplain:
      '人性天生討厭認賠，結果常把 5% 小虧凹成 50% 大洞。停損不是承認自己笨，而是買一份保險，確保單一次看錯絕對不會讓你退出市場。',
    rookieTip: '買進前先想好「跌破哪裡我就走」，並且真的照計畫執行！',
    unlockHint: '在遊戲中拾取「🛡️ 避險護盾」道具或答題解鎖',
  },
  {
    id: 'leverage',
    category: 'risk',
    icon: '⚡',
    title: '槓桿投資（兩面刃）',
    enName: 'Leverage Trading',
    oneLiner: '借錢放大你的投資倍數：賺的時候翻倍衝刺，賠的時候也會加倍慘痛！',
    plainExplain:
      '假設開 2 倍槓桿，股票漲 10% 你賺 20%，但股票只要跌 10% 你就虧 20%。遊戲裡的槓桿道具有無敵保護，但現實股市的槓桿**沒有無敵**，一個急跌就可能把本金賠光。',
    rookieTip: '新手前兩年建議先用「現股（不開槓桿）」練習，活下來比賺快錢重要。',
    unlockHint: '在遊戲中拾取「⚡ 槓桿無敵衝刺」道具或答題解鎖',
  },
  {
    id: 'fomo',
    category: 'risk',
    icon: '🔥',
    title: '追高殺低與 FOMO 心態',
    enName: 'Fear Of Missing Out',
    oneLiner: '看到股票狂飆怕沒跟上就衝動高價搶買，結果剛好買在山頂吹風！',
    plainExplain:
      'FOMO 是「錯失恐懼症」。當新聞跟群組人人都在炫耀賺錢時，股價往往已經偏離合理區間太遠；衝動追高就像遊戲裡噴氣過頭直接撞上天花板爆倉！',
    rookieTip: '錯過一波大漲不會虧錢，但衝動追高套牢會真金白銀虧錢。',
    unlockHint: '在遊戲中觸發「追高爆倉（撞擊上緣）」或答題解鎖',
  },
  {
    id: 'margin_call',
    category: 'risk',
    icon: '📉',
    title: '融資斷頭與追繳保證金',
    enName: 'Margin Call',
    oneLiner: '跟券商借錢買股卻大跌到低於警戒線，補不出錢就會被強制賣光（斷頭）！',
    plainExplain:
      '融資買股時，券商會盯著你的「維持率」。一旦股價暴跌到警戒門檻（台股常見為 130%），券商就會發出追繳通知；補不上保證金隔天就會被強制平倉，完全沒機會等反彈。',
    rookieTip: '用閒錢買現股，就算遇到大跌也絕對不會被斷頭，心理壓力小非常多。',
    unlockHint: '在遊戲中觸發「斷頭墜毀（撞擊下緣）」或答題解鎖',
  },
  {
    id: 'diversify',
    category: 'risk',
    icon: '🧺',
    title: '分散投資原則',
    enName: 'Diversification',
    oneLiner: '不要把所有雞蛋放在同一個籃子裡，單一公司出事才不會全軍覆沒。',
    plainExplain:
      '把資金分散到不同產業（例如科技、民生、金融）甚至不同國家或債券，某一家公司遇到黑天鵝爆雷時，其他穩健資產還能幫你撐住整體績效。',
    rookieTip: '對上班族來說，買一檔大盤型 ETF 就是最省事的一鍵分散投資！',
    unlockHint: '在遊戲中拾取「🐢 慢動作看盤」道具或答題解鎖',
  },

  // ==================== 💰 價值與投資 (5) ====================
  {
    id: 'dividend',
    category: 'invest',
    icon: '💰',
    title: '現金股息與殖利率',
    enName: 'Dividend & Yield',
    oneLiner: '公司賺錢後分紅給股東的現金就是股息；「股息 ÷ 股價」就是殖利率。',
    plainExplain:
      '例如股價 100 元、今年發 5 元現金股息，殖利率就是 5%。不過要注意：除息當天股價會先扣除股息金額，要等股價漲回原本價位（填息）才算真正賺到股息喔！',
    rookieTip: '別只挑殖利率超高的股票，要同時看公司獲利穩不穩、會不會「賺了股息賠了價差」。',
    unlockHint: '在遊戲中拾取「💰 股息金幣」或答題解鎖',
  },
  {
    id: 'etf',
    category: 'invest',
    icon: '📦',
    title: 'ETF（指數股票型基金）',
    enName: 'Exchange Traded Fund',
    oneLiner: '一鍵打包幾十家甚至幾百家好公司的「股票綜合便當」，像一般股票一樣買賣！',
    plainExplain:
      '像台灣的 0050、美國的 VOO／SPY，買一張就等於同時當蘋果、微軟、台積電等一大群龍頭企業的小股東，大幅降低單壓一檔股票挑錯公司的風險。',
    rookieTip: '不知道選哪支個股的新手，從低管理費的大盤市值型 ETF 開始最安心。',
    unlockHint: '在遊戲中拾取「🧲 籌碼磁鐵」道具或答題解鎖',
  },
  {
    id: 'dca',
    category: 'invest',
    icon: '📅',
    title: '定期定額（微笑曲線）',
    enName: 'Dollar-Cost Averaging',
    oneLiner: '每個月固定日期投入固定金額買股，高價少買一點、低價自動多買一點。',
    plainExplain:
      '不用天天猜哪裡是最低點！長期持續扣款會自動把買進成本平均化；只要市場長期向上，就算中間經歷先跌後漲，也能走出漂亮的獲利「微笑曲線」。',
    rookieTip: '定期定額最怕在股市下跌時因為害怕而停扣，其實便宜的時候才是撿便宜的關鍵！',
    unlockHint: '透過答對股票知識問答題解鎖',
  },
  {
    id: 'compound',
    category: 'invest',
    icon: '⛄',
    title: '複利效應（利滾利）',
    enName: 'Compound Interest',
    oneLiner: '把賺來的股息與獲利再投入繼續賺錢，時間越長雪球滾得越大！',
    plainExplain:
      '有個超實用的「72 法則」：把 72 除以年化報酬率，大約就是資產翻倍需要的年數。例如年化報酬 8%，大約 72 ÷ 8 = 9 年就能翻倍。',
    rookieTip: '開始投資最好的時間是十年前，其次是今天——越早開始，複利威力越驚人。',
    unlockHint: '透過答對股票知識問答題解鎖',
  },
  {
    id: 'pe_ratio',
    category: 'invest',
    icon: '🏷️',
    title: '本益比（P/E Ratio）',
    enName: 'Price-to-Earnings Ratio',
    oneLiner: '用現在的股價買進這家公司，大概需要「賺幾年才能回本」的快速指標。',
    plainExplain:
      '算法是「股價 ÷ 每股盈餘 (EPS)」。例如股價 100 元、每年每股賺 5 元，本益比就是 20 倍。高成長科技股本益比通常較高，成熟傳產股通常較低，適合跟同產業公司互相比較。',
    rookieTip: '本益比低不一定等於便宜，要小心是不是公司未來獲利正在衰退！',
    unlockHint: '透過答對股票知識問答題解鎖',
  },
];

export const KNOWLEDGE_CARD_MAP: Record<string, KnowledgeCard> = Object.fromEntries(
  KNOWLEDGE_CARDS.map((c) => [c.id, c])
);

/**
 * 24 題新手友善白話股票知識問答題庫（每題 3 選 1，含白話解析）
 */
export const QUIZ_QUESTIONS: readonly QuizQuestion[] = [
  {
    id: 'q_red_green',
    cardId: 'red_green',
    question: '在美股看盤軟體（以及本遊戲）中，股票上漲與下跌分別是什麼顏色？',
    options: ['上漲紅色、下跌綠色', '上漲綠色、下跌紅色', '上漲藍色、下跌黃色'],
    correctIndex: 1,
    explanation: '美股與國際市場習慣「綠漲紅跌」，台灣股市則是「紅漲綠跌」，跨市場看盤記得先確認！',
  },
  {
    id: 'q_bull_bear',
    cardId: 'bull_bear',
    question: '股市常聽到的「牛市」與「熊市」，哪一個代表市場大漲的多頭行情？',
    options: ['牛市（公牛向上頂角）', '熊市（大熊向下揮掌）', '兩個都代表平盤整理'],
    correctIndex: 0,
    explanation: '公牛攻擊是由下往上頂，象徵股價攀升（牛市／多頭）；熊則是由上往下拍擊，象徵下跌（熊市／空頭）。',
  },
  {
    id: 'q_bollinger',
    cardId: 'bollinger',
    question: '技術分析中，「布林通道」上下邊界突然越縮越窄（收斂），通常代表什麼？',
    options: ['這家公司明天要倒閉下市了', '市場正在蓄勢，接下來常容易出現大波動變盤', '代表今天股市提前休市'],
    correctIndex: 1,
    explanation: '布林通道收斂像壓縮彈簧，代表多空陷入膠著，一旦突破往往會迎來一波較大的方向行情！',
  },
  {
    id: 'q_ma',
    cardId: 'moving_average',
    question: '看盤常說的「20 日均線（月線）」，簡單來說代表什麼意思？',
    options: ['這支股票 20 天後的保證目標價', '過去 20 個交易日買進者的平均成交價格', '公司每 20 天發一次股息的日期'],
    correctIndex: 1,
    explanation: '均線就是過去一段時間的平均成交價，能幫新手一眼看出股價大趨勢是往上還是往下。',
  },
  {
    id: 'q_volume',
    cardId: 'volume',
    question: '如果一檔股票大漲，同時「成交量」也明顯放大，通常代表什麼訊號？',
    options: ['大家都在真金白銀積極買進，漲勢較有支撐', '完全沒有人想買這支股票', '代表券商系統當機了'],
    correctIndex: 0,
    explanation: '「價漲量增」代表有大量資金實際進場承接，通常比沒什麼成交量的上漲更扎實。',
  },
  {
    id: 'q_circuit_breaker',
    cardId: 'circuit_breaker',
    question: '美股大盤（S&P 500）單日暴跌達幾％時，會觸發第一階段「熔斷機制」暫停交易 15 分鐘？',
    options: ['下跌 2%', '下跌 7%', '下跌 50%'],
    correctIndex: 1,
    explanation: '美股熔斷門檻分別是跌 7%（暫停 15 分鐘）、13%（暫停 15 分鐘）與 20%（當日休市），讓市場冷靜！',
  },
  {
    id: 'q_black_swan',
    cardId: 'black_swan',
    question: '金融市場常說的「黑天鵝事件」是指哪一種情況？',
    options: ['動物園逃跑的事件', '事前極難預測、發生後對市場造成巨大衝擊的突發意外', '每個月固定公布的水電費帳單'],
    correctIndex: 1,
    explanation: '黑天鵝象徵極端罕見卻衝擊巨大的突發事件（如重大疫情或金融機構無預警倒閉），因此控管風險很重要。',
  },
  {
    id: 'q_earnings',
    cardId: 'earnings',
    question: '為什麼有時公司公布財報「明明有賺錢」，隔天股價卻反而大跌？',
    options: ['因為賺的錢或未來展望「低於市場原本的高預期」', '因為公司賺太多錢被罰款', '因為禮拜五股市不能上漲'],
    correctIndex: 0,
    explanation: '股市反應的是「預期落差」：原本大家以為考 95 分、結果考 85 分，股價就可能出現利多出盡回跌。',
  },
  {
    id: 'q_fed_hike',
    cardId: 'fed_rate',
    question: '一般而言，美國聯準會（Fed）宣布「大幅升息」時，對多數高估值科技股通常偏什麼影響？',
    options: ['借錢與資金成本變貴，短線通常較容易承壓', '一定會立刻漲停板', '跟全球股市完全沒有關係'],
    correctIndex: 0,
    explanation: '升息代表利率變高、資金成本上升且定存吸引力增加，對仰賴未來成長的科技股短線常帶來壓力。',
  },
  {
    id: 'q_qe',
    cardId: 'qe_expand',
    question: '央行啟動「量化寬鬆（QE）」政策，白話來說是在做什麼？',
    options: ['把所有銀行的現金燒毀減少流通', '大規模釋放資金買進債券，替市場注入大量流動性', '規定每人每天只能買 1 張股票'],
    correctIndex: 1,
    explanation: 'QE 就是央行大開資金水龍頭替市場注入活水，常帶動市場風險偏好與資產價格回溫。',
  },
  {
    id: 'q_stop_loss',
    cardId: 'stop_loss',
    question: '在買進股票前先設定好「停損點（Stop Loss）」，最主要的目的是什麼？',
    options: ['保證每一筆交易都一定會賺錢', '限制單筆看錯時的最大虧損，保護本金不被一次重創', '用來跟券商領取免費贈品'],
    correctIndex: 1,
    explanation: '停損就像遊戲裡的避險護盾：看錯方向時果斷小賠出場，留得青山在才有機會反敗為勝。',
  },
  {
    id: 'q_leverage',
    cardId: 'leverage',
    question: '關於「開槓桿（借錢放大投資倍數）」的敘述，哪一個是正確的？',
    options: ['只會放大獲利，虧損不會被放大', '獲利與虧損都會同時被等比例放大，風險極高', '新手一進場應該先開 10 倍槓桿最安全'],
    correctIndex: 1,
    explanation: '槓桿是雙面刃！現實市場沒有無敵護體，虧損同樣會加倍放大，新手建議先用現股不開槓桿。',
  },
  {
    id: 'q_fomo',
    cardId: 'fomo',
    question: '看到股票連續飆漲好幾天，因為害怕錯過行情就衝動高價搶進，這種心態稱為什麼？',
    options: ['FOMO（錯失恐懼症）', '定期定額', '價值投資'],
    correctIndex: 0,
    explanation: 'FOMO（Fear Of Missing Out）最容易讓人買在短線高點「追高套牢」，保持冷靜評估風險才是上策！',
  },
  {
    id: 'q_margin_call',
    cardId: 'margin_call',
    question: '新聞常說有投資人「融資斷頭」，指的是發生了什麼事？',
    options: ['股票賺太多被強制提款', '借錢買股後大跌低於維持率，補不出保證金被強制賣出平倉', '忘記登入看盤 App 的密碼'],
    correctIndex: 1,
    explanation: '使用融資買股遇到急跌時，若補不上追繳保證金就會被券商強制賣出（斷頭），失去等待反彈的機會。',
  },
  {
    id: 'q_diversify',
    cardId: 'diversify',
    question: '投資理財常強調「不要把所有雞蛋放在同一個籃子」，這是指哪個觀念？',
    options: ['把所有錢全壓在朋友報的一支明牌上', '透過分散投資不同標的／產業來降低單一暴雷風險', '每天把股票全部賣掉再重買'],
    correctIndex: 1,
    explanation: '適當分散配置（或買入大盤型 ETF）能有效避免單一公司發生黑天鵝就讓整體資產崩潰。',
  },
  {
    id: 'q_dividend_yield',
    cardId: 'dividend',
    question: '一檔股票股價 100 元、今年配發現金股息 6 元，它的現金殖利率大約是多少？',
    options: ['6%', '16%', '60%'],
    correctIndex: 0,
    explanation: '現金殖利率公式為「現金股息 ÷ 股價」，6 ÷ 100 = 6%。別忘了還要觀察後續有沒有順利「填息」喔！',
  },
  {
    id: 'q_fill_dividend',
    cardId: 'dividend',
    question: '拿到現金股息後，股價必須「漲回除息前的價格」才算真正賺到股息，這稱為什麼？',
    options: ['填息', '熔斷', '斷頭'],
    correctIndex: 0,
    explanation: '除息當天股價會先扣除配發的金額，若股價遲遲漲不回來就是「貼息」，順利漲回去才叫真正「填息」！',
  },
  {
    id: 'q_etf',
    cardId: 'etf',
    question: '為什麼很多理財入門書都會推薦新手從「大盤型 ETF（如 0050、VOO）」開始？',
    options: ['因為 ETF 永遠保證只漲不跌', '一檔就能分散持有一大群龍頭公司，降低挑錯個股的風險', '因為買 ETF 不用花錢'],
    correctIndex: 1,
    explanation: '大盤市值型 ETF 幫你一鍵打包市場頂尖企業並自動汰弱留強，非常適合沒時間研究財報的新手。',
  },
  {
    id: 'q_dca',
    cardId: 'dca',
    question: '「定期定額」投資時，遇到股市下跌變便宜，理論上應該怎麼做？',
    options: ['繼續紀律扣款，用相同金額買到更多股數壓低平均成本', '立刻恐慌全部停扣並發誓再也不看', '改去借高利貸全押'],
    correctIndex: 0,
    explanation: '定期定額的精髓就是下跌時能自動買到更多便宜單位數，等行情回升就能走出獲利微笑曲線！',
  },
  {
    id: 'q_rule_72',
    cardId: 'compound',
    question: '用理財超好用的「72 法則」估算：如果年化複利報酬率是 8%，本金大概幾年會翻倍？',
    options: ['約 3 年', '約 9 年（72 ÷ 8）', '約 30 年'],
    correctIndex: 1,
    explanation: '72 法則是估算複利翻倍時間的神器：72 ÷ 年化報酬率(%) ≈ 翻倍所需年數，8% 約 9 年翻倍！',
  },
  {
    id: 'q_pe',
    cardId: 'pe_ratio',
    question: '如果一家公司股價 120 元、每年每股賺 6 元（EPS = 6），它的「本益比（P/E）」是多少倍？',
    options: ['20 倍（120 ÷ 6）', '6 倍', '720 倍'],
    correctIndex: 0,
    explanation: '本益比 = 股價 ÷ 每股盈餘 (EPS)，120 ÷ 6 = 20 倍，可想像成以目前獲利能力約 20 年回本。',
  },
  {
    id: 'q_fed_cut',
    cardId: 'fed_rate',
    question: '當央行宣布「降息」讓借貸利率變低時，通常被市場解讀為哪種方向？',
    options: ['資金變便宜，通常有助於刺激投資與市場活絡', '代表不能再買賣股票', '一定會立刻觸發熔斷'],
    correctIndex: 0,
    explanation: '降息通常用來降低企業借貸成本與活絡經濟，但在經濟嚴重衰退時的緊急降息仍須留意基本面變化。',
  },
  {
    id: 'q_emergency_fund',
    cardId: 'stop_loss',
    question: '開始買股票之前，理財專家最常提醒新手要先做好哪一件事？',
    options: ['把所有生活費跟房租都直接拿去買股票', '先存好 3～6 個月緊急預備金，只用「閒錢」投資', '先花大錢買來路不明的必勝明牌'],
    correctIndex: 1,
    explanation: '用生活費投資只要一跌就會慌張亂賣；留好緊急預備金、只拿閒錢投資，心態穩了勝率才會高！',
  },
  {
    id: 'q_compound_time',
    cardId: 'compound',
    question: '在複利效應的公式裡，哪一個因素往往比「追求一夕暴富」更能滾出大雪球？',
    options: ['足夠長的「投資時間」加上穩健持續的報酬', '每天盲目買進賣出幾十次', '只看別人截圖就跟著衝'],
    correctIndex: 0,
    explanation: '巴菲特絕大部分財富都是 50 歲之後靠時間複利滾出來的——活在市場裡越久，雪球越驚人！',
  },
];

export const QUIZ_QUESTION_MAP: Record<string, QuizQuestion> = Object.fromEntries(
  QUIZ_QUESTIONS.map((q) => [q.id, q])
);

/**
 * 16 則首頁輪播「交易員白話金句與冷知識」
 */
export const TRADER_QUOTES: readonly string[] = [
  '💡 冷知識：美股是「綠漲紅跌」，台股是「紅漲綠跌」，跨市場看盤別被顏色嚇到！',
  '💡 新手鐵律：先留好 3～6 個月緊急預備金，只用閒錢買股票心態才不會崩。',
  '💡 停損不是認輸，而是留著本金參加下一局——就像遊戲裡的避險護盾！',
  '💡 巴菲特名言：「別人恐懼我貪婪，別人貪婪我恐懼。」',
  '💡 冷知識：72 法則超好用！72 ÷ 年化報酬率(%) ≈ 你的資產翻倍所需年數。',
  '💡 看到布林通道越縮越窄先別鬆懈，大漲或大跌的大變盤常常就在後面。',
  '💡 現實股市開槓桿「沒有無敵護體」，賺會翻倍、賠也會加倍喔！',
  '💡 錯過一波大漲不會虧錢，但 FOMO 衝動追高買在山頂會真金白銀虧錢。',
  '💡 除息領到股息別急著慶祝，要等股價漲回原本價位（填息）才算真正賺到！',
  '💡 不知道選哪家公司？買一檔大盤型 ETF 就能一鍵當幾十家龍頭企業的股東。',
  '💡 美股 S&P 500 單日跌 7% 就會「熔斷」暫停交易 15 分鐘，讓全市場先冷靜！',
  '💡 定期定額的精髓：下跌變便宜時別停扣，那是幫你自動壓低成本的微笑曲線。',
  '💡 財報公布重點不是賺多少，而是「有沒有比市場原本期待的更厲害」。',
  '💡 記住八個字：「升息收水、降息放水」，就能看懂一半以上的國際財經新聞！',
  '💡 冷知識：公牛往上頂角代表大漲（牛市），大熊往下揮掌代表大跌（熊市）。',
  '💡 活在市場裡比猜中一次翻倍更重要——控制風險，時間會站在你這邊！',
];

/**
 * 依據本局死因、吃過的道具與遇過的市場事件，智慧挑出最適合的「今日盤後復盤小卡」
 */
export function pickReviewCardForRun(
  ctx: RunKnowledgeContext,
  unlockedIds: ReadonlySet<string>
): KnowledgeCard {
  const candidates: string[] = [];

  // 1. 優先根據本局爆倉死因配對最有共鳴的知識
  if (ctx.hitCause === 'obstacle_gate') candidates.push('circuit_breaker');
  else if (ctx.hitCause === 'obstacle_mine') candidates.push('black_swan');
  else if (ctx.hitCause === 'top') candidates.push('fomo');
  else if (ctx.hitCause === 'bottom') candidates.push('margin_call');

  // 2. 接著加入本局遇到的市場事件與吃到的道具
  for (const ev of ctx.seenEvents) {
    if (ev === 'SQUEEZE') candidates.push('bollinger');
    if (ev === 'BULL_RUN') candidates.push('earnings');
    if (ev === 'FLASH_CRASH') candidates.push('fed_rate');
    if (ev === 'WHIPSAW') candidates.push('volume');
  }
  for (const pw of ctx.seenPowerups) {
    if (pw === 'SHIELD') candidates.push('stop_loss');
    if (pw === 'TURBO') candidates.push('leverage');
    if (pw === 'QE_EXPAND') candidates.push('qe_expand');
    if (pw === 'DIVIDEND') candidates.push('dividend');
    if (pw === 'MAGNET') candidates.push('etf');
    if (pw === 'SLOW_MO') candidates.push('diversify');
  }
  if (ctx.maxCombo >= 2.0) {
    candidates.push('moving_average');
  }

  // 優先回傳候選清單裡「尚未解鎖」或第一個精準情境卡
  const uniqueCandidates = Array.from(new Set(candidates)).filter((id) =>
    Boolean(KNOWLEDGE_CARD_MAP[id])
  );

  const lockedRelevant = uniqueCandidates.find((id) => !unlockedIds.has(id));
  if (lockedRelevant) {
    return KNOWLEDGE_CARD_MAP[lockedRelevant];
  }
  if (uniqueCandidates.length > 0) {
    return KNOWLEDGE_CARD_MAP[uniqueCandidates[0]];
  }

  // 保底：挑一張尚未解鎖的新卡或隨機回傳一張
  const anyLocked = KNOWLEDGE_CARDS.find((c) => !unlockedIds.has(c.id));
  return anyLocked ?? KNOWLEDGE_CARDS[Math.floor(Math.random() * KNOWLEDGE_CARDS.length)];
}

/**
 * 依據本局情境與已答對清單，挑選一題最適合的問答題（優先挑尚未答對的題目）
 */
export function pickQuizQuestion(
  ctx: RunKnowledgeContext | null,
  answeredIds: ReadonlySet<string>,
  rng: () => number = Math.random
): QuizQuestion {
  const preferredCardIds = new Set<string>();
  if (ctx) {
    if (ctx.hitCause === 'obstacle_gate') preferredCardIds.add('circuit_breaker');
    if (ctx.hitCause === 'obstacle_mine') preferredCardIds.add('black_swan');
    if (ctx.hitCause === 'top') preferredCardIds.add('fomo');
    if (ctx.hitCause === 'bottom') preferredCardIds.add('margin_call');
    ctx.seenPowerups.forEach((pw) => {
      if (pw === 'SHIELD') preferredCardIds.add('stop_loss');
      if (pw === 'TURBO') preferredCardIds.add('leverage');
      if (pw === 'QE_EXPAND') preferredCardIds.add('qe_expand');
      if (pw === 'DIVIDEND') preferredCardIds.add('dividend');
    });
  }

  const unanswered = QUIZ_QUESTIONS.filter((q) => !answeredIds.has(q.id));
  const poolUnansweredRelevant = unanswered.filter((q) => preferredCardIds.has(q.cardId));

  const pickFrom = (arr: readonly QuizQuestion[]) =>
    arr[Math.floor(rng() * arr.length) % arr.length];

  if (poolUnansweredRelevant.length > 0) return pickFrom(poolUnansweredRelevant);
  if (unanswered.length > 0) return pickFrom(unanswered);
  return pickFrom(QUIZ_QUESTIONS);
}
