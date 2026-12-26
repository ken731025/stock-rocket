import { describe, expect, it, vi } from 'vitest';
import {
  PowellBossManager,
  drawPowellBoss,
} from '../game/v3/bossPowell';
import {
  ShortInvertManager,
  drawShortInvertPortals,
} from '../game/v3/shortInvert';
import {
  LEVERAGE_TIERS,
  LeverageController,
  drawLeverageAura,
} from '../game/v3/leverageSlider';
import {
  ETF_SHIP_SPECS,
  EtfFleetManager,
  drawEtfFleet,
} from '../game/v3/etfFleet';
import {
  EarningsForkManager,
  drawEarningsFork,
} from '../game/v3/earningsFork';
import {
  ROGUELIKE_CONTRACTS,
  RoguelikeManager,
  drawRoguelikeEffects,
} from '../game/v3/roguelikeContracts';

function createMockCanvasCtx() {
  let saveDepth = 0;
  const ctx = {
    save: vi.fn(() => {
      saveDepth++;
    }),
    restore: vi.fn(() => {
      saveDepth--;
    }),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    scale: vi.fn(),
    setLineDash: vi.fn(),
    measureText: vi.fn(() => ({ width: 120 })),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
  };
  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    getSaveDepth: () => saveDepth,
  };
}

describe('v3/bossPowell — 聯準會主席嘴砲印鈔 Boss 戰', () => {
  it('正常模式於 35 秒觸發空降，Boss 模式於 0 秒立即觸發', () => {
    const normalBoss = new PowellBossManager(42);
    normalBoss.reset({ seed: 42, bossMode: false });

    const before = normalBoss.update({
      dt: 0.1,
      elapsedSec: 34.9,
      playerX: 500,
      playerY: 0,
      playerRadius: 12,
      sampleCenterY: 0,
      sampleHalfWidth: 100,
      scrollSpeed: 280,
    });
    expect(before.triggeredBoss).toBe(false);
    expect(normalBoss.isActive()).toBe(false);

    const atTrigger = normalBoss.update({
      dt: 0.1,
      elapsedSec: 35.0,
      playerX: 550,
      playerY: 0,
      playerRadius: 12,
      sampleCenterY: 0,
      sampleHalfWidth: 100,
      scrollSpeed: 280,
    });
    expect(atTrigger.triggeredBoss).toBe(true);
    expect(normalBoss.isActive()).toBe(true);

    const instantBoss = new PowellBossManager(99);
    instantBoss.reset({ seed: 99, bossMode: true });
    const immediate = instantBoss.update({
      dt: 0.1,
      elapsedSec: 0,
      playerX: 0,
      playerY: 0,
      playerRadius: 12,
      sampleCenterY: 0,
      sampleHalfWidth: 100,
      scrollSpeed: 280,
    });
    expect(immediate.triggeredBoss).toBe(true);
  });

  it('升息 3 碼壓縮通道、無限印鈔吃到通膨球會膨脹變胖＋提升分數倍率、砸中 3 次觸發 8 秒降息 Pivot 無敵', () => {
    const mgr = new PowellBossManager(7);
    mgr.reset({ seed: 7, bossMode: true });

    // 升息 3 碼
    mgr.forceSkill('RATE_HIKE', 0);
    mgr.update({
      dt: 0.1,
      elapsedSec: 1,
      playerX: 100,
      playerY: 80,
      playerRadius: 12,
      sampleCenterY: 0,
      sampleHalfWidth: 100,
      scrollSpeed: 280,
    });
    expect(mgr.getCorridorScale()).toBeLessThan(0.85);

    // 無限印鈔 Brrr：生成通膨球並吃掉
    mgr.forceSkill('MONEY_PRINTER', 0);
    for (let i = 0; i < 12; i++) {
      mgr.update({
        dt: 0.1,
        elapsedSec: 2 + i * 0.1,
        playerX: 100 + i * 28,
        playerY: 0,
        playerRadius: 12,
        sampleCenterY: 0,
        sampleHalfWidth: 100,
        scrollSpeed: 280,
      });
    }
    const orb = mgr.getState().orbs[0];
    expect(orb).toBeDefined();
    const ate = mgr.update({
      dt: 0.05,
      elapsedSec: 3.3,
      playerX: orb.x,
      playerY: orb.y,
      playerRadius: 12,
      sampleCenterY: 0,
      sampleHalfWidth: 100,
      scrollSpeed: 280,
    });
    expect(ate.ateOrb).toBe(true);
    expect(mgr.getRocketHitboxScale()).toBeGreaterThan(1.1);
    expect(mgr.getScoreMultiplier()).toBeGreaterThanOrEqual(1.5);

    // 反彈 3 次記者麥克風打臉鮑爾 -> 觸發 8 秒降息 Pivot
    let hits = 0;
    let pivotTriggered = false;
    let px = 500;
    for (let step = 0; step < 300 && !pivotTriggered; step++) {
      const floatingMic = mgr.getState().mics.find((m) => m.state === 'floating');
      const targetY = floatingMic ? floatingMic.y : 0;
      if (floatingMic && Math.abs(px - floatingMic.x) < 40) {
        px = floatingMic.x;
      } else {
        px += 28;
      }
      const res = mgr.update({
        dt: 0.1,
        elapsedSec: 4 + step * 0.1,
        playerX: px,
        playerY: targetY,
        playerRadius: 14,
        sampleCenterY: 0,
        sampleHalfWidth: 100,
        scrollSpeed: 280,
      });
      if (res.bossHit) hits++;
      if (res.pivotTriggered) pivotTriggered = true;
    }
    expect(hits).toBe(3);
    expect(pivotTriggered).toBe(true);
    expect(mgr.isPivotInvincible()).toBe(true);
    expect(mgr.getState().pivotRewardSec).toBeCloseTo(8.0, 1);

    // 繪圖測試（確認 save/restore 配對）
    const { ctx, getSaveDepth } = createMockCanvasCtx();
    drawPowellBoss(ctx, mgr.getState(), 1280, 720, (x) => x, (y) => y + 360, 1.5);
    expect(getSaveDepth()).toBe(0);
  });
});

describe('v3/shortInvert — 空軍逆襲反重力做空鏡像世界', () => {
  const flatSample = () => ({ centerY: 0, halfWidth: 100 });

  it('穿過紫色融券門進入做空反重力、下跌變 3x 分數，準時穿過平倉門可安全回復', () => {
    const mgr = new ShortInvertManager(123);
    mgr.reset({ seed: 123, enabled: true, firstPortalX: 500 });

    // 推進讓第一個傳送門生成
    mgr.update({
      dt: 0.1,
      playerX: 100,
      playerY: 0,
      playerRadius: 12,
      rawThrusting: false,
      trend: 'up',
      scrollSpeed: 280,
      sampleAt: flatSample,
    });
    expect(mgr.getState().portals.some((p) => p.kind === 'ENTER_SHORT')).toBe(true);

    // 飛入融券做空門
    const enterRes = mgr.update({
      dt: 0.1,
      playerX: 500,
      playerY: 0,
      playerRadius: 12,
      rawThrusting: true,
      trend: 'down',
      scrollSpeed: 280,
      sampleAt: flatSample,
    });
    expect(enterRes.enteredShort).toBe(true);
    expect(mgr.isInverted()).toBe(true);
    expect(mgr.getGravitySign()).toBe(-1);
    expect(enterRes.scoreMultiplier).toBe(3.0);

    // 飛到平倉回補門安全平倉
    const coverPortal = mgr.getState().portals.find((p) => p.kind === 'COVER_SHORT');
    expect(coverPortal).toBeDefined();
    const coverRes = mgr.update({
      dt: 0.1,
      playerX: coverPortal!.x,
      playerY: coverPortal!.centerY,
      playerRadius: 12,
      rawThrusting: false,
      trend: 'down',
      scrollSpeed: 280,
      sampleAt: flatSample,
    });
    expect(coverRes.coveredShort).toBe(true);
    expect(mgr.isInverted()).toBe(false);
    expect(mgr.getGravitySign()).toBe(1);
  });

  it('8 秒 Margin Call 倒數未平倉會召喚巨型軋空火箭彈追殺', () => {
    const mgr = new ShortInvertManager(55);
    mgr.reset({ seed: 55, enabled: true });
    mgr.forceEnterShort(200, flatSample);

    let expired = false;
    for (let i = 0; i < 90; i++) {
      const r = mgr.update({
        dt: 0.1,
        playerX: 200 + i * 10,
        playerY: 0,
        playerRadius: 12,
        rawThrusting: false,
        trend: 'up',
        scrollSpeed: 200,
        sampleAt: flatSample,
      });
      if (r.marginCallExpired) {
        expired = true;
        break;
      }
    }

    expect(expired).toBe(true);
    expect(mgr.getState().squeezeRocket.active).toBe(true);

    const { ctx, getSaveDepth } = createMockCanvasCtx();
    drawShortInvertPortals(ctx, mgr.getState(), 1280, 720, (x) => x, (y) => y + 360, 2.0);
    expect(getSaveDepth()).toBe(0);
  });
});

describe('v3/leverageSlider — 即時 1x~100x 歐印槓桿拉桿', () => {
  it('支援 5 檔切換、通道壓縮至 0.62、降槓桿套用 0.5 秒滑價延遲、100x 撐滿 3 秒開華爾街之狼光環', () => {
    expect(LEVERAGE_TIERS).toEqual([1, 5, 20, 50, 100]);
    const ctrl = new LeverageController();

    // 升槓桿立即生效
    ctrl.setTargetTier(100);
    let state = ctrl.getState();
    expect(state.activeTier).toBe(100);
    expect(state.corridorScale).toBeCloseTo(0.62, 2);
    expect(state.driftFactor).toBeGreaterThan(1.5);
    expect(state.wolfAuraActive).toBe(false);

    // 100x 撐滿 3 秒解鎖華爾街之狼光環
    ctrl.update(1.5);
    expect(ctrl.getState().wolfAuraActive).toBe(false);
    ctrl.update(1.6);
    state = ctrl.getState();
    expect(state.wolfAuraActive).toBe(true);
    expect(state.scoreMultiplier).toBeCloseTo(12.5, 2);
    expect(ctrl.getLiquidationReason('top')).toContain('100x 穿倉！倒欠券商 $5,000,000');

    // 降槓桿有 0.5 秒滑價延遲
    ctrl.setTargetTier(1);
    expect(ctrl.getState().activeTier).toBe(100);
    expect(ctrl.getState().isSlippingDown).toBe(true);

    ctrl.update(0.3);
    expect(ctrl.getState().activeTier).toBe(100); // 還在卡單
    ctrl.update(0.25);
    expect(ctrl.getState().activeTier).toBe(1); // 0.5 秒後終於降回 1x
    expect(ctrl.getState().corridorScale).toBe(1.0);

    const { ctx, getSaveDepth } = createMockCanvasCtx();
    ctrl.setTargetTier(100);
    ctrl.update(3.1);
    drawLeverageAura(ctx, ctrl.getState(), 400, 360, 1280, 720, 1.0);
    expect(getSaveDepth()).toBe(0);
  });
});

describe('v3/etfFleet — ETF 多火箭分身編隊', () => {
  it('3 艘不同物理性格分身同鍵操控、活 1 艘即不爆倉，並支援 rebalanceRevive 復活', () => {
    expect(ETF_SHIP_SPECS.BOND.gravityScale).toBeLessThan(ETF_SHIP_SPECS.BLUECHIP.gravityScale);
    expect(ETF_SHIP_SPECS.MEME.thrustScale).toBeGreaterThan(ETF_SHIP_SPECS.BLUECHIP.thrustScale);

    const fleet = new EtfFleetManager();
    fleet.activateFleet(300, 0, 100);
    expect(fleet.isActive()).toBe(true);
    expect(fleet.getAliveCount()).toBe(3);

    // 持續長按噴射讓輕快的迷因幣號先撞上上軌，驗證美債號與權值號還活著（不爆倉）
    let partialCrashHappened = false;
    for (let i = 0; i < 40; i++) {
      const res = fleet.update({
        dt: 0.05,
        thrusting: true,
        scrollSpeed: 280,
        sampleAt: () => ({ centerY: 0, halfWidth: 95 }),
      });
      if (res.newlyDestroyed.length > 0 && res.aliveCount > 0) {
        partialCrashHappened = true;
        expect(res.allDestroyed).toBe(false);
        break;
      }
    }
    expect(partialCrashHappened).toBe(true);
    expect(fleet.getAliveCount()).toBeGreaterThanOrEqual(1);
    expect(fleet.getAliveCount()).toBeLessThan(3);

    // 再平衡復活所有已炸分身
    const revived = fleet.rebalanceRevive(600, 0, 100);
    expect(revived).toBeGreaterThanOrEqual(1);
    expect(fleet.getAliveCount()).toBe(3);

    const { ctx, getSaveDepth } = createMockCanvasCtx();
    drawEtfFleet(ctx, fleet.getShips(), (x) => x, (y) => y + 360, 0.5);
    expect(getSaveDepth()).toBe(0);
  });
});

describe('v3/earningsFork — 財報盲盒雙岔路', () => {
  const flatSample = () => ({ centerY: 0, halfWidth: 100 });

  it('猜對進入黃金大道（寬通道＋金幣雨＋獎分），猜錯進入法會地獄、活出出口豪奪 +3000 逆勢抄底王', () => {
    const mgr = new EarningsForkManager(88);
    mgr.reset({ seed: 88, enabled: true, firstForkX: 99999 });

    // Case 1：猜對（上路是黃金大道，玩家走上路）
    mgr.spawnForkAt(1000, 0, 100, { actualGoldBranch: 'upper', rumorPointsTo: 'upper' });
    const beatRes = mgr.update({
      dt: 0.1,
      playerX: 1005,
      playerY: -45,
      sampleAt: flatSample,
    });
    expect(beatRes.justEnteredBranch).toBe('upper');
    expect(beatRes.outcome).toBe('beat_gold');
    expect(beatRes.corridorScale).toBeGreaterThan(1.2);
    expect(beatRes.coinsRainActive).toBe(true);
    expect(beatRes.bonusScore).toBe(600);

    // Case 2：猜錯（上路是黃金大道，玩家誤入下路法會地獄，最後活著飛出出口）
    const mgr2 = new EarningsForkManager(88);
    mgr2.reset({ seed: 88, enabled: true, firstForkX: 99999 });
    const fork = mgr2.spawnForkAt(2000, 0, 100, {
      actualGoldBranch: 'upper',
      rumorPointsTo: 'lower', // 反指標外資！
    });
    expect(fork.isContrarianRumor).toBe(true);

    const hellEnter = mgr2.update({
      dt: 0.1,
      playerX: 2005,
      playerY: 45,
      sampleAt: flatSample,
    });
    expect(hellEnter.outcome).toBe('miss_hell');
    expect(hellEnter.hellWarningActive).toBe(true);
    expect(hellEnter.slopeBias).toBeGreaterThan(0.5);

    const { ctx, getSaveDepth } = createMockCanvasCtx();
    drawEarningsFork(ctx, mgr2.getForks(), (x) => x - 1800, (y) => y + 360, 1280, 720, 1.2);
    expect(getSaveDepth()).toBe(0);

    // 飛出出口領 +3000 逆勢抄底王大紅包
    const exitRes = mgr2.update({
      dt: 0.1,
      playerX: fork.endX + 10,
      playerY: 0,
      sampleAt: flatSample,
    });
    expect(exitRes.bonusScore).toBe(3000);
    expect(exitRes.floatingText).toContain('逆勢抄底王');
  });
});

describe('v3/roguelikeContracts — 黑市操盤手 Roguelike 交易契約', () => {
  it('內建 8 張地獄梗契約、每 25 秒觸發三選一抽卡、支援疊加修飾器、大戶護盤扣分免死與 SEC 警車追捕', () => {
    expect(ROGUELIKE_CONTRACTS.length).toBeGreaterThanOrEqual(8);

    const mgr = new RoguelikeManager(2026);
    mgr.reset({ seed: 2026, enabled: true, draftIntervalSec: 25 });

    // 25 秒觸發三選一
    const triggerRes = mgr.update({
      dt: 0.1,
      elapsedSec: 25,
      playerX: 1000,
      playerY: 0,
      thrusting: false,
      scrollSpeed: 280,
      baseScrollSpeed: 280,
      inAlphaZone: true,
      nearDangerEdge: false,
    });
    expect(triggerRes.draftTriggered).toBe(true);
    expect(mgr.isDraftPending()).toBe(true);
    expect(mgr.getDraftChoices().length).toBe(3);

    // 疊加《大戶畫線護盤》＋《擦邊韭菜魂》＋《內線交易耳語》＋《當沖手抖症》
    expect(mgr.pickContract('WHALE_SUPPORT')).toBe(true);
    expect(mgr.pickContract('LEEK_EDGE_FAITH')).toBe(true);
    expect(mgr.pickContract('INSIDER_WHISPER')).toBe(true);
    expect(mgr.pickContract('DAYTRADER_TWITCH')).toBe(true);

    const mods = mgr.getModifiers();
    expect(mods.whaleSavesRemaining).toBe(3);
    expect(mods.edgeDangerScoreMultiplier).toBe(5);
    expect(mods.corridorScale).toBeCloseTo(0.9, 2);
    expect(mods.insiderPreviewSec).toBe(5);
    expect(mods.secCarActive).toBe(true);

    // 測試大戶護盤：撞下軌扣 20% 分數免死
    const saveRes = mgr.triggerWhaleSupportSave(5000);
    expect(saveRes.saved).toBe(true);
    expect(saveRes.scoreDeducted).toBe(1000);
    expect(saveRes.remainingSaves).toBe(2);

    // 測試當沖手抖症：短點發射光球 & 擦邊韭菜 x5
    mgr.update({
      dt: 0.1,
      elapsedSec: 26.0,
      playerX: 1100,
      playerY: 0,
      thrusting: true,
      scrollSpeed: 280,
      baseScrollSpeed: 280,
      inAlphaZone: false,
      nearDangerEdge: true,
    });
    const pulseRes = mgr.update({
      dt: 0.05,
      elapsedSec: 26.1,
      playerX: 1120,
      playerY: 0,
      thrusting: false,
      scrollSpeed: 280,
      baseScrollSpeed: 280,
      inAlphaZone: false,
      nearDangerEdge: true,
    });
    expect(pulseRes.firedPulse).toBe(true);
    expect(pulseRes.effectiveScoreMultiplier).toBeGreaterThan(8); // 1.35 * 1.25 * 5

    // 測試 SEC 警車在玩家過慢時逼近並逮捕
    let busted = false;
    for (let i = 0; i < 40; i++) {
      const r = mgr.update({
        dt: 0.1,
        elapsedSec: 27 + i * 0.1,
        playerX: 1200 + i * 10,
        playerY: 0,
        thrusting: false,
        scrollSpeed: 120,
        baseScrollSpeed: 280,
        inAlphaZone: true,
        nearDangerEdge: false,
      });
      if (r.secBusted) {
        busted = true;
        break;
      }
    }
    expect(busted).toBe(true);

    const { ctx, getSaveDepth } = createMockCanvasCtx();
    drawRoguelikeEffects(ctx, mgr, 420, 360, (x) => x - 700, (y) => y + 360, 1.5);
    expect(getSaveDepth()).toBe(0);
  });
});
