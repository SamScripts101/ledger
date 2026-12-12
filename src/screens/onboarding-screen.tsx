import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { parseAmount } from '@/lib/logic';
import { useStore } from '@/lib/store';
import { colors, fonts } from '@/lib/theme';

const EMAIL_RE = /.+@.+\..+/;
const STEPS = 4;

/** First-run questions for a new user: privacy, how it works, starting balance, optional email. */
export function OnboardingScreen() {
  const { completeOnboarding } = useStore();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [budget, setBudget] = useState('');
  const [email, setEmail] = useState('');

  const budgetValue = parseAmount(budget);
  const budgetOk = budgetValue != null && budgetValue >= 0;
  const emailOk = email.trim() === '' || EMAIL_RE.test(email.trim());

  function next() {
    if (step === 2 && !budgetOk) return;
    if (step < STEPS - 1) setStep(step + 1);
    else finish(email);
  }

  function finish(withEmail: string) {
    if (withEmail.trim() && !EMAIL_RE.test(withEmail.trim())) return;
    completeOnboarding(budgetValue ?? 0, withEmail);
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 14 }]}>
      <View style={styles.dots}>
        {Array.from({ length: STEPS }, (_, i) => (
          <View key={i} style={[styles.dot, i <= step && styles.dotOn]} />
        ))}
      </View>

      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent}>
        {step === 0 && (
          <>
            <Text style={styles.kicker}>Welcome</Text>
            <Text style={styles.title}>Ledger keeps track of what you spend each month.</Text>
            <View style={styles.privacyCard}>
              <View style={styles.privacyIcon}>
                <Feather name="lock" size={18} color={colors.inkOnDark} />
              </View>
              <Text style={styles.privacyTitle}>Your data stays on this phone</Text>
              <Text style={styles.privacyBody}>
                There is no account and no server. Everything you enter is saved only on this device. Nobody else can
                see your entries, including the person who made this app.
              </Text>
              <Text style={styles.privacyFoot}>
                Because nothing is stored online, deleting the app deletes your entries. Export a copy now and then
                from the Share tab.
              </Text>
            </View>
          </>
        )}

        {step === 1 && (
          <>
            <Text style={styles.kicker}>How it works</Text>
            <Text style={styles.title}>Four things to know.</Text>
            <HowRow
              icon="target"
              title="Each month starts with a balance"
              body="You choose the starting amount. What's left updates as you add entries."
            />
            <HowRow
              icon="plus-circle"
              title="Add what you spend"
              body="Type an amount and a description. To add money coming in, like a paycheck, put a minus sign first: -1850."
            />
            <HowRow
              icon="flag"
              title="Flag follow-ups"
              body="Tap the flag on anything to deal with later, like a reimbursement. Follow-ups stay out of your totals and can be hidden."
            />
            <HowRow
              icon="edit-2"
              title="Edit, export and email"
              body="Tap an entry to change it. The Share tab exports a spreadsheet or emails a summary."
            />
          </>
        )}

        {step === 2 && (
          <>
            <Text style={styles.kicker}>Your budget</Text>
            <Text style={styles.title}>How much do you start each month with?</Text>
            <Text style={styles.lead}>This is your starting balance. You can change it anytime in Settings.</Text>
            <View style={styles.bigFieldRow}>
              <Text style={styles.bigFieldPrefix}>$</Text>
              <TextInput
                value={budget}
                onChangeText={(t) => setBudget(t.replace(/[^\d.]/g, ''))}
                onSubmitEditing={next}
                placeholder="0"
                placeholderTextColor={colors.muted28}
                inputMode="decimal"
                autoFocus
                style={styles.bigField}
              />
            </View>
          </>
        )}

        {step === 3 && (
          <>
            <Text style={styles.kicker}>Optional</Text>
            <Text style={styles.title}>Want summaries emailed to you?</Text>
            <Text style={styles.lead}>
              Save your email to get a one-tap "Email me" button on the Share tab. It is saved only on this phone and
              never sent anywhere except to you, when you choose to.
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              onSubmitEditing={next}
              placeholder="name@email.com"
              placeholderTextColor={colors.muted28}
              inputMode="email"
              autoCapitalize="none"
              style={[styles.emailField, !emailOk && styles.emailFieldBad]}
            />
            {!emailOk && <Text style={styles.error}>That email doesn't look complete.</Text>}
          </>
        )}
      </ScrollView>

      <View style={styles.footer}>
        {step > 0 ? (
          <Pressable onPress={() => setStep(step - 1)} style={styles.backBtn} accessibilityLabel="Back">
            <Feather name="chevron-left" size={18} color={colors.ink} />
          </Pressable>
        ) : (
          <View style={styles.backSpacer} />
        )}
        {step === 3 && (
          <Pressable onPress={() => finish('')} style={styles.skipBtn}>
            <Text style={styles.skipLabel}>Skip</Text>
          </Pressable>
        )}
        <Pressable
          onPress={next}
          disabled={(step === 2 && !budgetOk) || (step === 3 && !emailOk)}
          style={[styles.nextBtn, ((step === 2 && !budgetOk) || (step === 3 && !emailOk)) && styles.nextBtnOff]}>
          <Text style={styles.nextLabel}>{step === 0 ? 'Get started' : step === 3 ? 'Start using Ledger' : 'Next'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

function HowRow({ icon, title, body }: { icon: string; title: string; body: string }) {
  return (
    <View style={styles.howRow}>
      <View style={styles.howIcon}>
        <Feather name={icon as any} size={16} color={colors.ink} />
      </View>
      <View style={styles.howText}>
        <Text style={styles.howTitle}>{title}</Text>
        <Text style={styles.howBody}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.page,
    paddingHorizontal: 24,
  },
  dots: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  dot: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: colors.fill,
  },
  dotOn: {
    backgroundColor: colors.ink,
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    paddingTop: 28,
    paddingBottom: 20,
  },
  kicker: {
    fontFamily: fonts.mono400,
    fontSize: 11,
    color: colors.muted45,
    marginBottom: 8,
  },
  title: {
    fontFamily: fonts.sans600,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.4,
    color: colors.ink,
  },
  lead: {
    marginTop: 10,
    fontFamily: fonts.sans400,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted60,
  },
  privacyCard: {
    marginTop: 26,
    padding: 18,
    borderRadius: 16,
    backgroundColor: colors.ink,
  },
  privacyIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(247,245,240,.12)',
    marginBottom: 12,
  },
  privacyTitle: {
    fontFamily: fonts.sans600,
    fontSize: 17,
    color: colors.inkOnDark,
  },
  privacyBody: {
    marginTop: 6,
    fontFamily: fonts.sans400,
    fontSize: 14.5,
    lineHeight: 21,
    color: 'rgba(247,245,240,.82)',
  },
  privacyFoot: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(247,245,240,.14)',
    fontFamily: fonts.sans400,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.onDarkMuted,
  },
  howRow: {
    flexDirection: 'row',
    gap: 14,
    marginTop: 20,
  },
  howIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  howText: {
    flex: 1,
  },
  howTitle: {
    fontFamily: fonts.sans600,
    fontSize: 15,
    color: colors.ink,
  },
  howBody: {
    marginTop: 3,
    fontFamily: fonts.sans400,
    fontSize: 13.5,
    lineHeight: 19.5,
    color: colors.muted60,
  },
  bigFieldRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 28,
    paddingBottom: 8,
    borderBottomWidth: 2,
    borderBottomColor: colors.ink,
  },
  bigFieldPrefix: {
    fontFamily: fonts.mono500,
    fontSize: 34,
    color: colors.muted40,
    marginRight: 6,
  },
  bigField: {
    flex: 1,
    fontFamily: fonts.mono500,
    fontSize: 34,
    color: colors.ink,
    padding: 0,
  },
  emailField: {
    marginTop: 24,
    height: 50,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 16,
    fontFamily: fonts.sans400,
    color: colors.ink,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.fieldBorder,
  },
  emailFieldBad: {
    borderColor: colors.red,
  },
  error: {
    marginTop: 6,
    fontSize: 12.5,
    color: colors.red,
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backBtn: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.fill,
  },
  backSpacer: {
    width: 0,
  },
  skipBtn: {
    height: 50,
    paddingHorizontal: 18,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipLabel: {
    fontFamily: fonts.sans500,
    fontSize: 15,
    color: colors.muted55,
  },
  nextBtn: {
    flex: 1,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.ink,
  },
  nextBtnOff: {
    opacity: 0.35,
  },
  nextLabel: {
    fontFamily: fonts.sans600,
    fontSize: 15.5,
    color: colors.inkOnDark,
  },
});
