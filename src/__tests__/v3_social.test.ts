import { describe, expect, it, vi } from 'vitest';

vi.mock('../firebase/config', () => ({
  getDbInstance: () => null,
}));
import {
  CoPilotBondManager,
  buildBreakupShareText,
  drawCoPilotTether,
  renderBreakupContractCanvas,
} from '../game/v3/coPilotBond';
import {
  MAX_EPITAPH_LENGTH,
  PRESET_TOMBSTONES,
  TombstoneFieldTracker,
  drawTombstones,
  plantTombstone,
  sanitizeEpitaph,
} from '../game/v3/tombstones';
import {
  SPECTATOR_START_CHIPS,
  SPOTLIGHT_SNIPE_THRESHOLD,
  UndergroundBettingManager,
  drawSpotlightSnipeOverlay,
} from '../game/v3/undergroundBetting';
import {
  InsiderMoleManager,
  MEETING_DURATION_SEC,
  MEETING_INTERVAL_SEC,
  SABOTAGE_COOLDOWN_SEC,
} from '../game/v3/insiderMole';
import {
  AnchorReplayManager,
  renderMarginCallNoticeCanvas,
} from '../game/v3/anchorReplay';
import {
  RivalGhostRecorder,
  RivalGhostRunner,
  buildRivalChallengeUrl,
  decodeRivalGhost,
  encodeRivalGhost,
  getRivalGhostFromUrl,
  renderBobaRevengeCertificateCanvas,
} from '../game/v3/rivalGhost';

function createMockCanvas() {
  const gradStub = { addColorStop: vi.fn() };
  const ctx = {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    roundRect: vi.fn(),
    rect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillText: vi.fn(),
    setLineDash: vi.fn(),
    createLinearGradient: vi.fn(() => gradStub),
    createRadialGradient: vi.fn(() => gradStub),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D;

  return {
    width: 0,
    height: 0,
    getContext: vi.fn(() => ctx),
    ctx,
  };
}

describe('#7 雙人連帶保證船 (coPilotBond.ts)', () => {
  it('應正確追蹤 100x 高槓桿膨脹、保險救命與公審絕交協議書歸因', () => {
    const bond = new CoPilotBondManager(
      { id: 'p1', name: '阿傑', skinId: 'classic' },
      { id: 'p2', name: '阿明', skinId: 'doge' }
    );

    bond.setLeverage(100);
    expect(bond.getState().hitboxScale).toBeGreaterThan(1.7);
    expect(bond.getState().yolo100xCount).toBe(1);

    expect(bond.activateInsurance()).toBe(true);
    expect(bond.activateInsurance()).toBe(false); // 冷卻中不可重複開
    expect(bond.consumeInsuranceSave()).toBe(true);
    expect(bond.getState().insuranceSaves).toBe(1);

    bond.update(6.0);
    bond.recordPilotFrame(4.0, true, false);

    const summary = bond.finalizeCrash('觸發熔斷雷射閘', 3450, '2026/12/26 12:45:00');
    expect(summary.pilotBlamePct + summary.leveragerBlamePct).toBe(100);
    expect(summary.primaryCulpritRole).toBe('leverager');
    expect(summary.primaryCulpritName).toBe('阿明');
    expect(buildBreakupShareText(summary)).toContain('阿明');

    const mock = createMockCanvas();
    expect(() =>
      renderBreakupContractCanvas(mock as unknown as HTMLCanvasElement, summary)
    ).not.toThrow();
    expect(mock.width).toBe(1080);
    expect(mock.height).toBe(1350);

    expect(() => drawCoPilotTether(mock.ctx, 200, 300, 100, true, 1.5)).not.toThrow();
    expect(mock.ctx.save).toHaveBeenCalled();
    expect(mock.ctx.restore).toHaveBeenCalled();
  });

  it('低槓桿且駕駛貼邊失誤多次時應將主要責任歸咎於駕駛員', () => {
    const bond = new CoPilotBondManager({ name: '手抖哥' }, { name: '穩健妹' });
    bond.setLeverage(1);
    for (let i = 0; i < 30; i++) {
      bond.recordPilotFrame(0.1, false, true);
    }
    const summary = bond.finalizeCrash('追高撞頂・爆倉出局', 520);
    expect(summary.primaryCulpritRole).toBe('pilot');
    expect(summary.primaryCulpritName).toBe('手抖哥');
  });
});

describe('#8 韭菜墓碑林＆遺言塗鴉牆 (tombstones.ts)', () => {
  it('應內建 12 座預設墓碑、截斷 12 字遺言並正確累計踏過墳頭與上香互動', async () => {
    expect(PRESET_TOMBSTONES.length).toBe(12);
    expect(Array.from(sanitizeEpitaph('一二三四五六七八九十甲乙丙丁戊')).length).toBe(
      MAX_EPITAPH_LENGTH
    );

    const planted = await plantTombstone({
      scope: 'daily_test',
      playerName: '韭菜小王',
      skinId: 'bull',
      x: 2000,
      y: 10,
      score: 777,
      elapsedSec: 9.5,
      hitReason: '追高撞頂',
      epitaph: '說好不割我的啊！',
    });
    expect(planted.epitaph).toBe('說好不割我的啊！');

    const tracker = new TombstoneFieldTracker('daily_test');
    const newly1 = tracker.updatePlayerProgress(3000);
    expect(newly1.length).toBeGreaterThanOrEqual(2);
    expect(tracker.getPassedCount()).toBe(newly1.length);
    expect(tracker.getBragBadgeText()).toContain(`今日踏過 ${newly1.length} 位親友墳頭`);

    // 同一座標不重複計數
    expect(tracker.updatePlayerProgress(3000)).toHaveLength(0);

    const targetId = tracker.getEntries()[0].id;
    const beforeIncense = tracker.getEntries()[0].incenseCount;
    const updated = tracker.applyLocalReaction(targetId, 'incense');
    expect(updated?.incenseCount).toBe(beforeIncense + 1);

    const mock = createMockCanvas();
    expect(() =>
      drawTombstones(
        mock.ctx,
        tracker.getEntries(),
        (wx) => wx - 1400,
        (wy) => 240 + wy,
        900,
        2.0,
        tracker.getPassedIds()
      )
    ).not.toThrow();
  });
});

describe('#9 華爾街地下盤口觀戰莊家 (undergroundBetting.ts)', () => {
  it('應支援淘汰發放 1000 籌碼、下注派彩、聚光燈集資狙擊與賽後頒獎', () => {
    const betting = new UndergroundBettingManager();
    betting.reset([
      { id: 'a', name: '第一名' },
      { id: 'b', name: '第二名' },
      { id: 'c', name: '先死哥' },
    ]);

    const walletC = betting.registerSpectator('c', '先死哥');
    expect(walletC.chips).toBe(SPECTATOR_START_CHIPS);

    // 下注 b 會下一個爆倉
    const bet = betting.placeNextCrashBet('c', 'b', 300);
    expect(bet).not.toBeNull();
    expect(betting.getWallet('c')?.chips).toBe(700);

    // 集資發起聚光燈狙擊 a（達 500 門檻即觸發）
    const snipeRes = betting.contributeSpotlightSnipe('c', 'a', SPOTLIGHT_SNIPE_THRESHOLD);
    expect(snipeRes.accepted).toBe(true);
    expect(snipeRes.triggered).toBe(true);
    expect(snipeRes.snipe?.targetId).toBe('a');

    // 繪製聚光燈疊層
    const mock = createMockCanvas();
    expect(() =>
      drawSpotlightSnipeOverlay(mock.ctx, snipeRes.snipe, 320, 260, 800, 600, 1.2)
    ).not.toThrow();

    // a 撐完聚光燈時間
    const tick = betting.update(9.0);
    expect(tick.snipeExpiredSurvived).toBe(true);
    expect(betting.getActiveSnipe()).toBeNull();

    // b 爆倉 -> c 猜中派彩
    const crashRes = betting.onPlayerCrashed('b', '第二名');
    expect(crashRes.settledBets).toHaveLength(1);
    expect(crashRes.settledBets[0].won).toBe(true);
    expect(betting.getWallet('c')?.correctPredictions).toBe(1);

    // 賽後頒獎
    const awards = betting.settleMatch('a');
    expect(awards.bestJinxKing?.playerId).toBe('c');
    expect(awards.publicEnemySurvivor?.playerId).toBe('a');
  });
});

describe('#10 盤中內鬼大作戰股海狼人殺 (insiderMole.ts)', () => {
  it('應分配唯一內鬼、執行 12 秒冷卻破壞、25 秒股東大會投票踢人與陣營結算', () => {
    const mole = new InsiderMoleManager();
    const roster = mole.setupMatch(
      [
        { id: 'u1', name: '散戶甲' },
        { id: 'u2', name: '散戶乙' },
        { id: 'u3', name: '散戶丙' },
        { id: 'u4', name: '主力丁' },
      ],
      { forcedMoleId: 'u4', targetMarketCap: 5000 }
    );
    expect(roster.filter((p) => p.role === 'insider_mole')).toHaveLength(1);

    // 散戶不可發動內鬼技能，內鬼可發動且進入 12 秒冷卻
    expect(mole.triggerMoleSabotage('u1', 'STEALTH_CRASH')).toBeNull();
    const sab = mole.triggerMoleSabotage('u4', 'STEALTH_CRASH');
    expect(sab?.kind).toBe('STEALTH_CRASH');
    expect(mole.triggerMoleSabotage('u4', 'FAKE_BREAKOUT')).toBeNull();

    // 驗證 HUD 對散戶隱藏他人真實身份
    const hudU1 = mole.getHudSnapshot('u1');
    expect(hudU1.participants.find((p) => p.id === 'u4')?.revealedRole).toBeNull();

    // 經過 12 秒冷卻後可再次發動破壞
    mole.update(SABOTAGE_COOLDOWN_SEC + 0.1, 400);
    expect(mole.triggerMoleSabotage('u4', 'FAKE_BREAKOUT')).not.toBeNull();

    // 推進至滿 25 秒自動觸發緊急股東大會
    const step = mole.update(MEETING_INTERVAL_SEC - SABOTAGE_COOLDOWN_SEC, 500);
    expect(step.meetingStarted).toBe(true);
    expect(mole.getMeetingState().active).toBe(true);

    // 3 票投給內鬼 u4，1 票棄權
    expect(mole.castVote('u1', 'u4')).toBe(true);
    expect(mole.castVote('u2', 'u4')).toBe(true);
    expect(mole.castVote('u3', 'u4')).toBe(true);
    expect(mole.castVote('u4', 'skip')).toBe(true);

    // 經過 6 秒結算投票，內鬼遭踢出 -> 多頭散戶獲勝
    const resolved = mole.update(MEETING_DURATION_SEC + 0.1, 0);
    expect(resolved.meetingResolved?.ejectedId).toBe('u4');
    expect(resolved.meetingResolved?.ejectedRole).toBe('insider_mole');
    expect(resolved.outcome.finished).toBe(true);
    expect(resolved.outcome.winner).toBe('bull_retail');
  });

  it('單人練習模式應自動補齊 AI 隊友至 4 人', () => {
    const mole = new InsiderMoleManager();
    const roster = mole.setupMatch([{ id: 'solo', name: '單人玩家' }], { seed: 42 });
    expect(roster).toHaveLength(4);
    expect(roster.filter((p) => p.isBot)).toHaveLength(3);
  });
});

describe('#11 台味財經名嘴＋3 秒鬼畜爆倉快訊回放＋違約交割單 (anchorReplay.ts)', () => {
  it('應維持最多 45 幀環形緩衝、凍結回放並繪製慢動作快訊與 1080x1350 違約交割單', () => {
    const anchor = new AnchorReplayManager();
    anchor.setVoiceEnabled(false);

    const startComment = anchor.triggerComment('start', 0, '小王');
    expect(startComment.tickerText).toContain('小王');

    // 塞入 60 幀（約 4 秒），緩衝上限應維持 45 幀
    for (let i = 0; i < 60; i++) {
      anchor.recordFrame({
        t: i * 0.08,
        x: 500 + i * 24,
        y: Math.sin(i * 0.2) * 50,
        angle: 0.05,
        price: 100 + i * 0.5,
        trend: i % 2 === 0 ? 'up' : 'down',
        thrusting: i % 3 === 0,
      });
    }
    expect(anchor.getBufferLength()).toBe(45);

    const clip = anchor.freezeCrashReplay({
      playerName: '小王',
      hitReason: '無視均線硬接刀子',
      score: 1888,
      elapsedSec: 18.4,
    });
    expect(clip.frames).toHaveLength(45);
    expect(clip.headline).toContain('小王');

    const replayCanvas = createMockCanvas();
    expect(() => anchor.renderCrashReplayFrame(replayCanvas.ctx, 480, 270, 1.2)).not.toThrow();
    expect(() => anchor.renderCrashReplayFrame(replayCanvas.ctx, 480, 270, 6.8)).not.toThrow();

    const noticeCanvas = createMockCanvas();
    expect(() =>
      renderMarginCallNoticeCanvas(noticeCanvas as unknown as HTMLCanvasElement, {
        playerName: '小王',
        score: 1888,
        peakPrice: 152.3,
        finalPrice: 94.1,
        elapsedSec: 18.4,
        hitReason: '無視均線硬接刀子',
        anchorRoast: '老師早就叫你不要買，哩嘛幫幫忙！',
        leverageUsed: 20,
      })
    ).not.toThrow();
    expect(noticeCanvas.width).toBe(1080);
    expect(noticeCanvas.height).toBe(1350);
  });
});

describe('#12 一鍵宿敵影分身踢館連結 (rivalGhost.ts)', () => {
  it('應完整錄製 0.25s 軌跡、壓縮編解碼無誤、觸發嘴砲與反超打臉證書', () => {
    const recorder = new RivalGhostRecorder();
    recorder.start({
      seed: 987654,
      difficulty: 'wallstreet',
      playerName: '柴犬戰神',
      skinId: 'doge',
      taunt: '欸你手在抖嗎？',
    });

    for (let i = 0; i <= 20; i++) {
      recorder.sample(i * 0.25, {
        x: 300 + i * 75,
        y: Math.round(Math.sin(i * 0.4) * 40),
        angle: Number((Math.cos(i * 0.4) * 0.25).toFixed(2)),
        score: i * 120,
        thrusting: i % 2 === 0,
      });
    }

    const recording = recorder.finalize({
      finalScore: 2400,
      elapsedSec: 5.0,
      crashX: 1800,
      crashY: -12,
      hitReason: '撞擊黑天鵝地雷',
    });

    const encoded = encodeRivalGhost(recording);
    expect(encoded.length).toBeGreaterThan(20);
    expect(encoded).not.toMatch(/[+/=]/); // Base64url 安全字元

    const decoded = decodeRivalGhost(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.seed).toBe(987654);
    expect(decoded?.difficulty).toBe('wallstreet');
    expect(decoded?.playerName).toBe('柴犬戰神');
    expect(decoded?.skinId).toBe('doge');
    expect(decoded?.taunt).toBe('欸你手在抖嗎？');
    expect(decoded?.samples.length).toBe(recording.samples.length);
    expect(decoded?.samples[10].x).toBe(recording.samples[10].x);

    // 測試 URL 封裝與解析 + 壞資料防呆
    const url = buildRivalChallengeUrl(recording, 'https://example.com/stock-rocket/');
    const parsedFromUrl = getRivalGhostFromUrl(new URL(url).search);
    expect(parsedFromUrl?.finalScore).toBe(2400);
    expect(decodeRivalGhost('!!!not-valid-base64!!!')).toBeNull();

    // 宿敵回放插值、領先嘴砲與反超打臉
    const runner = new RivalGhostRunner(decoded!);
    const step1 = runner.update(2.125, 2.125, 700, 400); // 宿敵分數約 1020 > 玩家 400
    expect(step1.pose.x).toBeGreaterThan(800);
    expect(step1.tauntTriggered).toBe('欸你手在抖嗎？');
    expect(runner.isAvenged()).toBe(false);

    // 繪製宿敵影分身
    const ghostCanvas = createMockCanvas();
    expect(() =>
      runner.drawRivalGhost(ghostCanvas.ctx, (wx) => wx - 500, (wy) => 250 + wy, 2.125)
    ).not.toThrow();

    // 玩家飛過宿敵爆倉點 -> 復仇打臉成功
    const step2 = runner.update(5.5, 0.5, 1950, 2650);
    expect(step2.justAvenged).toBe(true);
    expect(runner.isAvenged()).toBe(true);

    // 繪製 1080x1350《珍奶討債打臉證書》
    const certCanvas = createMockCanvas();
    expect(() =>
      renderBobaRevengeCertificateCanvas(certCanvas as unknown as HTMLCanvasElement, {
        challengerName: '復仇阿豪',
        challengerScore: 2650,
        rivalName: '柴犬戰神',
        rivalScore: 2400,
        rivalSkinId: 'doge',
        rivalTaunt: '欸你手在抖嗎？',
        bobaCupsOwed: 2,
      })
    ).not.toThrow();
    expect(certCanvas.width).toBe(1080);
    expect(certCanvas.height).toBe(1350);
  });
});
