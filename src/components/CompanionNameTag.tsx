import { Image, StyleSheet, View } from "react-native";
import { Text } from "./GameText";
import { StrokedText } from "./StrokedText";
import { Panel } from "./NineSlice";
import { ProgressBar, type ProgressFill } from "./ProgressBar";
import { goldKit, shardImageForLevel } from "../assets";
import { GameButton } from "./GameButton";
import { fonts } from "../theme";
import { tutorialRef } from "./tutorialTargets";
import { t } from "../i18n";

export type CompanionTag = { name: string; level: number; progress: number; fill: ProgressFill; barLabel: string; levelLabel: string; line: string; canUpgrade: boolean; maxed: boolean };

// Over the equipped companion in the 동료 room: its name on a gold-trimmed cream plaque under the page title, and (`barTop`, on the floor below the rug) its shard badge, level and the bar of
// shards toward the next level. Both are laid out absolutely, centred across the scene.
export function CompanionNameTag({ tag, plateTop, barTop, withBar = true, onUpgrade, onInfo, infoOpen = false }: { tag: CompanionTag; plateTop: number; barTop: number; withBar?: boolean; onUpgrade?: () => void; onInfo?: () => void; infoOpen?: boolean }) {
  return (
    <>
      {/* The plaque stays centred between two equal slots; the button sits at the right end. */}
      <View style={[styles.plateRow, { top: plateTop }]} pointerEvents="box-none">
        <View style={styles.leftSlot} />
        <Panel slice={goldKit.plaque} scale={0.34} style={styles.plate}>
          <StrokedText style={styles.name} strokeColor="#fff4d6" strokeWidth={1}>
            {tag.name}
          </StrokedText>
        </Panel>
        {/* A small green square at the row's right end, which flips the room to the companion's details. */}
        <View style={styles.infoSlot} pointerEvents="box-none">
          {onInfo && (
            <GameButton variant="green" tutorialId="companion-info" onPress={onInfo} style={styles.info} textStyle={styles.infoText} accessibilityLabel={infoOpen ? t("정보 닫기", "Close info") : t("정보 보기", "Show info")}>
              {infoOpen ? "×" : "i"}
            </GameButton>
          )}
        </View>
      </View>
      {withBar && (
        <View ref={tutorialRef("companion-shard")} style={[styles.row, { top: barTop }]} pointerEvents="box-none">
          <CompanionShardRow tag={tag} onUpgrade={onUpgrade} />
        </View>
      )}
    </>
  );
}

// The upgrade button.
export function CompanionUpgradeButton({ tag, onUpgrade, compact = false }: { tag: CompanionTag; onUpgrade: () => void; compact?: boolean }) {
  return (
    <GameButton variant={tag.canUpgrade ? "green" : "gray"} disabled={!tag.canUpgrade} onPress={onUpgrade} style={[styles.upgrade, compact && styles.upgradeCompact]} accessibilityLabel={t(`${tag.name} 승급`, `Upgrade ${tag.name}`)}>
      <Text style={[styles.upgradeText, { color: tag.canUpgrade ? "#fff4d6" : "#4f463c" }]}>{t("승급", "Upgrade")}</Text>
    </GameButton>
  );
}

// The shard badge (its colour shows the tier) with the level under it, the bar of shards
// toward the next level, and the upgrade button. On the floor of the room by default; inside
// the info panel (`onPanel`) the level is dark ink since it sits on cream instead.
export function CompanionShardRow({ tag, onUpgrade, onPanel = false }: { tag: CompanionTag; onUpgrade?: () => void; onPanel?: boolean }) {
  return (
    <View style={styles.growth}>
      {/* The level hangs under the icon without adding to the row's height, so the bar stays centred on the icon. */}
      <View style={styles.badge}>
        <Image source={shardImageForLevel(tag.level)} style={styles.icon} />
        <Text style={[styles.level, onPanel && styles.levelOnPanel]}>{tag.levelLabel}</Text>
      </View>
      <View style={styles.bar}>
        <ProgressBar progress={tag.progress} fill={tag.fill} height={18} label={tag.barLabel} />
      </View>
      {onUpgrade && !tag.maxed && <CompanionUpgradeButton tag={tag} onUpgrade={onUpgrade} />}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  plate: { minWidth: 112, minHeight: 46, paddingHorizontal: 34, paddingVertical: 4, alignItems: "center", justifyContent: "center" },
  name: { fontSize: 18, fontWeight: "900", fontFamily: fonts.bold, color: "#6b3a12", textAlign: "center" },
  growth: { flexDirection: "row", alignItems: "center", gap: 6 },
  icon: { width: 34, height: 33, resizeMode: "contain" },
  badge: { width: 40, height: 33, alignItems: "center" },
  plateRow: { position: "absolute", left: 0, right: 0, flexDirection: "row", alignItems: "center", justifyContent: "center" },
  // Two equal slots keep the plaque centred; the button sits at the right end of the row.
  leftSlot: { flex: 1 },
  infoSlot: { flex: 1, alignItems: "flex-end" },
  // The right margin sits on the button, not the slot: padding on a flex slot would make it wider than its twin and push the plaque off centre.
  info: { width: 36, height: 36, minWidth: 36, minHeight: 36, paddingHorizontal: 0, marginRight: 16 },
  infoText: { fontSize: 18, fontWeight: "900" },
  bar: { width: 150 },
  upgrade: { minWidth: 60, minHeight: 40 },
  // Bar-height version, for sitting right beside a progress bar.
  upgradeCompact: { minWidth: 52, minHeight: 30, paddingTop: 3, paddingBottom: 5, paddingHorizontal: 8 },
  upgradeText: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, textAlign: "center" },
  levelOnPanel: { color: "#6b3a12", textShadowRadius: 0 },
  level: { position: "absolute", top: 31, left: -10, right: -10, textAlign: "center", fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: "#fff4d6", textShadowColor: "#5a2f0e", textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } },
});
