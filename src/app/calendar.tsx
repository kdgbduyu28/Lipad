import { router, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Announce, Bar, Button, Card, Empty, H, Icon, Loading, P, Page, Row, SampleBadge } from '../components/ui';
import { t } from '../i18n';
import { fetchCalendar } from '../lib/api';
import { day, monthLabel, nextMonths, peso, todayPH } from '../lib/format';
import { fromParams, resultsHref } from '../lib/nav';
import { cityName, place } from '../lib/places';
import type { CalendarResponse } from '../lib/types';
import { useHydrated } from '../lib/useHydrated';
import { C, themed } from '../theme';

const WEEK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function PriceCalendar() {
  const params = useLocalSearchParams();
  const hydrated = useHydrated();
  const { from, to, pax, directOnly } = fromParams(hydrated ? params : {});
  const known = !!place(from) && !!place(to) && from !== to;
  const months = nextMonths(12);
  const [picked, setMonth] = useState<string | null>(null);
  const month = picked ?? (hydrated ? months.find((m) => m === params.month) : undefined) ?? months[0];
  const [data, setData] = useState<CalendarResponse | null>(null);
  const idx = months.indexOf(month);
  const today = todayPH();

  useEffect(() => {
    if (!known) return;
    let live = true;
    setData(null);
    fetchCalendar(from, to, month, directOnly).then((d) => live && setData(d));
    return () => {
      live = false;
    };
  }, [known, from, to, month, directOnly]);

  const prices = new Map((data?.days ?? []).map((d) => [d.date, d.price]));
  const values = [...prices.values()];
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const best = [...prices].find(([, v]) => v === lo)?.[0] ?? '';
  const tone = (v: number) => {
    if (!values.length || hi === lo) return C.goodSoft;
    const r = (v - lo) / (hi - lo);
    return r < 0.34 ? C.goodSoft : r < 0.67 ? C.warnSoft : C.accentSoft;
  };

  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const n = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  const title = `${cityName(from)} → ${cityName(to)}`;

  return (
    <Page
      header={
        <>
          <Head>
            <title>{`${t('Price calendar')}: ${title} · Lipad`}</title>
          </Head>
          <Bar title={t('Price calendar')} subtitle={title} onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        </>
      }
    >
      {hydrated && !known ? (
        <Empty icon="alert-circle-outline" title={t('We do not know this route.')} action={<Button label={t('Search flights')} onPress={() => router.replace('/')} />} />
      ) : (
        <>
          <Row style={{ justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" onPress={() => setMonth(months[idx - 1])} disabled={idx <= 0} hitSlop={10} accessibilityLabel={t('Previous month')}>
              <Icon name="chevron-back" color={idx <= 0 ? C.line : C.primary} />
            </Pressable>
            <H style={s.month}>{hydrated ? monthLabel(month) : ' '}</H>
            <Pressable accessibilityRole="button" onPress={() => setMonth(months[idx + 1])} disabled={idx >= months.length - 1} hitSlop={10} accessibilityLabel={t('Next month')}>
              <Icon name="chevron-forward" color={idx >= months.length - 1 ? C.line : C.primary} />
            </Pressable>
          </Row>
          <Announce text={!hydrated ? '' : !data ? t('Finding fares…') : values.length ? `${monthLabel(month)}. ${t('Cheapest day: {date}, {price}.', { date: day(best), price: peso(lo) })}` : t('No recent prices for this month. Try the next one.')} />
          {data && <SampleBadge show={data.sample} />}
          <Card style={{ padding: 8, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
            <View style={s.row} aria-hidden>
              {WEEK.map((w) => (
                <Text key={w} style={s.week}>
                  {t(w)}
                </Text>
              ))}
            </View>
            {!data ? (
              <Loading />
            ) : (
              <View style={s.row}>
                {cells.map((d, i) => {
                  if (!d) return <View key={i} style={s.cell} />;
                  const v = prices.get(d);
                  const past = d < today;
                  return (
                    <Pressable
                      key={d}
                      disabled={past}
                      onPress={() => router.push(resultsHref({ from, to, depart: d, pax, directOnly }))}
                      style={[s.cell, v != null && !past && { backgroundColor: tone(v) }, v === lo && { borderWidth: 2, borderColor: C.good }]}
                      accessibilityRole="button"
                      accessibilityLabel={[day(d), v ? peso(v) : t('no data'), v != null && v === lo ? t('Cheapest') : '', v && data.sample ? t('sample price') : ''].filter(Boolean).join(', ')}
                    >
                      <Text style={[s.num, past && { color: C.line }]}>{Number(d.slice(8))}</Text>
                      {v != null && !past && <Text style={s.price}>{v >= 10000 ? `${(v / 1000).toFixed(0)}k` : `${(v / 1000).toFixed(1)}k`}</Text>}
                    </Pressable>
                  );
                })}
              </View>
            )}
          </Card>
          {data && values.length > 0 && (
            <P muted small>
              {t('Cheapest day: {date}, {price}. Green is cheaper, orange is pricier. One-way, one adult. Tap a day to see fares.', { date: day(best), price: peso(lo) })}
            </P>
          )}
          {data && !values.length && <P muted>{t('No recent prices for this month. Try the next one.')}</P>}
        </>
      )}
    </Page>
  );
}

const s = themed(() => ({
  month: { color: C.text, fontSize: 17, fontWeight: '700' },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  week: { width: "14.2857%" as const, textAlign: 'center', color: C.muted, fontSize: 12, fontWeight: '600', paddingVertical: 6 },
  cell: { width: "14.2857%" as const, aspectRatio: 0.95, alignItems: 'center', justifyContent: 'center', borderRadius: 12, gap: 2, borderWidth: 2, borderColor: C.card },
  num: { color: C.text, fontSize: 14, fontWeight: '600' },
  price: { color: C.text, fontSize: 11, fontWeight: '700' },
}));
