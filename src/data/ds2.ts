/**
 * DS2 Insight Agent (github.com/WiseAndrei4/DS2Hackathon): the forecast results table and findings of WRITEUP.md.
 * Each model is XGBoost, one per feed and horizon, trained on the older 80% of the history and scored on the newest
 * 20%, against "nothing changes". Errors are in the feed's own unit, as WRITEUP.md reports them.
 */
export type Ds2Feed = {
  id: string;
  city: 'murska' | 'cluj';
  name: string;
  unit: string;
  history: string;
  rows: { h: string; model: number; still: number; verdict: string }[];
};

export const ds2Feeds: Ds2Feed[] = [
  {
    id: 'traffic', city: 'murska', name: 'Traffic per counter', unit: 'vehicles/h',
    history: '~30,000 hourly counts, Dec 2025 to Nov 2026',
    rows: [
      { h: '1 h', model: 6.5, still: 9.0, verdict: '28% better' },
      { h: '3 h', model: 9.0, still: 18.6, verdict: '52% better' },
      { h: '6 h', model: 8.8, still: 29.8, verdict: '70% better' },
    ],
  },
  {
    id: 'pm10', city: 'murska', name: 'PM10 per air station', unit: 'µg/m³',
    history: '~22,000 hourly readings, Aug to Dec 2026',
    rows: [
      { h: '1 h', model: 8.4, still: 7.5, verdict: 'no better' },
      { h: '3 h', model: 10.9, still: 10.8, verdict: 'no better' },
      { h: '6 h', model: 13.7, still: 13.7, verdict: 'no better' },
    ],
  },
  {
    id: 'parking', city: 'cluj', name: 'Free spaces per car park', unit: 'spaces',
    history: '~3 hours of 5-minute snapshots',
    rows: [
      { h: '15 min', model: 2.9, still: 3.8, verdict: '24% better' },
      { h: '30 min', model: 5.7, still: 4.6, verdict: '25% worse' },
      { h: '60 min', model: 9.9, still: 9.2, verdict: '8% worse' },
    ],
  },
  {
    id: 'bus', city: 'cluj', name: 'Bus speed per area', unit: 'km/h',
    history: '~3 hours of 5-minute snapshots',
    rows: [
      { h: '15 min', model: 8.8, still: 9.3, verdict: '5% better' },
      { h: '30 min', model: 8.5, still: 8.8, verdict: '3% better' },
      { h: '60 min', model: 9.4, still: 8.5, verdict: '10% worse' },
    ],
  },
];

export const ds2Notes = {
  murska:
    'A year of history teaches the traffic model the daily rhythm, while "nothing changes" gets worse the further ahead it guesses. PM10 does not rise with traffic (12 µg/m³ in the busiest quarter of traffic hours, 15 in the quietest; r = −0.15) and peaks around 22:00: home heating and still night air, which no feed carries, so that model does not beat "no change" yet.',
  cluj:
    'Trained on the 3 hours recorded during the hackathon. At 15 minutes the car-park model wins, mostly from cars entering and leaving in the last 5 to 15 minutes; further ahead, "nothing changes" is a strong rival over midday. The bike model is left out: almost no bikes moved in the test window.',
};
