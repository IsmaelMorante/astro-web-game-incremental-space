import Phaser from 'phaser';
import { ART_SCALE, PALETTE, type CombatTarget, type Projectile, type StationTier } from '../game/types';
import { snapToArtGrid } from './ArenaBackdrop';
import type { EntitySpriteKey, VfxAtlasKey } from './assetKeys';
import type { ScheduledExplosion } from './GameFeelController';

const MAX_ONESHOT_VFX_POOL = 48;

interface ActiveOneShot {
  readonly sprite: Phaser.GameObjects.Sprite;
  active: boolean;
  age: number;
}

interface PendingExplosion {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  remainingSec: number;
}

export class ArenaVfxPool {
  private readonly scene: Phaser.Scene;
  private readonly entityLayer: Phaser.GameObjects.Container;
  private readonly vfxLayer: Phaser.GameObjects.Container;

  private stationSprite: Phaser.GameObjects.Sprite | null = null;
  private readonly dronePool: Phaser.GameObjects.Sprite[] = [];
  private readonly weakpointPool: Phaser.GameObjects.Sprite[] = [];
  private readonly targetSprites = new Map<number, Phaser.GameObjects.Sprite>();
  private readonly freeEntitySprites: Phaser.GameObjects.Sprite[] = [];

  private readonly projectileSprites = new Map<number, Phaser.GameObjects.Sprite>();
  private readonly freeProjectileSprites: Phaser.GameObjects.Sprite[] = [];

  private readonly oneShotPool: ActiveOneShot[] = [];
  private readonly pendingExplosions: PendingExplosion[] = [];
  private destroyed = false;

  constructor(
    scene: Phaser.Scene,
    entityLayer: Phaser.GameObjects.Container,
    vfxLayer: Phaser.GameObjects.Container
  ) {
    this.scene = scene;
    this.entityLayer = entityLayer;
    this.vfxLayer = vfxLayer;
  }

  hasTexture(key: string): boolean {
    return !this.destroyed && this.scene.textures.exists(key);
  }

  hasAnimation(key: string): boolean {
    return !this.destroyed && this.scene.anims.exists(key);
  }

  update(dt: number): void {
    if (this.destroyed) return;

    for (const entry of this.oneShotPool) {
      if (entry.active) entry.age += dt;
    }

    for (let i = this.pendingExplosions.length - 1; i >= 0; i--) {
      const pending = this.pendingExplosions[i];
      pending.remainingSec -= dt;
      if (pending.remainingSec <= 0) {
        this.pendingExplosions.splice(i, 1);
        this.playOneShot('vfx-reactor-explosion', pending.x, pending.y, pending.scale);
      }
    }
  }

  syncStation(
    tier: StationTier,
    x: number,
    y: number,
    angle: number,
    flashing: boolean
  ): boolean {
    const key: EntitySpriteKey = `station-t${tier}`;
    if (!this.hasTexture(key)) {
      if (this.stationSprite) this.stationSprite.setVisible(false);
      return false;
    }

    if (!this.stationSprite) {
      this.stationSprite = this.scene.add.sprite(0, 0, key);
      this.entityLayer.add(this.stationSprite);
    } else if (this.stationSprite.texture.key !== key) {
      this.stationSprite.setTexture(key);
    }

    this.stationSprite
      .setVisible(true)
      .setPosition(snapToArtGrid(x), snapToArtGrid(y))
      .setScale(ART_SCALE)
      .setRotation(angle + Math.PI / 2);

    this.applyFlashTint(this.stationSprite, flashing, null);
    return true;
  }

  syncDrone(index: number, x: number, y: number, angle: number): boolean {
    if (!this.hasTexture('drone-support')) return false;

    let sprite = this.dronePool[index];
    if (!sprite) {
      sprite = this.scene.add.sprite(0, 0, 'drone-support');
      this.entityLayer.add(sprite);
      this.dronePool[index] = sprite;
    }

    sprite
      .setVisible(true)
      .setPosition(snapToArtGrid(x), snapToArtGrid(y))
      .setScale(ART_SCALE)
      .setRotation(angle + Math.PI / 2);
    return true;
  }

  hideUnusedDrones(usedCount: number): void {
    for (let i = usedCount; i < this.dronePool.length; i++) {
      this.dronePool[i]?.setVisible(false);
    }
  }

  syncTarget(target: CombatTarget, flashing: boolean): boolean {
    const spec = this.resolveTargetSpriteSpec(target);
    if (!this.hasTexture(spec.key)) {
      this.releaseTargetSprite(target.id);
      return false;
    }

    let sprite = this.targetSprites.get(target.id);
    if (!sprite) {
      sprite = this.acquireEntitySprite(spec.key);
      this.targetSprites.set(target.id, sprite);
    } else if (sprite.texture.key !== spec.key) {
      sprite.setTexture(spec.key);
    }

    const rotation =
      target.kind === 'asteroide' && target.tacticalRole !== 'convoy'
        ? target.rotation
        : target.rotation + Math.PI / 2;

    sprite
      .setVisible(true)
      .setPosition(snapToArtGrid(target.x), snapToArtGrid(target.y))
      .setScale(ART_SCALE)
      .setRotation(rotation);

    this.applyFlashTint(sprite, flashing, spec.baseTint);
    return true;
  }

  pruneTargets(activeTargetIds: ReadonlySet<number>): void {
    for (const [id, sprite] of this.targetSprites.entries()) {
      if (activeTargetIds.has(id)) continue;
      sprite.clearTint();
      sprite.setVisible(false);
      this.targetSprites.delete(id);
      this.freeEntitySprites.push(sprite);
    }
  }

  syncWeakpoint(index: number, x: number, y: number, rotation: number): boolean {
    if (!this.hasTexture('boss-weakpoint')) return false;

    let sprite = this.weakpointPool[index];
    if (!sprite) {
      sprite = this.scene.add.sprite(0, 0, 'boss-weakpoint');
      this.entityLayer.add(sprite);
      this.weakpointPool[index] = sprite;
    }

    sprite
      .setVisible(true)
      .setPosition(snapToArtGrid(x), snapToArtGrid(y))
      .setScale(ART_SCALE)
      .setRotation(rotation);
    return true;
  }

  hideUnusedWeakpoints(usedCount: number): void {
    for (let i = usedCount; i < this.weakpointPool.length; i++) {
      this.weakpointPool[i]?.setVisible(false);
    }
  }

  syncProjectile(p: Projectile): boolean {
    if (p.fleetKind === 'corbeta' || p.fleetKind === 'fragata') {
      this.releaseProjectileSprite(p.id);
      return false;
    }

    const animKey: VfxAtlasKey = p.fromPlayer ? 'vfx-allied-laser-bolt' : 'vfx-enemy-plasma-shot';
    if (!this.hasTexture(animKey) || !this.hasAnimation(animKey)) {
      this.releaseProjectileSprite(p.id);
      return false;
    }

    let sprite = this.projectileSprites.get(p.id);
    if (!sprite) {
      sprite = this.acquireProjectileSprite(animKey);
      this.projectileSprites.set(p.id, sprite);
    }

    if (sprite.anims.currentAnim?.key !== animKey || !sprite.anims.isPlaying) {
      sprite.play(animKey, true);
    }

    const scale = p.fromPlayer ? (p.isCrit ? 0.5 : 0.4) : p.sourceKind === 'boss' ? 0.48 : 0.36;
    const angle = Math.atan2(p.vy, p.vx);

    sprite
      .setVisible(true)
      .setActive(true)
      .setPosition(snapToArtGrid(p.x), snapToArtGrid(p.y))
      .setOrigin(0.76, 0.5)
      .setScale(scale)
      .setRotation(angle)
      .setBlendMode(Phaser.BlendModes.ADD);

    if (p.fromPlayer && p.isCrit) {
      sprite.setTint(0xfde047);
    } else if (!p.fromPlayer && p.color === PALETTE.warning) {
      sprite.setTint(0xfbbf24);
    } else {
      sprite.clearTint();
    }

    return true;
  }

  pruneProjectiles(activeProjectileIds: ReadonlySet<number>): void {
    for (const [id, sprite] of this.projectileSprites.entries()) {
      if (activeProjectileIds.has(id)) continue;
      this.releaseProjectileSprite(id, sprite);
    }
  }

  playOneShot(key: VfxAtlasKey, x: number, y: number, scale = 1): boolean {
    if (!this.hasTexture(key) || !this.hasAnimation(key)) return false;

    const entry = this.acquireOneShotEntry(key);
    entry.active = true;
    entry.age = 0;

    entry.sprite
      .setVisible(true)
      .setActive(true)
      .setPosition(snapToArtGrid(x), snapToArtGrid(y))
      .setOrigin(0.5, 0.5)
      .setScale(scale)
      .setRotation(0)
      .clearTint()
      .setBlendMode(Phaser.BlendModes.ADD);

    entry.sprite.play(key, false);
    return true;
  }

  scheduleExplosion(explosion: ScheduledExplosion): void {
    if (explosion.delaySec <= 0) {
      this.playOneShot('vfx-reactor-explosion', explosion.x, explosion.y, explosion.scale);
      return;
    }
    this.pendingExplosions.push({
      x: explosion.x,
      y: explosion.y,
      scale: explosion.scale,
      remainingSec: explosion.delaySec,
    });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;

    this.pendingExplosions.length = 0;

    this.stationSprite?.destroy();
    this.stationSprite = null;

    for (const s of this.dronePool) s.destroy();
    this.dronePool.length = 0;

    for (const s of this.weakpointPool) s.destroy();
    this.weakpointPool.length = 0;

    for (const s of this.targetSprites.values()) s.destroy();
    this.targetSprites.clear();

    for (const s of this.freeEntitySprites) s.destroy();
    this.freeEntitySprites.length = 0;

    for (const s of this.projectileSprites.values()) s.destroy();
    this.projectileSprites.clear();

    for (const s of this.freeProjectileSprites) s.destroy();
    this.freeProjectileSprites.length = 0;

    for (const entry of this.oneShotPool) entry.sprite.destroy();
    this.oneShotPool.length = 0;
  }

  private resolveTargetSpriteSpec(target: CombatTarget): {
    readonly key: EntitySpriteKey;
    readonly baseTint: number | null;
  } {
    if (target.kind === 'jefe') {
      return { key: 'boss-titan', baseTint: null };
    }
    if (target.kind === 'enemigo') {
      if (target.eliteTrait) {
        return { key: 'enemy-elite', baseTint: null };
      }
      return {
        key: target.spawnOrder % 2 === 0 ? 'enemy-scout' : 'enemy-interceptor',
        baseTint: null,
      };
    }
    if (target.tacticalRole === 'convoy') {
      return { key: 'convoy-dorado', baseTint: null };
    }
    if (target.tacticalRole === 'sobrecarga_node') {
      return { key: 'overload-node', baseTint: null };
    }
    if (target.name === 'Meteorito de oro') {
      return { key: 'asteroid-large', baseTint: 0xfde047 };
    }
    if (target.name === 'Cristal Estelar') {
      return { key: 'asteroid-large', baseTint: 0xe879f9 };
    }
    return {
      key: target.radius >= 26 ? 'asteroid-large' : 'asteroid-small',
      baseTint: null,
    };
  }

  private applyFlashTint(
    sprite: Phaser.GameObjects.Sprite,
    flashing: boolean,
    baseTint: number | null
  ): void {
    if (flashing) {
      sprite.setTintFill(0xffffff);
      return;
    }
    if (baseTint !== null) {
      sprite.setTint(baseTint);
      return;
    }
    sprite.clearTint();
  }

  private acquireEntitySprite(key: EntitySpriteKey): Phaser.GameObjects.Sprite {
    const recycled = this.freeEntitySprites.pop();
    if (recycled) {
      recycled.setTexture(key);
      return recycled;
    }
    const created = this.scene.add.sprite(0, 0, key);
    this.entityLayer.add(created);
    return created;
  }

  private releaseTargetSprite(id: number): void {
    const existing = this.targetSprites.get(id);
    if (!existing) return;
    existing.clearTint();
    existing.setVisible(false);
    this.targetSprites.delete(id);
    this.freeEntitySprites.push(existing);
  }

  private acquireProjectileSprite(key: VfxAtlasKey): Phaser.GameObjects.Sprite {
    const recycled = this.freeProjectileSprites.pop();
    if (recycled) {
      recycled.setTexture(key);
      return recycled;
    }
    const created = this.scene.add.sprite(0, 0, key);
    this.vfxLayer.add(created);
    return created;
  }

  private releaseProjectileSprite(
    id: number,
    sprite?: Phaser.GameObjects.Sprite
  ): void {
    const target = sprite ?? this.projectileSprites.get(id);
    if (!target) return;
    target.stop();
    target.clearTint();
    target.setVisible(false).setActive(false);
    this.projectileSprites.delete(id);
    this.freeProjectileSprites.push(target);
  }

  private acquireOneShotEntry(key: VfxAtlasKey): ActiveOneShot {
    const inactive = this.oneShotPool.find((entry) => !entry.active);
    if (inactive) {
      inactive.sprite.setTexture(key);
      return inactive;
    }

    if (this.oneShotPool.length < MAX_ONESHOT_VFX_POOL) {
      const sprite = this.scene.add.sprite(0, 0, key);
      this.vfxLayer.add(sprite);
      const entry: ActiveOneShot = { sprite, active: false, age: 0 };
      sprite.on(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
        if (this.destroyed) return;
        entry.active = false;
        sprite.setVisible(false).setActive(false);
      });
      this.oneShotPool.push(entry);
      return entry;
    }

    let oldest = this.oneShotPool[0];
    for (const entry of this.oneShotPool) {
      if (entry.age > oldest.age) oldest = entry;
    }
    oldest.sprite.stop();
    oldest.sprite.setTexture(key);
    return oldest;
  }
}
