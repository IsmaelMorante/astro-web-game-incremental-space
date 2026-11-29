import { describe, expect, it } from 'vitest';
import {
  getBulkFleetPreview,
  getBulkUpgradePreview,
  getCannonDamage,
  getFleetDps,
  getFleetShipCost,
  getPrestigeCoreReward,
  getPrestigeDamageMultiplier,
  getPrestigeLootMultiplier,
  getShipStats,
  getUpgradeCost,
} from '../../src/features/orbita-titan/game/formulas';
import { createInitialSaveData } from '../../src/features/orbita-titan/game/types';

describe('Órbita Titán — Fórmulas de combate, economía, costes y prestigio', () => {
  describe('Daño de cañón (getCannonDamage)', () => {
    it('calcula el daño base lineal y el bono de sobremarcha', () => {
      expect(getCannonDamage(0, 0)).toBe(10);
      expect(getCannonDamage(1, 0)).toBe(15);
      expect(getCannonDamage(5, 0)).toBe(35);
      // Nivel 10 aplica hito ×2,0 sobre (10 + 5*10 + 12*2) = 84 -> 168
      expect(getCannonDamage(10, 2)).toBe((10 + 5 * 10 + 12 * 2) * 2);
    });

    it('aplica el multiplicador ×2,0 en hitos cada 10 niveles (10, 20, 30...)', () => {
      // Nivel 9: 10 + 5*9 = 55 (sin hito)
      expect(getCannonDamage(9, 0)).toBe(55);
      // Nivel 10: (10 + 5*10) * 2 = 120
      expect(getCannonDamage(10, 0)).toBe(120);
      // Nivel 19: (10 + 5*19) * 2 = 210
      expect(getCannonDamage(19, 0)).toBe(210);
      // Nivel 20 con 2 niveles de sobremarcha: (10 + 100 + 24) * 4 = 536
      expect(getCannonDamage(20, 2)).toBe(536);
    });
  });

  describe('DPS total y estadísticas de nave (getShipStats)', () => {
    it('calcula el DPS total inicial igual al DPS base del cañón sin drones ni flota', () => {
      const save = createInitialSaveData();
      const stats = getShipStats(save.mejoras, save.sobremarcha, save.flota);

      expect(stats.danoCanon).toBe(10);
      expect(stats.proyectilesPorDisparo).toBe(1);
      expect(stats.cadencia).toBe(1);
      expect(stats.dpsCanon).toBe(10);
      expect(stats.dpsDrones).toBe(0);
      expect(stats.dpsFlota).toBe(0);
      expect(stats.dpsTotal).toBe(10);
    });

    it('suma dpsCanon + dpsDrones + dpsFlota incluyendo multiplicadores de hitos, tecnología, talentos, prestigio y sobrecarga', () => {
      const save = createInitialSaveData();
      save.mejoras.danoCanon = 10; // 120 daño (60 * 2), 2 proyectiles, 20 % crit (x1.6)
      save.mejoras.cadencia = 5; // 1 + 0.25*5 = 2.25 disp/s
      save.mejoras.dronApoyo = 5; // 2 drones, 60 daño base, 1.4 disp/s
      save.flota.caza = 2; // 2 * 28 * 2.2 = 123.2 base
      save.flota.corbeta = 1; // 1 * 85 * 1.1 = 93.5 base
      save.tecnologia.hazDesintegrador = true; // x1.33 en dpsCanon
      save.tecnologia.sobrecargaFlota = true; // x1.35 en drones y flota
      save.talentos.calibrePesado = 1; // +18 % daño cañón
      save.talentos.maestriaFlota = 1; // +22 % daño drones y flota
      save.prestigioNivel = 2; // x2.0 daño

      const stats = getShipStats(
        save.mejoras,
        save.sobremarcha,
        save.flota,
        true, // sobrecargaActiva: x1.5
        save.tecnologia,
        save.talentos,
        save.prestigioNivel,
        null,
        save.prestigeNodes
      );

      // Verificación exacta por componente
      // danoCanon: round(120 * 1.18 * 2.0 * 1.5) = round(424.8) = 425
      expect(stats.danoCanon).toBe(425);
      expect(stats.proyectilesPorDisparo).toBe(2);
      expect(stats.cadencia).toBe(2.25);

      const expectedCritMult = 1 + 0.2 * (1.6 - 1);
      const expectedDpsCanon = 425 * 2 * 2.25 * expectedCritMult * 1.33;
      expect(stats.dpsCanon).toBeCloseTo(expectedDpsCanon, 6);

      const expectedFleetMult = 1.22 * 1.35 * 2.0 * 1.5;
      const expectedDanoDron = Math.round(60 * expectedFleetMult);
      expect(stats.danoDron).toBe(expectedDanoDron);
      expect(stats.dpsDrones).toBeCloseTo(expectedDanoDron * 2 * 1.4, 6);
      expect(stats.dpsFlota).toBeCloseTo(getFleetDps(save.flota, expectedFleetMult), 6);
      expect(stats.dpsTotal).toBeCloseTo(stats.dpsCanon + stats.dpsDrones + stats.dpsFlota, 6);
    });
  });

  describe('Costes escalados y vista previa de compra (×1 / ×5 / MÁX)', () => {
    it('calcula el coste exponencial sin límite de nivel (round(baseCost * growth^lv))', () => {
      // danoCanon: base 25, growth 1.18
      expect(getUpgradeCost('danoCanon', 0)).toBe(25);
      expect(getUpgradeCost('danoCanon', 1)).toBe(30);
      expect(getUpgradeCost('danoCanon', 5)).toBe(57);
      expect(getUpgradeCost('danoCanon', 50)).toBe(Math.round(25 * Math.pow(1.18, 50)));

      // reactorIman: base 30, growth 1.16
      expect(getUpgradeCost('reactorIman', 0)).toBe(30);
      expect(getUpgradeCost('reactorIman', 1)).toBe(35);
      expect(getUpgradeCost('reactorIman', 25)).toBe(Math.round(30 * Math.pow(1.16, 25)));
    });

    it('calcula getBulkUpgradePreview correctamente para ×1, ×5 y MÁX sin tope máximo', () => {
      // ×1
      expect(getBulkUpgradePreview('danoCanon', 0, 0, 1, 0)).toEqual({
        levels: 1,
        totalCost: 25,
        isMaxed: false,
      });

      // ×5 desde nivel 0: 25 + 30 + 35 + 41 + 48 = 179
      expect(getBulkUpgradePreview('danoCanon', 0, 0, 5, 1000)).toEqual({
        levels: 5,
        totalCost: 179,
        isMaxed: false,
      });

      // MÁX con 100 cr: compra niveles 0, 1 y 2 (25 + 30 + 35 = 90), no alcanza el 4.º (41)
      expect(getBulkUpgradePreview('danoCanon', 0, 0, 'max', 100)).toEqual({
        levels: 3,
        totalCost: 90,
        isMaxed: false,
      });

      // MÁX sin créditos para 1 nivel devuelve 1 nivel con su coste mínimo
      expect(getBulkUpgradePreview('danoCanon', 0, 0, 'max', 10)).toEqual({
        levels: 1,
        totalCost: 25,
        isMaxed: false,
      });

      // Sin tope incluso en niveles altos
      expect(getBulkUpgradePreview('reactorIman', 30, 0, 1, 999999)).toEqual({
        levels: 1,
        totalCost: getUpgradeCost('reactorIman', 30),
        isMaxed: false,
      });
    });

    it('escala costes exponenciales de flota y calcula vista previa ×1 / ×5 / MÁX', () => {
      const c0 = getFleetShipCost('caza', 0); // 350
      const c1 = getFleetShipCost('caza', 1); // round(350 * 1.45) = 508
      const c2 = getFleetShipCost('caza', 2); // round(350 * 1.45^2) = 736
      expect(c0).toBe(350);
      expect(c1).toBe(508);
      expect(c2).toBe(736);

      expect(getBulkFleetPreview('caza', 0, 1, 0)).toEqual({ count: 1, totalCost: 350 });
      expect(getBulkFleetPreview('caza', 0, 'max', c0 + c1 + 10)).toEqual({
        count: 2,
        totalCost: c0 + c1,
      });

      const fivePreview = getBulkFleetPreview('caza', 0, 5, 100000);
      expect(fivePreview.count).toBe(5);
      expect(fivePreview.totalCost).toBe(
        c0 + c1 + c2 + getFleetShipCost('caza', 3) + getFleetShipCost('caza', 4)
      );
    });
  });

  describe('Recompensa y multiplicadores de prestigio', () => {
    it('calcula núcleos de prestigio base, por nivel de prestigio y por oleada de anomalía >= 6', () => {
      expect(getPrestigeCoreReward(0, 0)).toBe(2);
      expect(getPrestigeCoreReward(1, 5)).toBe(2);
      expect(getPrestigeCoreReward(2, 5)).toBe(3);
      expect(getPrestigeCoreReward(2, 6)).toBe(4);
      expect(getPrestigeCoreReward(4, 9)).toBe(5);
    });

    it('calcula multiplicadores permanentes de daño y botín de prestigio', () => {
      expect(getPrestigeDamageMultiplier(0)).toBe(1);
      expect(getPrestigeDamageMultiplier(2)).toBe(2);
      expect(getPrestigeLootMultiplier(0)).toBe(1);
      expect(getPrestigeLootMultiplier(3)).toBeCloseTo(2.2, 6);
    });
  });
});
