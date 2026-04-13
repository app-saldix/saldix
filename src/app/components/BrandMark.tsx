import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from "react-native-svg";

import { AppUI } from "../constants/ui";

type BrandMarkProps = {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
  light?: boolean;
};

export function BrandMark({
  size = 40,
  showWordmark = false,
  subtitle,
  light = false,
}: BrandMarkProps) {
  const titleColor = light ? "#FFF8EE" : AppUI.color.text;
  const subtitleColor = light ? "rgba(255, 248, 238, 0.74)" : AppUI.color.textMuted;

  return (
    <View style={styles.row}>
      <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
        <Defs>
          <LinearGradient id="fc-bg" x1="10" y1="6" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor="#214F59" />
            <Stop offset="1" stopColor="#102C33" />
          </LinearGradient>
        </Defs>

        <Rect x="4" y="4" width="56" height="56" rx="18" fill="url(#fc-bg)" />
        <Circle cx="45" cy="19" r="5" fill="#E0A458" />
        <Rect x="18" y="36" width="7" height="11" rx="3.5" fill="#FFF4E5" />
        <Rect x="29" y="29" width="7" height="18" rx="3.5" fill="#FFF4E5" />
        <Rect x="40" y="22" width="7" height="25" rx="3.5" fill="#FFF4E5" />
        <Path
          d="M18 42C23.5 38.2 29 33.7 35.4 28.3C38.2 26 41 24 43.8 22.2"
          stroke="#E0A458"
          strokeWidth="4.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>

      {showWordmark ? (
        <View style={styles.textWrap}>
          <Text style={[styles.title, { color: titleColor }]}>Saldix</Text>
          {!!subtitle ? <Text style={[styles.subtitle, { color: subtitleColor }]}>{subtitle}</Text> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  textWrap: {
    justifyContent: "center",
  },
  title: {
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: 0.3,
  },
  subtitle: {
    marginTop: 1,
    fontSize: 11,
    fontWeight: "500",
  },
});

