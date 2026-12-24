import { Feather } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { fmt } from '@/lib/logic';
import { colors, fonts } from '@/lib/theme';

export interface FlashInfo {
  /** Changes for every new save, so the card restarts. */
  key: number;
  kind: 'paid' | 'received';
  amount: string;
  /** The plain number, for the count-up. */
  value: number;
  currency: string;
  note?: string;
  pay?: string;
  /** "Dec 3" when the entry isn't dated today. */
  when?: string;
  followUp?: boolean;
  /** Budget name when there is more than one. */
  budget?: string;
}

const SHOW_MS = 3000;
const PAID = { band: '#a24b3c', soft: '#f6e4de', text: '#7d3326', icon: 'arrow-up-right' as const, stamp: 'PAID' };
const RECEIVED = { band: '#4f7a4a', soft: '#e3ecdc', text: '#3a5c36', icon: 'arrow-down-left' as const, stamp: 'RECEIVED' };
const HELD = { color: '#b9741c', stamp: 'HELD' };

// The burst: coffee beans fly out when you pay; coins and sparkles when money comes in.
// They spread from the icon across the card (right and down), so the card's edges don't cut them off.
const PARTICLES = Array.from({ length: 14 }, (_, i) => {
  const angle = -Math.PI * 0.12 + (i / 13) * Math.PI * 0.62 + (i % 2 ? 0.06 : -0.06);
  const dist = 90 + ((i * 37) % 6) * 22;
  return { i, dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist + 14, spin: (i % 2 ? 1 : -1) * (200 + i * 30) };
});

/**
 * A short, color-coded summary after an entry is saved:
 * "You paid $42.50 for Dinner using BofA card" or "You received $20.00 for Zelle with Checking".
 */
export function ConfirmFlash({ info, onUndo, onDone }: { info: FlashInfo; onUndo: () => void; onDone: () => void }) {
  const appear = useRef(new Animated.Value(0)).current;
  const countdown = useRef(new Animated.Value(1)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const stamp = useRef(new Animated.Value(0)).current;
  const count = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(info.amount);
  const [motion, setMotion] = useState(true);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const tone = info.kind === 'paid' ? PAID : RECEIVED;

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timers: ReturnType<typeof setTimeout>[] = [];
    appear.setValue(0);
    countdown.setValue(1);
    burst.setValue(0);
    stamp.setValue(0);
    count.setValue(0);
    const sub = count.addListener(({ value }) => setShown(fmt(info.value * value, info.currency)));
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          setMotion(false);
          appear.setValue(1);
          stamp.setValue(1);
          count.setValue(1);
          setShown(info.amount);
          countdown.setValue(0);
          timer = setTimeout(() => doneRef.current(), SHOW_MS);
          return;
        }
        setMotion(true);
        // A tiny buzz where the phone supports it.
        if (Platform.OS === 'web') {
          try {
            (navigator as Navigator & { vibrate?: (p: number | number[]) => boolean }).vibrate?.([12, 40, 18]);
          } catch {}
        }
        Animated.timing(appear, { toValue: 1, duration: 220, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }).start();
        Animated.timing(count, { toValue: 1, duration: 520, easing: Easing.out(Easing.ease), useNativeDriver: false }).start(() => {
          if (!cancelled) setShown(info.amount);
        });
        timers.push(
          setTimeout(() => {
            if (!cancelled) Animated.timing(burst, { toValue: 1, duration: 1100, easing: Easing.out(Easing.ease), useNativeDriver: true }).start();
          }, 120),
          setTimeout(() => {
            if (!cancelled) Animated.timing(stamp, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2.2)), useNativeDriver: true }).start();
          }, 420),
        );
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
      timers.forEach(clearTimeout);
      count.removeListener(sub);
      [appear, countdown, burst, stamp, count].forEach((v) => v.stopAnimation());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info.key]);

  const scale = appear.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });
  const iconScale = appear.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0.4, 1.25, 1] });
  const stampScale = stamp.interpolate({ inputRange: [0, 1], outputRange: [2.2, 1] });
  const stampOpacity = stamp.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] });
  const stampTone = info.followUp ? HELD : { color: tone.band, stamp: tone.stamp };
  const width = countdown.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });
  const joiner = info.kind === 'paid' ? 'using' : 'with';
  const spoken = `You ${info.kind === 'paid' ? 'paid' : 'received'} ${info.amount}${info.note ? ` for ${info.note}` : ''}${info.pay ? ` ${joiner} ${info.pay}` : ''}`;

  return (
    <Pressable onPress={onDone} style={styles.scrim} accessibilityLabel={`${spoken}. Tap to close.`}>
      <Animated.View style={[styles.card, { opacity: appear, transform: [{ scale }] }]} accessibilityLiveRegion="polite">
        <View style={[styles.band, { backgroundColor: tone.band }]}>
          <Animated.View style={[styles.iconCircle, { transform: [{ scale: iconScale }] }]}>
            <Feather name={tone.icon} size={18} color={tone.band} />
          </Animated.View>
          <Text style={styles.bandText}>{info.kind === 'paid' ? 'You paid' : 'You received'}</Text>
          {info.budget ? <Text style={styles.bandBudget}>{info.budget}</Text> : null}
        </View>
        {motion && (
          <View pointerEvents="none" style={styles.burstOrigin}>
            {PARTICLES.map((p) => {
              const translateX = burst.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] });
              const translateY = burst.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, p.dy * 0.35, p.dy] });
              const opacity = burst.interpolate({ inputRange: [0, 0.08, 0.75, 1], outputRange: [0, 1, 1, 0] });
              const rotate = burst.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin}deg`] });
              const look =
                info.kind === 'paid'
                  ? styles.bean
                  : p.i % 3 === 0
                    ? styles.sparkle
                    : styles.coin;
              return (
                <Animated.View key={p.i} style={[styles.particle, look, { opacity, transform: [{ translateX }, { translateY }, { rotate }] }]}>
                  {info.kind === 'paid' ? <View style={styles.beanLine} /> : null}
                </Animated.View>
              );
            })}
          </View>
        )}
        <View style={styles.body}>
          <Text style={[styles.amount, { color: tone.text }]}>{shown}</Text>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.stamp,
              { borderColor: stampTone.color, opacity: stampOpacity, transform: [{ rotate: '-12deg' }, { scale: stampScale }] },
            ]}>
            <Text style={[styles.stampText, { color: stampTone.color }]}>{stampTone.stamp}</Text>
          </Animated.View>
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
  burstOrigin: {
    position: 'absolute',
    left: 31,
    top: 27,
    width: 0,
    height: 0,
    zIndex: 3,
  },
  particle: {
    position: 'absolute',
  },
  bean: {
    width: 11,
    height: 15,
    borderRadius: 7,
    marginLeft: -5,
    marginTop: -7,
    backgroundColor: '#6b4428',
    alignItems: 'center',
    justifyContent: 'center',
  },
  beanLine: {
    width: 1.5,
    height: 9,
    borderRadius: 1,
    backgroundColor: '#c99a6b',
  },
  coin: {
    width: 13,
    height: 13,
    borderRadius: 7,
    marginLeft: -6,
    marginTop: -6,
    backgroundColor: '#e3b04b',
    borderWidth: 1.5,
    borderColor: '#b9822a',
  },
  sparkle: {
    width: 9,
    height: 9,
    marginLeft: -4,
    marginTop: -4,
    borderRadius: 2,
    backgroundColor: '#7fa86f',
  },
  stamp: {
    position: 'absolute',
    right: 16,
    top: 18,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderWidth: 2.5,
    borderRadius: 6,
  },
  stampText: {
    fontFamily: fonts.mono500,
    fontSize: 14,
    letterSpacing: 2,
  },
  body: {
    position: 'relative',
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
