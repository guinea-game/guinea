import { StyleSheet, View } from "react-native";
import { Text } from "../components/GameText";
import { colors, fonts } from "../theme";
import { kit } from "../assets";
import { Panel } from "../components/NineSlice";
import { PageHeading } from "../components/PageHeading";
import { t } from "../i18n";

// 사업자 정보: required disclosure for an app that sells anything (IAP gem packs, 광고 제거) —
// trade name, representative, business registration number, registered address, line of
// business. Deliberately leaves out the registration certificate's date of birth: that's not
// a field any 사업자 정보 notice customarily discloses, and there's no requirement to.
const FIELDS: { label: string; labelEn: string; value: string }[] = [
  { label: "상호", labelEn: "Trade Name", value: "삼이이" },
  { label: "대표자", labelEn: "Representative", value: "김성일" },
  { label: "사업자등록번호", labelEn: "Business Registration No.", value: "621-29-02067" },
  { label: "사업장 소재지", labelEn: "Business Address", value: "전남광주통합특별시 북구 천지인로 59-1, 101동 109호 (오치동, 공간아파트)" },
  { label: "업태 / 종목", labelEn: "Type / Line of Business", value: "정보통신업 / 모바일 게임 소프트웨어 개발 및 공급업" },
];

export function BusinessInfoScreen() {
  return (
    <View style={styles.page}>
      <PageHeading kicker="BUSINESS" title={t("사업자 정보", "Business Information")} description={t("전자상거래 등에서의 소비자보호에 관한 법률에 따른 표시.", "Disclosed under Korea's Act on Consumer Protection in Electronic Commerce.")} />
      <Panel slice={kit.panel} style={styles.card}>
        {FIELDS.map((field) => (
          <View key={field.label} style={styles.row}>
            <Text style={styles.label}>{t(field.label, field.labelEn)}</Text>
            <Text style={styles.value}>{field.value}</Text>
          </View>
        ))}
      </Panel>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { backgroundColor: colors.page, paddingHorizontal: 16, paddingTop: 20, paddingBottom: 25 },
  card: { paddingHorizontal: 18, paddingTop: 16, paddingBottom: 16, gap: 12 },
  row: { gap: 2 },
  label: { fontSize: 12, fontWeight: "900", fontFamily: fonts.bold, color: colors.green, letterSpacing: 1 },
  value: { fontFamily: fonts.light, letterSpacing: -0.36, fontSize: 14, lineHeight: 19, color: colors.ink },
});
