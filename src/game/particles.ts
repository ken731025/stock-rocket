import type { RocketTrailStyleId } from './v3/tycoonHq';

export type ParticleTrailStyle = RocketTrailStyleId | 'classic' | 'kline_confetti';

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  glow: boolean;
  kind: 'flame' | 'smoke' | 'spark' | 'explosion' | 'cash' | 'kline' | 'diamond';
}

export class ParticleSystem {
  public particles: Particle[] = [];

  public clear(): void {
    this.particles.length = 0;
  }

  /**
   * 火箭點火時從背包雙噴口噴出熾熱火焰與漸淡煙霧（支援皮膚專屬火焰配色與改裝廠尾焰風格）
   */
  public emitRocketThrust(
    worldX: number,
    worldY: number,
    angle: number,
    flameColors: readonly [string, string, string] = ['#fff7c2', '#ff7b00', '#ff3366'],
    trailStyle: ParticleTrailStyle = 'classic_flame'
  ): void {
    // 噴口位於角色背後偏下方
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const nozzleLocalX = -15;
    const nozzleLocalY = 8;
    const nx = worldX + nozzleLocalX * cos - nozzleLocalY * sin;
    const ny = worldY + nozzleLocalX * sin + nozzleLocalY * cos;

    if (trailStyle === 'cash_rain') {
      for (let i = 0; i < 2; i++) {
        const spread = (Math.random() - 0.5) * 0.7;
        const speed = 110 + Math.random() * 120;
        const dir = angle + Math.PI * 0.65 + spread;
        this.particles.push({
          x: nx + (Math.random() - 0.5) * 6,
          y: ny + (Math.random() - 0.5) * 5,
          vx: Math.cos(dir) * speed - 45,
          vy: Math.sin(dir) * speed + 55,
          life: 0.35 + Math.random() * 0.25,
          maxLife: 0.6,
          size: 5 + Math.random() * 2.5,
          color: i === 0 ? '#10b981' : '#fde047',
          glow: true,
          kind: 'cash',
        });
      }
      return;
    }

    if (trailStyle === 'kline_sparks' || trailStyle === 'kline_confetti') {
      for (let i = 0; i < 3; i++) {
        const spread = (Math.random() - 0.5) * 0.65;
        const speed = 130 + Math.random() * 140;
        const dir = angle + Math.PI * 0.62 + spread;
        this.particles.push({
          x: nx + (Math.random() - 0.5) * 5,
          y: ny + (Math.random() - 0.5) * 5,
          vx: Math.cos(dir) * speed - 50,
          vy: Math.sin(dir) * speed + 60,
          life: 0.28 + Math.random() * 0.22,
          maxLife: 0.5,
          size: 4 + Math.random() * 3,
          color: Math.random() < 0.55 ? '#00ff88' : '#ff3366',
          glow: true,
          kind: 'kline',
        });
      }
      return;
    }

    if (trailStyle === 'diamond_dust') {
      const dColors = ['#e0f2fe', '#38bdf8', '#c084fc'];
      for (let i = 0; i < 3; i++) {
        const spread = (Math.random() - 0.5) * 0.6;
        const speed = 135 + Math.random() * 160;
        const dir = angle + Math.PI * 0.62 + spread;
        this.particles.push({
          x: nx + (Math.random() - 0.5) * 6,
          y: ny + (Math.random() - 0.5) * 6,
          vx: Math.cos(dir) * speed - 55,
          vy: Math.sin(dir) * speed + 55,
          life: 0.3 + Math.random() * 0.24,
          maxLife: 0.54,
          size: 3.8 + Math.random() * 2.8,
          color: dColors[i % dColors.length],
          glow: true,
          kind: 'diamond',
        });
      }
      return;
    }

    const [coreColor, midColor, outerColor] = flameColors;

    // 亮焰核心 + 皮膚主題外焰
    for (let i = 0; i < 3; i++) {
      const spread = (Math.random() - 0.5) * 0.55;
      const speed = 150 + Math.random() * 170;
      const dir = angle + Math.PI * 0.62 + spread;
      const isCore = i === 0;
      this.particles.push({
        x: nx + (Math.random() - 0.5) * 5,
        y: ny + (Math.random() - 0.5) * 4,
        vx: Math.cos(dir) * speed - 60,
        vy: Math.sin(dir) * speed + 70,
        life: 0.16 + Math.random() * 0.16,
        maxLife: 0.32,
        size: isCore ? 4.5 + Math.random() * 2.5 : 3 + Math.random() * 3.5,
        color: isCore ? coreColor : Math.random() < 0.55 ? midColor : outerColor,
        glow: true,
        kind: 'flame',
      });
    }

    // 淡灰藍煙霧粒子
    if (Math.random() < 0.65) {
      this.particles.push({
        x: nx - 4,
        y: ny + 4,
        vx: -90 - Math.random() * 60,
        vy: 50 + Math.random() * 60,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 5 + Math.random() * 4,
        color: 'rgba(148, 163, 184, 0.38)',
        glow: false,
        kind: 'smoke',
      });
    }
  }

  /**
   * 貼近中間股票主折線（精準跟單）時散發金色能量星塵
   */
  public emitAlphaSpark(worldX: number, worldY: number): void {
    if (Math.random() > 0.4) return;
    this.particles.push({
      x: worldX + (Math.random() - 0.5) * 20,
      y: worldY + (Math.random() - 0.5) * 20,
      vx: -60 - Math.random() * 50,
      vy: (Math.random() - 0.5) * 40,
      life: 0.35 + Math.random() * 0.2,
      maxLife: 0.55,
      size: 2.2 + Math.random() * 2,
      color: Math.random() < 0.6 ? '#fbbf24' : '#38bdf8',
      glow: true,
      kind: 'spark',
    });
  }

  /**
   * 撞上通道邊緣爆倉時的大型霓虹爆炸
   */
  public emitCrashExplosion(worldX: number, worldY: number): void {
    const palette = ['#ff3366', '#ff7b00', '#fbbf24', '#ffffff', '#38bdf8'];
    for (let i = 0; i < 46; i++) {
      const a = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 320;
      const life = 0.45 + Math.random() * 0.55;
      this.particles.push({
        x: worldX,
        y: worldY,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life,
        maxLife: life,
        size: 2.5 + Math.random() * 5.5,
        color: palette[Math.floor(Math.random() * palette.length)],
        glow: true,
        kind: 'explosion',
      });
    }
  }

  /**
   * 拾取小道具或股息金幣時的發光星爆粒子
   */
  public emitPowerupBurst(worldX: number, worldY: number, color: string, count = 18): void {
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const speed = 70 + Math.random() * 170;
      const life = 0.28 + Math.random() * 0.28;
      this.particles.push({
        x: worldX,
        y: worldY,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life,
        maxLife: life,
        size: 2.5 + Math.random() * 3.5,
        color: i % 3 === 0 ? '#ffffff' : color,
        glow: true,
        kind: 'spark',
      });
    }
  }

  /**
   * 🛡️ 護盾觸發免死碎裂的青藍能量碎片
   */
  public emitShieldBreak(worldX: number, worldY: number): void {
    const palette = ['#38bdf8', '#7dd3fc', '#ffffff', '#00ff88'];
    for (let i = 0; i < 32; i++) {
      const a = (Math.PI * 2 * i) / 32 + (Math.random() - 0.5) * 0.2;
      const speed = 110 + Math.random() * 210;
      const life = 0.35 + Math.random() * 0.35;
      this.particles.push({
        x: worldX + Math.cos(a) * 18,
        y: worldY + Math.sin(a) * 18,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        life,
        maxLife: life,
        size: 3 + Math.random() * 4,
        color: palette[i % palette.length],
        glow: true,
        kind: 'spark',
      });
    }
  }

  /**
   * ⚡ 槓桿無敵衝刺時的紫金超音速噴射火焰
   */
  public emitTurboTrail(worldX: number, worldY: number): void {
    for (let i = 0; i < 2; i++) {
      this.particles.push({
        x: worldX - 16 + (Math.random() - 0.5) * 6,
        y: worldY + (Math.random() - 0.5) * 16,
        vx: -260 - Math.random() * 180,
        vy: (Math.random() - 0.5) * 55,
        life: 0.16 + Math.random() * 0.14,
        maxLife: 0.3,
        size: 3.5 + Math.random() * 3.5,
        color: i === 0 ? '#fde047' : '#c084fc',
        glow: true,
        kind: 'flame',
      });
    }
  }

  public update(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;

      if (p.kind === 'smoke') {
        p.size += 12 * dt;
        p.vx *= 0.96;
        p.vy *= 0.96;
      } else if (p.kind === 'explosion') {
        p.vy += 260 * dt;
        p.vx *= 0.97;
      }
    }

    // 粒子上限保護以維持穩定 60fps
    if (this.particles.length > 260) {
      this.particles.splice(0, this.particles.length - 260);
    }
  }
}
