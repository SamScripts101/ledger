import { Feather } from '@expo/vector-icons';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from '@/lib/theme';

export interface FlashInfo {
  /** Changes for every new save, so the card restarts. */
  key: number;
  kind: 'paid' | 'received';
  amount: string;
  note?: string;
  pay?: string;
  /** "Dec 3" when the entry isn't dated today. */
  when?: string;
  followUp?: boolean;
  /** Budget name when there is more than one. */
  budget?: string;
}

const SHOW_MS = 3000;
const PAID = { band: '#a24b3c', soft: '#f6e4de', text: '#7d3326', icon: 'arrow-up-right' as const };
const RECEIVED = { band: '#3f7a5a', soft: '#e1efe6', text: '#2c5c42', icon: 'arrow-down-left' as const };

/**
 * A short, color-coded summary after an entry is saved:
 * "You paid $42.50 for Dinner using BofA card" or "You received $20.00 for Zelle with Checking".
 */
export function ConfirmFlash({ info, onUndo, onDone }: { info: FlashInfo; onUndo: () => void; onDone: () => void }) {
  const appear = useRef(new Animated.Value(0)).current;
  const countdown = useRef(new Animated.Value(1)).current;
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const tone = info.kind === 'paid' ? PAID : RECEIVED;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    appear.setValue(0);
    countdown.setValue(1);
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          appear.setValue(1);
          countdown.setValue(0);
          timer = setTimeout(() => doneRef.current(), SHOW_MS);
          return;
        }
        Animated.timing(appear, { toValue: 1, duration: 200, easing: Easing.out(Easing.back(1.4)), useNativeDriver: true }).start();
        Animated.timing(countdown, { toValue: 0, duration: SHOW_MS, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
          if (!finished || cancelled) return;
          Animated.timing(appear, { toValue: 0, duration: 160, useNativeDriver: true }).start(() => {
            if (!cancelled) doneRef.current();
          });
        });
      });
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      appear.stopAnimation();
      countdown.stopAnimation();
    };
  }, [info.key, appear, countdown]);

  const scale = appear.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const width = countdown.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const joiner = info.kind === 'paid' ? 'using' : 'with';
  const spoken = `You ${info.kind === 'paid' ? 'paid' : 'received'} ${info.amount}${info.note ? ` for ${info.note}` : ''}${info.pay ? ` ${joiner} ${info.pay}` : ''}`;

  return (
    <Pressable onPress={onDone} style={styles.scrim} accessibilityLabel={`${spoken}. Tap to close.`}>
      <Animated.View style={[styles.card, { opacity: appear, transform: [{ scale }] }]} accessibilityLiveRegion="polite">
        <View style={[styles.band, { backgroundColor: tone.band }]}>
          <View style={styles.iconCircle}>
            <Feather name={tone.icon} size={18} color={tone.band} />
          </View>
          <Text style={styles.bandText}>{info.kind === 'paid' ? 'You paid' : 'You received'}</Text>
          {info.budget ? <Text style={styles.bandBudget}>{info.budget}</Text> : null}
        </View>
        <View style={styles.body}>
          <Text style={[styles.amount, { color: tone.text }]}>{info.amount}</Text>
          {info.note ? (
            <Text style={styles.line}>
              <Text style={styles.muted}>for </Text>
              {info.note}
            </Text>
          ) : null}
          {info.pay ? (
            <Text style={styles.line}>
              <Text style={styles.muted}>{joiner} </Text>
              {info.pay}
            </Text>
          ) : null}
          {info.when ? <Text style={styles.when}>{info.when}</Text> : null}
          {info.followUp ? (
            <View style={styles.followUp}>
              <Text style={styles.followUpText}>⚑ Held for follow-up · not in your balance</Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.track, { backgroundColor: tone.soft }]}>
          <Animated.View style={[styles.bar, { width, backgroundColor: tone.band }]} />
        </View>
        <View style={styles.actions}>
          <Pressable onPress={onUndo} style={styles.undo} accessibilityLabel="Undo this entry">
            <Feather name="rotate-ccw" size={14} color={colors.ink} />
            <Text style={styles.undoText}>Undo</Text>
          </Pressable>
          <Pressable onPress={onDone} style={[styles.ok, { backgroundColor: tone.band }]}>
            <Text style={styles.okText}>Looks right</Text>
          </Pressable>
        </View>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scrim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    backgroundColor: 'rgba(28,26,23,0.28)',
  },
  card: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: colors.white,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  band: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  iconCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  bandText: {
    flex: 1,
    fontFamily: fonts.sans600,
    fontSize: 15,
    color: '#ffffff',
  },
  bandBudget: {
    fontFamily: fonts.mono400,
    fontSize: 11,
    color: 'rgba(255,255,255,0.85)',
  },
  body: {
    paddingTop: 16,
    paddingHorizontal: 18,
    paddingBottom: 14,
    gap: 4,
  },
  amount: {
    fontFamily: fonts.mono500,
    fontSize: 34,
    letterSpacing: -0.8,
    marginBottom: 4,
  },
  line: {
    fontFamily: fonts.sans500,
    fontSize: 16,
    lineHeight: 22,
    color: colors.ink,
  },
  muted: {
    fontFamily: fonts.sans400,
    color: colors.muted55,
  },
  when: {
    marginTop: 2,
    fontFamily: fonts.mono400,
    fontSize: 11,
    color: colors.muted45,
  },
  followUp: {
    marginTop: 8,
    alignSelf: 'flex-start',
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: 7,
    backgroundColor: '#fbe9cc',
  },
  followUpText: {
    fontSize: 12,
    fontFamily: fonts.sans500,
    color: '#8a5a12',
  },
  track: {
    height: 3,
  },
  bar: {
    height: 3,
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
  },
  undo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: colors.fill,
  },
  undoText: {
    fontFamily: fonts.sans600,
    fontSize: 14,
    color: colors.ink,
  },
  ok: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  okText: {
    fontFamily: fonts.sans600,
    fontSize: 14,
    color: '#ffffff',
  },
});
