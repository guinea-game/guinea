import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { BattlePhase } from "../types";
import { getGoldReward } from "./gameMath";
import { playSfx } from "../sound";
import { playHaptic } from "../haptics";
import {
  COMPANION_IAIDO_MULTIPLIER,
  COMPANION_KNIGHT_STRIKE_MULTIPLIER,
  COMPANION_UPPERCUT_GAP_MS,
  COMPANION_UPPERCUT_HITS,
  COMPANION_UPPERCUT_HIT_RATIO,
} from "./companionSkills";
import {
  BEAM_BOSS_HP_RATIO,
  BEAM_BOSS_MAX_RATIO,
  BEAM_TIMING,
  CARROT_THROW_HIT_MS,
  CARROT_THROW_HP_RATIO,
  CHILI_THROW_DOT_HP_RATIO,
  CHILI_THROW_DOT_TICKS,
  CHILI_THROW_DOT_TICK_MS,
  CHILI_THROW_HIT_MS,
  EXECUTE_HP_RATIO,
  SHOUT_DAMAGE_BONUS,
  INITIAL_SKILL_TIMERS,
  getSkill,
  STEAL_GOLD_RATIO,
  isSkillActive,
  type SkillId,
  type SkillTimers,
  METEOR_BOSS_HP_RATIO,
  METEOR_HIT_MS,
  METEOR_KILLS,
} from "./skills";

// Player's win animation is 480ms/cycle and plays 3x on a boss kill (see BattleScene's
// PlayerFighter) — the defeated-phase delay needs to be at least that long so the
// celebration isn't cut short by the regular-mob respawn timing.
const BOSS_RESPAWN_DELAY = 1500;
const MOB_RESPAWN_DELAY = 650;
const ENTER_DELAY = 220;

type Timer = ReturnType<typeof setTimeout>;

// Short burst skills that reward landing more hits during their window — see
// manualWindowOpen below.
const MANUAL_WINDOW_SKILLS: SkillId[] = ["barrage", "steal", "focus"];

function clearTimers(ref: { current: Timer[] }) {
  ref.current.forEach((timer) => clearTimeout(timer));
  ref.current = [];
}

// 카우보이기니's fan-the-hammer: gap between the shots of one burst (before battle speed).
const FAN_SHOT_GAP_MS = 110;

export function useAutoBattle({
  attack,
  criticalDamage,
  criticalChance,
  goldBonus,
  missChance = 0,
  hitCount = 1,
  cooldownReductionMs = 0,
  skillPower = 1,
  bossDamage = 0,
  firstStrikeMultiplier = 0,
  forcedManual = false,
  extraHitChance = 0,
  executeBonus = 0,
  enemyMaxHp,
  enemyRewardHp,
  boss,
  speedMultiplier = 1,
  onDefeat,
  onBonusGold,
  onMiss,
  onHit,
  equippedSkill,
  now,
  paused = false,
  autoStunned = false,
  reviveHpRatio,
  instantKill = false,
  shotsBeforeReload = 0,
  reloadMs = 0,
  attacksDisabled = false,
  beamProcChance = 0,
  knightExecuteArmed = false,
}: {
  attack: number;
  criticalDamage: number;
  criticalChance: number;
  goldBonus: number;
  // Percent chance a swing whiffs entirely (0 damage, no on-hit effects) — a companion
  // outfit's drawback (e.g. tetoGini).
  missChance?: number;
  // Extra strikes landed per swing (e.g. assassinGini's twin daggers) — each rolls its
  // own miss/crit independently; a kill on an earlier strike skips the rest.
  hitCount?: number;
  // Shaved off every active skill's cooldown on cast (e.g. egenGini) — never below 0.
  cooldownReductionMs?: number;
  // Scales skill effects: steal's gold share, shout's damage bonus and the beam's bite
  // out of a boss (capped at BEAM_BOSS_MAX_RATIO). No outfit currently grants this.
  skillPower?: number;
  // Food buffs: % more damage to bosses, % chance a swing lands one extra strike, and
  // points added to Execute's HP threshold.
  bossDamage?: number;
  // 사무라이기니: the first strike on each enemy is worth this many normal hits, no crit
  // (0 = off). While it's on, battle is auto only — manual taps would waste the draw.
  firstStrikeMultiplier?: number;
  // 복서기니: manual tapping is always open, with no need to cast 난타 first (its tradeoff
  // is OUTFIT_NO_OFFLINE instead — see offline.ts).
  forcedManual?: boolean;
  extraHitChance?: number;
  executeBonus?: number;
  enemyMaxHp: number;
  // What this enemy's gold is priced on (getEnemyRewardHp).
  enemyRewardHp: number;
  boss: boolean;
  // Scales down every auto-battle timer delay — e.g. 2 halves them, doubling the pace.
  speedMultiplier?: number;
  // `free` is true only for skipEnemy's no-reward clears (투명기니) — never for a real kill.
  onDefeat: (goldReward: number, free?: boolean) => void;
  // Gold earned outside a kill (the Steal skill's per-hit scatter).
  onBonusGold: (amount: number) => void;
  // Called on every whiffed strike (for the hidden "missed N times" quest).
  onMiss?: () => void;
  // Called on every landed hit, wherever dealDamage actually lands one — 간호사기니's food
  // buff extension.
  onHit?: () => void;
  equippedSkill: SkillId | null;
  // Live clock, ticked by the caller — drives isAutoBattle off the 난타 skill's active window.
  now: number;
  // Freezes the fight entirely (no auto swings, no manual taps) — e.g. while a tutorial has
  // the player reading instead of fighting, or during the opening story.
  paused?: boolean;
  // A boss skill stopped the player's auto-battle — unlike `paused`, manual taps still work
  // (same fallback path as the 난타/훔치기/집중 window: isAutoBattle false opens tapping).
  autoStunned?: boolean;
  // This enemy comes back from the dead once, guaranteed — set per-boss (see useGameState's
  // getEnemyKind check). The first hit that would kill it instead revives it to this share
  // of its max hp; every hit after that kills it normally. Resets with each fresh enemy
  // (resetEnemy), so a re-fight gets its own revive again.
  reviveHpRatio?: number;
  // The post-intro gift: every strike is a one-hit kill while this is on.
  instantKill?: boolean;
  // 카우보이기니: every swing in auto-battle empties the cylinder a little more; once
  // shotsFiredRef (below) reaches this many, the next swing waits `reloadMs` instead of
  // the usual gap while it reloads. 0 = off (every other outfit).
  shotsBeforeReload?: number;
  reloadMs?: number;
  // 투명기니: normal attacks never happen at all — no auto swings, no manual taps either
  // (equipped active skills still work fine; see skipEnemy below for how it still clears
  // regular mobs).
  attacksDisabled?: boolean;
  // 현자기니: % chance each normal swing also fires an independent 기니빔-tier burst, on top
  // of (never instead of) the swing's own attack — unrelated to the equipped skill or its
  // cooldown. 0 = off (every other outfit).
  beamProcChance?: number;
  // 기사기니: true for exactly the swing meant to finish this (non-boss) enemy off outright,
  // whatever its remaining hp — the caller (useGameState) arms this once every
  // KNIGHT_EXECUTE_STREAK kills and disarms it the instant this lands.
  knightExecuteArmed?: boolean;
}) {
  const [enemyHp, setEnemyHp] = useState(enemyMaxHp);
  const [phase, setPhase] = useState<BattlePhase>("idle");
  // True for the "defeated" phase skipEnemy caused, false for a real kill's — so the scene
  // can play a plain fade instead of the usual death pose/win pose for a pass-by.
  const [skipped, setSkipped] = useState(false);
  const [skillTimers, setSkillTimers] = useState<SkillTimers>(INITIAL_SKILL_TIMERS);
  const autoLocked = firstStrikeMultiplier > 0;
  // Manual taps are never allowed by default — only while one of these short burst skills
  // is actively cast does tapping work, since all three reward landing more hits during
  // their window (난타: the whole point; 훔치기/집중: more taps means more gold scatters /
  // guaranteed crits). Every other moment battle runs on auto, including for a first-strike
  // outfit like 사무라이기니 (autoLocked) — but a manual-window skill the player chose to equip
  // and cast still opens its tap window even then, or that skill would just be a dead slot.
  const manualWindowOpen = forcedManual || (equippedSkill !== null && MANUAL_WINDOW_SKILLS.includes(equippedSkill) && isSkillActive(skillTimers, equippedSkill, now));
  const isAutoBattle = !paused && !autoStunned && !manualWindowOpen && !attacksDisabled;
  // Bumped on each first-strike draw, so the scene can play its slash.
  const [firstStrikeId, setFirstStrikeId] = useState(0);
  const [enemyId, setEnemyId] = useState(1);
  const [lastGoldReward, setLastGoldReward] = useState(0);
  const [lastCritical, setLastCritical] = useState(false);
  const [damageEvents, setDamageEvents] = useState<{ id: number; amount: number; critical: boolean; missed?: boolean }[]>([]);
  const [goldEvents, setGoldEvents] = useState<{ id: number; amount: number }[]>([]);
  const [lastSkillCastAt, setLastSkillCastAt] = useState(0);
  // Bumped each time Execute finishes an enemy off, so the scene can play its effect.
  const [executeId, setExecuteId] = useState(0);
  // Bumped per skill on each cast, so the scene can play that skill's effect.
  const [castIds, setCastIds] = useState<Record<SkillId, number>>({
    beam: 0,
    steal: 0,
    focus: 0,
    execute: 0,
    shout: 0,
    diligent: 0,
    glutton: 0,
    barrage: 0,
    teleport: 0,
    carrotThrow: 0,
    chiliThrow: 0,
    meteor: 0,
  });
  // 운석 낙하: bumped per falling meteor (the cast's own, then one per mob of the shower), so
  // the scene drops a fresh rock each time. Charges are the mobs still to come in the shower.
  const [meteorStrikeId, setMeteorStrikeId] = useState(0);
  const meteorChargesRef = useRef(0);
  const meteorInFlightRef = useRef(false);
  // Whether the current/last kill was an Execute — the player strikes a crit pose for it.
  const [lastKillExecuted, setLastKillExecuted] = useState(false);
  // Bumped each time this enemy comes back from the dead (reviveHpRatio) instead of dying.
  const [reviveId, setReviveId] = useState(0);
  const hpRef = useRef(enemyMaxHp);
  const phaseRef = useRef<BattlePhase>("idle");
  const attackRef = useRef(attack);
  const criticalDamageRef = useRef(criticalDamage);
  const criticalChanceRef = useRef(criticalChance);
  const goldBonusRef = useRef(goldBonus);
  const missChanceRef = useRef(missChance);
  const hitCountRef = useRef(hitCount);
  const cooldownReductionRef = useRef(cooldownReductionMs);
  const skillPowerRef = useRef(skillPower);
  const bossDamageRef = useRef(bossDamage);
  const firstStrikeRef = useRef(firstStrikeMultiplier);
  // The enemy (by epoch) that already took its first strike.
  const firstStrikeEpochRef = useRef(-1);
  const extraHitChanceRef = useRef(extraHitChance);
  const executeBonusRef = useRef(executeBonus);
  const maxHpRef = useRef(enemyMaxHp);
  const rewardHpRef = useRef(enemyRewardHp);
  const bossRef = useRef(boss);
  const reviveHpRatioRef = useRef(reviveHpRatio);
  // The enemy (by epoch, same pattern as firstStrikeEpochRef) that already used its one
  // revive — covers a fresh enemy however it arrives (resetEnemy, or the natural
  // kill-then-respawn chain into the next one).
  const revivedEpochRef = useRef(-1);
  const speedMultiplierRef = useRef(speedMultiplier);
  const onDefeatRef = useRef(onDefeat);
  const onBonusGoldRef = useRef(onBonusGold);
  const onMissRef = useRef(onMiss);
  const onHitRef = useRef(onHit);
  const equippedSkillRef = useRef(equippedSkill);
  const instantKillRef = useRef(instantKill);
  const skillTimersRef = useRef(INITIAL_SKILL_TIMERS);
  // Pose timers for manual taps — cut short by a kill or by switching to auto.
  const manualTimersRef = useRef<Timer[]>([]);
  // Death → respawn → ready chain, shared by every way an enemy can die.
  const respawnTimersRef = useRef<Timer[]>([]);
  // Bumped whenever the current enemy goes away (kill or stage jump); the auto loop's
  // pending timers check it so a swing aimed at the old enemy never lands.
  const enemyEpochRef = useRef(0);
  // Set while auto-battle runs: restarts the attack loop once a fresh enemy is ready.
  const autoResumeRef = useRef<(() => void) | null>(null);
  const eventIdRef = useRef(0);
  const eventTimersRef = useRef<Timer[]>([]);
  const shotsBeforeReloadRef = useRef(shotsBeforeReload);
  const reloadMsRef = useRef(reloadMs);
  const beamProcChanceRef = useRef(beamProcChance);
  // Bumped every swing that procs 현자기니's bonus beam — the scene plays the same Guinea
  // Beam visual the equipped skill itself uses.
  const [beamProcId, setBeamProcId] = useState(0);
  const knightExecuteArmedRef = useRef(knightExecuteArmed);
  // Shots fired since the last reload — persists across kills/enemies (it's the gun's
  // cylinder, not a per-fight thing), reset to 0 the moment a reload completes. Only ever
  // advances in the auto-battle loop (manual taps, e.g. during a skill's tap window, don't
  // burn ammo).
  const shotsFiredRef = useRef(0);
  const [reloading, setReloading] = useState(false);
  const reloadingRef = useRef(false);
  // The current reload (Date.now() ms it ends, and how long it lasts in all) for the bar over
  // the nameplate; endsAt 0 while not reloading. Scaled by the battle speed when it starts.
  const [reloadInfo, setReloadInfo] = useState({ endsAt: 0, totalMs: 0 });
  // Bumped on every gunshot (auto swing or a fanned shot) so the scene can fire a muzzle flash.
  const [shotId, setShotId] = useState(0);
  // Whether the latest shot was part of a fan-the-hammer burst (gun already out, no draw).
  const [fannedShot, setFannedShot] = useState(false);
  // Bumped to cancel the auto loop's pending swing chain (a fan-the-hammer takes over the gun);
  // `later` callbacks scheduled under an older generation never fire.
  const loopGenRef = useRef(0);
  // Set while auto-battle runs: empties the cylinder in one burst (카우보이기니's tap).
  const fanRef = useRef<(() => void) | null>(null);
  // Two general one-shot flags consumed by whichever swing comes next, auto or manual tap,
  // whichever fires first: 암살기니's companion skill (암습) sets both at once (forces a crit,
  // bypassing even missChance, and adds one extra strike); 궁수기니's 조준 사격 sets only the
  // crit one (armGuaranteedCrit) — nothing currently sets just the extra-strike half alone,
  // but rollStrikes still honors ambushExtraRef if something does.
  const ambushCritRef = useRef(false);
  const ambushExtraRef = useRef(false);

  // Every landed hit gets its own floating "-damage" popup, independent of whatever the
  // attack sprite animation is doing — so a burst of taps shows a burst of numbers instead
  // of fighting the sprite for control of a single shared instance.
  const pushDamageEvent = useCallback((amount: number, critical: boolean) => {
    const id = ++eventIdRef.current;
    setDamageEvents((events) => [...events, { id, amount, critical }]);
    const timer = setTimeout(() => {
      setDamageEvents((events) => events.filter((event) => event.id !== id));
    }, 700);
    eventTimersRef.current.push(timer);
  }, []);

  // Same floating popup slot as a damage number, but reads "MISS" instead — a whiffed
  // swing never reaches dealDamage, so nothing else about the hit (hp, steal, execute) runs.
  const pushMissEvent = useCallback(() => {
    const id = ++eventIdRef.current;
    onMissRef.current?.();
    setDamageEvents((events) => [...events, { id, amount: 0, critical: false, missed: true }]);
    const timer = setTimeout(() => {
      setDamageEvents((events) => events.filter((event) => event.id !== id));
    }, 700);
    eventTimersRef.current.push(timer);
  }, []);

  const pushGoldEvent = useCallback((amount: number) => {
    const id = ++eventIdRef.current;
    setGoldEvents((events) => [...events, { id, amount }]);
    const timer = setTimeout(() => {
      setGoldEvents((events) => events.filter((event) => event.id !== id));
    }, 1000);
    eventTimersRef.current.push(timer);
  }, []);

  // Synced after every commit (before any timer can fire) so the battle loop's timers
  // always read the latest props without restarting.
  useLayoutEffect(() => {
    attackRef.current = attack;
    criticalDamageRef.current = criticalDamage;
    criticalChanceRef.current = criticalChance;
    goldBonusRef.current = goldBonus;
    missChanceRef.current = missChance;
    hitCountRef.current = hitCount;
    cooldownReductionRef.current = cooldownReductionMs;
    skillPowerRef.current = skillPower;
    bossDamageRef.current = bossDamage;
    firstStrikeRef.current = firstStrikeMultiplier;
    extraHitChanceRef.current = extraHitChance;
    executeBonusRef.current = executeBonus;
    maxHpRef.current = enemyMaxHp;
    rewardHpRef.current = enemyRewardHp;
    bossRef.current = boss;
    reviveHpRatioRef.current = reviveHpRatio;
    speedMultiplierRef.current = speedMultiplier;
    onDefeatRef.current = onDefeat;
    onBonusGoldRef.current = onBonusGold;
    onMissRef.current = onMiss;
    onHitRef.current = onHit;
    beamProcChanceRef.current = beamProcChance;
    knightExecuteArmedRef.current = knightExecuteArmed;
    equippedSkillRef.current = equippedSkill;
    instantKillRef.current = instantKill;
    phaseRef.current = phase;
    // Switching away from the outfit that has this mechanic (or losing it entirely)
    // clears any part-spent cylinder rather than carrying it into whatever's equipped next.
    if (shotsBeforeReload !== shotsBeforeReloadRef.current) shotsFiredRef.current = 0;
    shotsBeforeReloadRef.current = shotsBeforeReload;
    reloadMsRef.current = reloadMs;
  });

  // Brings in the next enemy after a short entrance, then hands control back to auto.
  const enterEnemy = useCallback(() => {
    phaseRef.current = "entering";
    setPhase("entering");
    const readyTimer = setTimeout(() => {
      phaseRef.current = "idle";
      setPhase("idle");
      autoResumeRef.current?.();
    }, ENTER_DELAY / speedMultiplierRef.current);
    respawnTimersRef.current.push(readyTimer);
  }, []);

  const defeatEnemy = useCallback(() => {
    enemyEpochRef.current += 1;
    // Defeat always wins, cutting whatever pose timers were still in flight.
    clearTimers(manualTimersRef);
    clearTimers(respawnTimersRef);

    const reward = getGoldReward(attackRef.current, goldBonusRef.current, rewardHpRef.current, bossRef.current);
    setLastGoldReward(reward);
    phaseRef.current = "defeated";
    setPhase("defeated");
    setSkipped(false);
    onDefeatRef.current(reward);

    const respawnTimer = setTimeout(() => {
      hpRef.current = maxHpRef.current;
      setEnemyHp(maxHpRef.current);
      setEnemyId((value) => value + 1);
      enterEnemy();
    }, (bossRef.current ? BOSS_RESPAWN_DELAY : MOB_RESPAWN_DELAY) / speedMultiplierRef.current);
    respawnTimersRef.current.push(respawnTimer);
  }, [enterEnemy]);

  // 투명기니's periodic pass-by (the caller times this — every few seconds, regular mobs
  // only, see useGameState): no attack plays, no gold, nothing dealt — the current mob just
  // isn't there any more. Mirrors defeatEnemy's epoch/respawn plumbing exactly, minus the
  // reward and the sfx/pose a real hit would trigger.
  const skipEnemy = useCallback(() => {
    enemyEpochRef.current += 1;
    clearTimers(manualTimersRef);
    clearTimers(respawnTimersRef);
    phaseRef.current = "defeated";
    setPhase("defeated");
    setSkipped(true);
    onDefeatRef.current(0, true);
    const respawnTimer = setTimeout(() => {
      hpRef.current = maxHpRef.current;
      setEnemyHp(maxHpRef.current);
      setEnemyId((value) => value + 1);
      enterEnemy();
    }, MOB_RESPAWN_DELAY / speedMultiplierRef.current);
    respawnTimersRef.current.push(respawnTimer);
  }, [enterEnemy]);

  // Lands one hit on the current enemy. Returns true if it killed it.
  const dealDamage = useCallback((damage: number, critical: boolean) => {
    onHitRef.current?.();
    pushDamageEvent(damage, critical);
    playSfx(critical ? "crit" : "hit");
    playHaptic(critical ? "crit" : "hit");
    if (isSkillActive(skillTimersRef.current, "steal", Date.now())) {
      const killGold = getGoldReward(attackRef.current, goldBonusRef.current, rewardHpRef.current, bossRef.current);
      const stolen = Math.round(killGold * STEAL_GOLD_RATIO * skillPowerRef.current);
      if (stolen > 0) {
        onBonusGoldRef.current(stolen);
        pushGoldEvent(stolen);
      }
    }
    let nextHp = Math.max(0, hpRef.current - damage);
    // Execute (passive): a hit that leaves the enemy low enough finishes it off.
    const executeRatio = EXECUTE_HP_RATIO + executeBonusRef.current / 100;
    let executed = equippedSkillRef.current === "execute" && nextHp > 0 && nextHp <= maxHpRef.current * executeRatio;
    // 기사기니: this swing was armed to finish the enemy off outright, whatever's left of it
    // (never a real boss) — same Execute finisher as above, just not gated on remaining hp.
    if (!executed && knightExecuteArmedRef.current && !bossRef.current && nextHp > 0) {
      executed = true;
      knightExecuteArmedRef.current = false;
    }
    if (executed) {
      nextHp = 0;
      setExecuteId((value) => value + 1);
    }
    // The one guaranteed revive (reviveHpRatio) pre-empts even an Execute finisher — coming
    // back from the dead is the whole point of it.
    if (nextHp <= 0 && reviveHpRatioRef.current && revivedEpochRef.current !== enemyEpochRef.current) {
      revivedEpochRef.current = enemyEpochRef.current;
      const revivedHp = Math.max(1, Math.round(maxHpRef.current * reviveHpRatioRef.current));
      hpRef.current = revivedHp;
      setEnemyHp(revivedHp);
      setReviveId((value) => value + 1);
      return false;
    }
    hpRef.current = nextHp;
    setEnemyHp(nextHp);
    if (nextHp > 0) return false;
    setLastKillExecuted(executed);
    defeatEnemy();
    return true;
  }, [defeatEnemy, pushDamageEvent, pushGoldEvent]);

  // A normal attack's damage; Focus forces the crit, Shout makes the enemy take more.
  // missChance (e.g. tetoGini's drawback) is checked first — a miss skips the crit roll
  // entirely and deals no damage.
  const rollAttack = useCallback(() => {
    const now = Date.now();
    // Gift strikes always land, as a crit big enough to fell anything in one go.
    if (instantKillRef.current) return { isCritical: true, damage: maxHpRef.current * 10, missed: false, firstStrike: false };
    // 암습's guaranteed crit also guarantees the hit lands at all — it pre-empts the miss roll.
    const ambush = ambushCritRef.current;
    const missed = !ambush && Math.random() * 100 < missChanceRef.current;
    if (missed) return { isCritical: false, damage: 0, missed: true, firstStrike: false };
    const shout = isSkillActive(skillTimersRef.current, "shout", now) ? 1 + SHOUT_DAMAGE_BONUS * skillPowerRef.current : 1;
    const bossBonus = bossRef.current ? 1 + bossDamageRef.current / 100 : 1;
    // First strike on a fresh enemy: worth `firstStrikeMultiplier` normal hits, never a crit.
    if (firstStrikeRef.current > 0 && firstStrikeEpochRef.current !== enemyEpochRef.current) {
      firstStrikeEpochRef.current = enemyEpochRef.current;
      const damage = Math.round(attackRef.current * firstStrikeRef.current * shout * bossBonus);
      return { isCritical: false, damage, missed: false, firstStrike: true };
    }
    if (ambush) ambushCritRef.current = false;
    const isCritical =
      ambush ||
      isSkillActive(skillTimersRef.current, "focus", now) ||
      Math.random() * 100 < Math.min(100, criticalChanceRef.current);
    const damage = Math.round(attackRef.current * (isCritical ? criticalDamageRef.current / 100 : 1) * shout * bossBonus);
    return { isCritical, damage, missed: false, firstStrike: false };
  }, []);

  // Strikes this swing lands: the outfit's hit count, plus one on a lucky extra-hit roll,
  // plus one more if 암습's extra-strike flag is still waiting to be spent.
  const rollStrikes = useCallback(() => {
    const ambushExtra = ambushExtraRef.current ? 1 : 0;
    if (ambushExtra) ambushExtraRef.current = false;
    return hitCountRef.current + ambushExtra + (Math.random() * 100 < extraHitChanceRef.current ? 1 : 0);
  }, []);

  useEffect(() => {
    if (!isAutoBattle || paused) return;

    let active = true;
    const timers: Timer[] = [];
    const later = (callback: () => void, delay: number) => {
      const epoch = enemyEpochRef.current;
      const gen = loopGenRef.current;
      const timer = setTimeout(
        () => active && epoch === enemyEpochRef.current && gen === loopGenRef.current && callback(),
        delay / speedMultiplierRef.current,
      );
      timers.push(timer);
    };

    // The cylinder's empty: wait out the reload (its own pose and bar), then fire again.
    const startReload = () => {
      shotsFiredRef.current = 0;
      reloadingRef.current = true;
      setReloading(true);
      const totalMs = reloadMsRef.current / speedMultiplierRef.current;
      setReloadInfo({ endsAt: Date.now() + totalMs, totalMs });
      queueAttack(reloadMsRef.current);
    };

    const queueAttack = (delay: number) => {
      later(() => {
        // The enemy's mid death/respawn — enterEnemy resumes the loop once it's back.
        if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
        // A fan-the-hammer that ended on a kill left the cylinder empty — reload first.
        if (shotsBeforeReloadRef.current > 0 && shotsFiredRef.current >= shotsBeforeReloadRef.current) {
          startReload();
          return;
        }
        // Idempotent (React bails out of a no-op state set) — cheaper than reading the
        // `reloading` state itself here, which this effect doesn't depend on.
        reloadingRef.current = false;
        setReloading(false);
        setReloadInfo((info) => (info.endsAt === 0 ? info : { endsAt: 0, totalMs: 0 }));
        if (shotsBeforeReloadRef.current > 0) {
          shotsFiredRef.current += 1;
          setShotId((value) => value + 1);
          setFannedShot(false);
        }
        // 현자기니: an independent roll, on top of (never instead of) this swing's own
        // attack below — same damage formula as the equipped 기니빔 skill (castSkill's
        // "beam" branch), timed off the same BEAM_TIMING.hit so the Guinea Beam visual's
        // charge/fire/hit plays out in full before it lands.
        if (beamProcChanceRef.current > 0 && Math.random() * 100 < beamProcChanceRef.current) {
          setBeamProcId((value) => value + 1);
          const epoch = enemyEpochRef.current;
          const hitTimer = setTimeout(() => {
            if (epoch !== enemyEpochRef.current) return;
            if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
            const beamDamage = bossRef.current
              ? Math.ceil(maxHpRef.current * Math.min(BEAM_BOSS_MAX_RATIO, BEAM_BOSS_HP_RATIO * skillPowerRef.current))
              : hpRef.current;
            dealDamage(beamDamage, true);
          }, BEAM_TIMING.hit);
          eventTimersRef.current.push(hitTimer);
        }
        const { isCritical, damage, missed, firstStrike } = rollAttack();
        const strikes = rollStrikes();
        setLastCritical(isCritical);
        phaseRef.current = "attacking";
        setPhase("attacking");

        later(() => {
          // A miss never reaches dealDamage — no hp loss, no steal/execute. Extra strikes
          // (hitCount > 1, e.g. assassinGini's twin daggers) land right after, each rolling
          // its own miss/crit; an earlier kill skips the rest. The enemy's hit-reaction
          // (gated on phase "hit") only plays if at least one strike actually landed.
          let killed = false;
          let anyLanded = false;
          if (missed) {
            pushMissEvent();
          } else {
            anyLanded = true;
            if (firstStrike) setFirstStrikeId((value) => value + 1);
            if (dealDamage(damage, isCritical)) killed = true;
          }
          for (let i = 1; i < strikes && !killed; i++) {
            const extra = rollAttack();
            if (extra.missed) {
              pushMissEvent();
            } else {
              anyLanded = true;
              if (dealDamage(extra.damage, extra.isCritical)) killed = true;
            }
          }
          if (killed) return;
          if (anyLanded) {
            phaseRef.current = "hit";
            setPhase("hit");
          }
          later(() => {
            phaseRef.current = "idle";
            setPhase("idle");
            if (shotsBeforeReloadRef.current > 0 && shotsFiredRef.current >= shotsBeforeReloadRef.current) {
              startReload();
            } else {
              queueAttack(600);
            }
          }, 320);
        }, 260);
      }, delay);
    };

    // 카우보이기니's tap: fan the hammer — every round left in the cylinder, back to back, then
    // straight into the reload. Cuts off whatever auto swing was pending. A kill mid-burst ends
    // it (the rest of the timers belong to the dead enemy's epoch); the next enemy's first auto
    // swing then sees the empty cylinder and reloads.
    fanRef.current = () => {
      const max = shotsBeforeReloadRef.current;
      if (max <= 0 || reloadingRef.current) return;
      if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
      const left = max - shotsFiredRef.current;
      if (left <= 0) return;
      loopGenRef.current += 1;
      for (let i = 0; i < left; i++) {
        later(() => {
          shotsFiredRef.current += 1;
          setShotId((value) => value + 1);
          setFannedShot(true);
          const { isCritical, damage, missed } = rollAttack();
          setLastCritical(isCritical);
          phaseRef.current = "attacking";
          setPhase("attacking");
          if (missed) pushMissEvent();
          else if (dealDamage(damage, isCritical)) return;
          if (i === left - 1) {
            later(() => {
              phaseRef.current = "idle";
              setPhase("idle");
              startReload();
            }, 260);
          }
        }, i * FAN_SHOT_GAP_MS);
      }
    };

    autoResumeRef.current = () => queueAttack(550);
    if (phaseRef.current !== "defeated" && phaseRef.current !== "entering") queueAttack(550);
    return () => {
      active = false;
      timers.forEach((timer) => clearTimeout(timer));
      autoResumeRef.current = null;
      fanRef.current = null;
      // Switching auto off mid-swing drops the pose so manual taps aren't blocked; a
      // death/respawn in progress is left to finish on its own timers.
      if (phaseRef.current === "attacking" || phaseRef.current === "hit") {
        phaseRef.current = "idle";
        setPhase("idle");
      }
    };
  }, [isAutoBattle, paused, dealDamage, pushMissEvent, rollAttack, rollStrikes]);

  const manualAttack = useCallback(() => {
    if (paused || attacksDisabled) return;
    // While auto-battle runs, a tap only does something for a reloading gun (카우보이기니):
    // it fans the hammer.
    if (isAutoBattle) {
      fanRef.current?.();
      return;
    }
    // A boss stun only stops auto-battle, leaving taps as the way to fight through it — but
    // a companion who only ever fights by tap (복서기니) would shrug it off entirely, so for
    // them the stun stops the taps too.
    if (autoStunned && forcedManual) return;
    // Enemy is mid-death/respawn — nothing there to hit yet.
    if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;

    // Damage always lands on tap, independent of the attack sprite's own pose cycle —
    // a burst of taps gets a burst of "-damage" popups instead of each tap fighting the
    // sprite for control and chopping its animation to pieces. Extra strikes (hitCount > 1)
    // land right away too; an earlier kill skips the rest.
    const { isCritical, damage, missed } = rollAttack();
    setLastCritical(isCritical);
    let killed = false;
    let anyLanded = false;
    if (missed) {
      pushMissEvent();
    } else {
      anyLanded = true;
      if (dealDamage(damage, isCritical)) killed = true;
    }
    const strikes = rollStrikes();
    for (let i = 1; i < strikes && !killed; i++) {
      const extra = rollAttack();
      if (extra.missed) {
        pushMissEvent();
      } else {
        anyLanded = true;
        if (dealDamage(extra.damage, extra.isCritical)) killed = true;
      }
    }
    if (killed) return;

    // Let an in-flight attack/hit pose play out; only kick off a fresh one once it's idle.
    if (phaseRef.current !== "idle") return;

    phaseRef.current = "attacking";
    setPhase("attacking");
    const hitTimer = setTimeout(() => {
      // Skip the hit-reaction pose if nothing landed — nothing for the enemy to react to.
      if (anyLanded) {
        phaseRef.current = "hit";
        setPhase("hit");
      }
      const readyTimer = setTimeout(() => {
        phaseRef.current = "idle";
        setPhase("idle");
      }, 320);
      manualTimersRef.current.push(readyTimer);
    }, 260);
    manualTimersRef.current.push(hitTimer);
  }, [paused, attacksDisabled, isAutoBattle, autoStunned, forcedManual, dealDamage, pushMissEvent, rollAttack, rollStrikes]);

  // Whether the equipped skill can be cast right now (an active skill, off cooldown, with
  // an enemy present). `now` is passed in so the UI can re-check on its own clock.
  const canCastSkill = (now: number) => {
    if (!equippedSkill || getSkill(equippedSkill).passive) return false;
    if (skillTimers[equippedSkill].readyAt > now) return false;
    return phase !== "defeated" && phase !== "entering";
  };

  // One meteor onto whatever enemy is here now, landing when the rock hits the ground. A
  // mob dies outright; a boss takes a share of its max HP. Fizzles if that enemy is already
  // gone by then, like the other thrown skills.
  const dropMeteor = useCallback(() => {
    const epoch = enemyEpochRef.current;
    meteorInFlightRef.current = true;
    setMeteorStrikeId((value) => value + 1);
    const hitTimer = setTimeout(() => {
      meteorInFlightRef.current = false;
      if (epoch !== enemyEpochRef.current) return;
      if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
      const damage = bossRef.current ? Math.ceil(maxHpRef.current * METEOR_BOSS_HP_RATIO) : hpRef.current;
      setLastCritical(true);
      dealDamage(damage, true);
    }, METEOR_HIT_MS);
    eventTimersRef.current.push(hitTimer);
  }, [dealDamage]);

  // The rest of the shower: each new mob gets its own meteor once it's settled in (idle) —
  // not while the battle is paused (a banner or cutscene up), so nothing dies unseen. A
  // boss turning up ends the shower.
  useEffect(() => {
    if (paused || phase !== "idle" || meteorInFlightRef.current || meteorChargesRef.current <= 0) return;
    if (bossRef.current) {
      meteorChargesRef.current = 0;
      return;
    }
    meteorChargesRef.current -= 1;
    dropMeteor();
  }, [paused, phase, enemyId, dropMeteor]);

  const castSkill = useCallback(() => {
    const id = equippedSkillRef.current;
    if (!id) return;
    const skill = getSkill(id);
    const now = Date.now();
    if (skill.passive || skillTimersRef.current[id].readyAt > now) return;
    if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;

    const next = {
      ...skillTimersRef.current,
      [id]: {
        readyAt: now + Math.max(0, skill.cooldownMs - cooldownReductionRef.current),
        activeUntil: now + (skill.durationMs ?? 0),
      },
    };
    skillTimersRef.current = next;
    setSkillTimers(next);
    setCastIds((ids) => ({ ...ids, [id]: ids[id] + 1 }));
    setLastSkillCastAt(now);

    if (id === "beam") {
      // Damage waits for the beam to connect. If that enemy is gone by then (killed by a
      // normal hit, or a stage jump), the beam just fizzles.
      const epoch = enemyEpochRef.current;
      const hitTimer = setTimeout(() => {
        if (epoch !== enemyEpochRef.current) return;
        const damage = bossRef.current ? Math.ceil(maxHpRef.current * Math.min(BEAM_BOSS_MAX_RATIO, BEAM_BOSS_HP_RATIO * skillPowerRef.current)) : hpRef.current;
        setLastCritical(true);
        dealDamage(damage, true);
      }, BEAM_TIMING.hit);
      eventTimersRef.current.push(hitTimer);
    }

    // 당근던지기: a flat share of the enemy's current HP, landing once the thrown carrot
    // actually reaches it (CarrotThrowEffect's own travel animation times to the same
    // CARROT_THROW_HIT_MS). If that enemy is gone by then, like beam, it just fizzles.
    if (id === "carrotThrow") {
      const epoch = enemyEpochRef.current;
      const hitTimer = setTimeout(() => {
        if (epoch !== enemyEpochRef.current) return;
        const damage = Math.ceil(hpRef.current * CARROT_THROW_HP_RATIO);
        setLastCritical(true);
        dealDamage(damage, true);
      }, CARROT_THROW_HIT_MS);
      eventTimersRef.current.push(hitTimer);
    }

    // 고추던지기: same throw/travel time as carrotThrow (CHILI_THROW_HIT_MS), but the
    // damage lands in CHILI_THROW_DOT_TICKS separate ticks instead of all at once — the
    // total is a share of the enemy's hp the moment the chili actually lands (not re-read
    // per tick, so later ticks don't shrink as hp drops). Each tick re-checks the epoch and
    // phase, same guard the auto loop's own queued hits use — a kill or stage jump mid-burn
    // just stops the remaining ticks instead of landing on whatever enemy is there next.
    if (id === "chiliThrow") {
      const epoch = enemyEpochRef.current;
      const landTimer = setTimeout(() => {
        if (epoch !== enemyEpochRef.current) return;
        const totalDamage = Math.ceil(hpRef.current * CHILI_THROW_DOT_HP_RATIO);
        const tickDamage = Math.max(1, Math.round(totalDamage / CHILI_THROW_DOT_TICKS));
        for (let tick = 0; tick < CHILI_THROW_DOT_TICKS; tick++) {
          const tickTimer = setTimeout(() => {
            if (epoch !== enemyEpochRef.current) return;
            if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
            dealDamage(tickDamage, false);
          }, tick * CHILI_THROW_DOT_TICK_MS);
          eventTimersRef.current.push(tickTimer);
        }
      }, CHILI_THROW_HIT_MS);
      eventTimersRef.current.push(landTimer);
    }

    if (id === "meteor") {
      // On a boss: one strike, no shower. On a mob: this one plus the next METEOR_KILLS - 1.
      meteorChargesRef.current = bossRef.current ? 0 : METEOR_KILLS - 1;
      dropMeteor();
    }
  }, [dealDamage, dropMeteor]);

  // Puts saved cooldowns back after a reload (skills added since the save start ready).
  const restoreSkillTimers = useCallback((saved: Partial<SkillTimers>, lastCastAt: number) => {
    const next = { ...INITIAL_SKILL_TIMERS, ...saved };
    skillTimersRef.current = next;
    setSkillTimers(next);
    setLastSkillCastAt(lastCastAt);
  }, []);

  // A food buff (skillReset) makes the equipped skill ready to cast right now.
  const resetSkillCooldown = useCallback(() => {
    const id = equippedSkillRef.current;
    if (!id) return;
    const next = { ...skillTimersRef.current, [id]: { ...skillTimersRef.current[id], readyAt: 0 } };
    skillTimersRef.current = next;
    setSkillTimers(next);
  }, []);

  // 구미호's companion skill (가속 코어): shaves a flat amount off the equipped skill's
  // cooldown, same idea as resetSkillCooldown but partial instead of all the way to zero.
  const reduceSkillCooldown = useCallback((ms: number) => {
    const id = equippedSkillRef.current;
    if (!id) return;
    const now = Date.now();
    const next = { ...skillTimersRef.current, [id]: { ...skillTimersRef.current[id], readyAt: Math.max(now, skillTimersRef.current[id].readyAt - ms) } };
    skillTimersRef.current = next;
    setSkillTimers(next);
  }, []);

  // 암살기니's companion skill (암습): just arms the flags rollAttack/rollStrikes consume on
  // whichever swing comes next (auto or manual, whichever fires first).
  const flagAmbush = useCallback(() => {
    ambushCritRef.current = true;
    ambushExtraRef.current = true;
  }, []);
  // 궁수기니's companion skill (조준 사격): the crit half of flagAmbush alone.
  const armGuaranteedCrit = useCallback(() => {
    ambushCritRef.current = true;
  }, []);
  // 그냥기니's companion skill (그냥 있기): the extra-strike half of flagAmbush alone.
  const armExtraHit = useCallback(() => {
    ambushExtraRef.current = true;
  }, []);

  // One immediate strike outside the normal swing cadence — 사무라이기니's 거합, 마녀기니's
  // 마력 폭발/현자기니's 주문 영창 (both share the same function), and 기사기니's 방패 강타
  // (companion skills), each a single hit worth `multiplier` normal attacks landing right
  // now. Same enemy-gone guard as the thrown skills (carrotThrow, meteor, ...) above.
  const strikeOnce = useCallback(
    // `onLand` fires at the exact instant the hit actually lands (same spot dealDamage is
    // called, in both the posed and un-posed paths) — 거합/마력 폭발 use it to bump the same
    // finisher VFX counter the Execute passive and first-strike already use, so they get a
    // real slash/arcane-burst instead of just a bare damage number.
    (multiplier: number, critical: boolean, onLand?: () => void) => {
      if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
      const damage = Math.round(attackRef.current * multiplier);
      setLastCritical(critical);
      // Only play this strike's own pose when nothing else owns the phase right now (idle) —
      // the auto loop runs its own swing/hit/idle cycle independent of this tap, and stealing
      // phase mid-swing would fight it and stutter the sprite. Landing without a pose still
      // lands the damage; it just rides whatever the auto loop is already showing.
      if (phaseRef.current !== "idle") {
        onLand?.();
        dealDamage(damage, critical);
        return;
      }
      phaseRef.current = "attacking";
      setPhase("attacking");
      const hitTimer = setTimeout(() => {
        onLand?.();
        const killed = dealDamage(damage, critical);
        if (killed) return;
        phaseRef.current = "hit";
        setPhase("hit");
        const readyTimer = setTimeout(() => {
          if (phaseRef.current === "hit") {
            phaseRef.current = "idle";
            setPhase("idle");
          }
        }, 320);
        eventTimersRef.current.push(readyTimer);
      }, 260);
      eventTimersRef.current.push(hitTimer);
    },
    [dealDamage],
  );
  // 사무라이기니's companion skill (거합): never crits, same rule as its first-strike passive —
  // and reuses that passive's own finisher slash (firstStrikeId), drawn from where it stands.
  const strikeIaido = useCallback(
    () => strikeOnce(COMPANION_IAIDO_MULTIPLIER, false, () => setFirstStrikeId((value) => value + 1)),
    [strikeOnce],
  );
  // 마녀기니's companion skill (마력 폭발): a guaranteed crit, so it scales with criticalDamage
  // the same way a normal crit would. Reuses Execute's finisher VFX — BattleScene already
  // swaps it to the arcane-blast version whenever the equipped outfit is witch.
  const strikeArcaneBurst = useCallback(
    () => strikeOnce(criticalDamageRef.current / 100, true, () => setExecuteId((value) => value + 1)),
    [strikeOnce],
  );
  // 기사기니's companion skill (방패 강타): one immediate hit, flagged a crit for the visual
  // punch — reuses the Execute finisher too (dash+slash, same as the passive and 처형 streak).
  const strikeKnightBash = useCallback(
    () => strikeOnce(COMPANION_KNIGHT_STRIKE_MULTIPLIER, true, () => setExecuteId((value) => value + 1)),
    [strikeOnce],
  );
  // 복서기니's companion skill (어퍼컷): several quick hits instead of one big one — each still
  // checks the enemy's still there (epoch) before landing, same pattern as chiliThrow's ticks.
  const strikeUppercut = useCallback(() => {
    if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
    const epoch = enemyEpochRef.current;
    for (let i = 0; i < COMPANION_UPPERCUT_HITS; i++) {
      const timer = setTimeout(() => {
        if (epoch !== enemyEpochRef.current) return;
        if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
        const damage = Math.round(attackRef.current * COMPANION_UPPERCUT_HIT_RATIO);
        setLastCritical(false);
        // Same idle-only pose rule as strikeOnce — a hit that lands mid-pose just lands,
        // no fighting over phase with whatever's already playing (a manual tap, say).
        if (phaseRef.current !== "idle") {
          dealDamage(damage, false);
          return;
        }
        phaseRef.current = "attacking";
        setPhase("attacking");
        const hitTimer = setTimeout(() => {
          const killed = dealDamage(damage, false);
          if (killed) return;
          phaseRef.current = "hit";
          setPhase("hit");
          const readyTimer = setTimeout(() => {
            if (phaseRef.current === "hit") {
              phaseRef.current = "idle";
              setPhase("idle");
            }
          }, 320);
          eventTimersRef.current.push(readyTimer);
        }, 260);
        eventTimersRef.current.push(hitTimer);
      }, i * COMPANION_UPPERCUT_GAP_MS);
      eventTimersRef.current.push(timer);
    }
  }, [dealDamage]);

  useEffect(() => {
    if (!isAutoBattle) return;
    clearTimers(manualTimersRef);
  }, [isAutoBattle]);

  useEffect(() => () => {
    clearTimers(manualTimersRef);
    clearTimers(respawnTimersRef);
    clearTimers(eventTimersRef);
  }, []);

  // Dev-convenience shortcut from the settings menu — deals the current enemy's full
  // remaining HP as one hit, so it dies through the normal kill flow (gold, drops, respawn)
  // instead of a separate ad-hoc path.
  const killEnemy = useCallback(() => {
    if (phaseRef.current === "defeated" || phaseRef.current === "entering") return;
    dealDamage(hpRef.current, false);
  }, [dealDamage]);

  // A boss skill topping itself back up — clamped to its own max, never revives a dead one
  // (defeatEnemy has already fired by the time hp would reach 0, so this only ever sees a
  // live enemy with hp > 0).
  const healEnemy = useCallback((amount: number) => {
    const nextHp = Math.min(maxHpRef.current, hpRef.current + amount);
    hpRef.current = nextHp;
    setEnemyHp(nextHp);
  }, []);

  const resetEnemy = useCallback((nextMaxHp: number) => {
    // The old enemy is gone: cancel its in-flight swing and any pending respawn, then
    // bring the new one in (which also restarts the auto loop).
    enemyEpochRef.current += 1;
    clearTimers(respawnTimersRef);
    hpRef.current = nextMaxHp;
    maxHpRef.current = nextMaxHp;
    setEnemyHp(nextMaxHp);
    setEnemyId((value) => value + 1);
    enterEnemy();
  }, [enterEnemy]);

  return {
    enemyHp,
    phase,
    skipped,
    isAutoBattle,
    // Hand-fighting right now (난타 and the like) — unlike !isAutoBattle, not just paused.
    manualActive: manualWindowOpen && !autoLocked,
    enemyId,
    lastGoldReward,
    lastCritical,
    damageEvents,
    goldEvents,
    skillTimers,
    lastSkillCastAt,
    executeId,
    reviveId,
    castIds,
    beamProcId,
    meteorStrikeId,
    lastKillExecuted,
    resetEnemy,
    healEnemy,
    manualAttack,
    killEnemy,
    skipEnemy,
    castSkill,
    canCastSkill,
    resetSkillCooldown,
    restoreSkillTimers,
    reduceSkillCooldown,
    flagAmbush,
    armGuaranteedCrit,
    armExtraHit,
    strikeIaido,
    strikeArcaneBurst,
    strikeKnightBash,
    strikeUppercut,
    firstStrikeId,
    // The "고정" badge: still locked to auto, except while a manual-window skill the player
    // equipped is actually open — that overrides it, same as isAutoBattle above.
    autoLocked: autoLocked && !manualWindowOpen,
    reloading,
    reloadInfo,
    shotId,
    fannedShot,
  };
}
