import React from 'react';
import { screen } from '@testing-library/react-native';
import { ConditionBlock, ConditionChecklistCard, ConditionMetricRow, conditionVerdictColor, type ConditionChecklistRow } from './index';
import { renderWithTheme, TEST_LIGHT_COLORS } from './testing';

const rows: ConditionChecklistRow[] = [
  { key: 'trend_up', label: 'Above 20- and 50-day averages', met: true, verdict: 'no_evidence', verdictLabel: 'No edge' },
  { key: 'margin_rising', label: 'Margin balance up most', met: false, verdict: 'edge', verdictLabel: 'Has edge' },
];
const labels = { met: 'Met', notMet: 'Not met' };

describe('ConditionChecklistCard', () => {
  it('shows the headline, date and one spoken row per condition', () => {
    renderWithTheme(<ConditionChecklistCard title="1 of 2 conditions met" asOf="2026-12-07" rows={rows} labels={labels} />);
    expect(screen.getByTestId('signal-board-count').props.children).toBe('1 of 2 conditions met');
    expect(screen.getByText('2026-12-07')).toBeTruthy();
    expect(screen.getByTestId('signal-board-cond-trend_up').props.accessibilityLabel).toBe('Above 20- and 50-day averages, Met, No edge');
    expect(screen.getByTestId('signal-board-cond-margin_rising').props.accessibilityLabel).toBe('Margin balance up most, Not met, Has edge');
    expect(screen.getByText('icon:checkmark-circle')).toBeTruthy();
    expect(screen.getByText('icon:ellipse-outline')).toBeTruthy();
  });

  it('colours the verdict tag without price colours: edge accent, reverse heading, the rest quiet', () => {
    const c = TEST_LIGHT_COLORS;
    expect(conditionVerdictColor('edge', c)).toBe(c.accent);
    expect(conditionVerdictColor('reverse', c)).toBe(c.textHeading);
    expect(conditionVerdictColor('weak', c)).toBe(c.text);
    for (const v of ['no_evidence', 'too_little_data', 'untested'] as const) expect(conditionVerdictColor(v, c)).toBe(c.textMuted);
    renderWithTheme(<ConditionChecklistCard title="t" rows={rows} labels={labels} />);
    expect(screen.getByText('Has edge').props.style).toEqual(expect.arrayContaining([{ color: c.accent }]));
    // The palette's positive / negative mean price up / down (swapped in Taiwan): never used here.
    const used = JSON.stringify(screen.toJSON());
    expect(used).not.toContain(c.positive);
    expect(used).not.toContain(c.negative);
  });

  it('renders the level, its note, the footnote and the disclaimer only when given', () => {
    const { rerenderWithTheme } = renderWithTheme(<ConditionChecklistCard title="t" rows={rows} labels={labels} />);
    expect(screen.queryByTestId('signal-board-invalidation')).toBeNull();
    rerenderWithTheme(
      <ConditionChecklistCard
        title="t" rows={rows} labels={labels} testID="tw-conditions"
        invalidation={{ label: 'Picture changes below', value: '960.5 (-3.9%)', note: 'Based on 2x daily range' }}
        footnote="Tags show the backtest." disclaimer="Not investment advice."
      />,
    );
    expect(screen.getByTestId('tw-conditions-invalidation')).toBeTruthy();
    expect(screen.getByText('960.5 (-3.9%)')).toBeTruthy();
    expect(screen.getByText('Based on 2x daily range')).toBeTruthy();
    expect(screen.getByText('Tags show the backtest.')).toBeTruthy();
    expect(screen.getByText('Not investment advice.')).toBeTruthy();
  });

  it('places app blocks above the list and hides an empty list', () => {
    renderWithTheme(
      <ConditionChecklistCard title="t" rows={[]} labels={labels}>
        <ConditionBlock testID="extras">
          <ConditionMetricRow items={[{ label: 'IV / RV', value: '36 / 28' }]} />
        </ConditionBlock>
      </ConditionChecklistCard>,
    );
    expect(screen.getByTestId('extras')).toBeTruthy();
    expect(screen.getByLabelText('IV / RV, 36 / 28')).toBeTruthy();
    expect(screen.queryByText('icon:checkmark-circle')).toBeNull();
  });

  it('adds a row hint to the text and to what is spoken', () => {
    renderWithTheme(
      <ConditionChecklistCard
        title="t" labels={labels}
        rows={[{ ...rows[1], met: true, hint: 'Lower 5-day return followed' }]}
      />,
    );
    expect(screen.getByText('Lower 5-day return followed')).toBeTruthy();
    expect(screen.getByTestId('signal-board-cond-margin_rising').props.accessibilityLabel)
      .toBe('Margin balance up most, Met, Has edge, Lower 5-day return followed');
  });

  it('shows market-wide conditions as their own titled group above the stock rows', () => {
    const { rerenderWithTheme } = renderWithTheme(
      <ConditionChecklistCard
        title="1 of 2 conditions met" rows={rows} labels={labels}
        market={{ title: 'Market', rows: [{ key: 'vix_backwardation', label: 'VIX above 3-month VIX', met: true, verdict: 'edge', verdictLabel: 'Has edge', hint: '20-day S&P 500 return; true 10 times' }] }}
      />,
    );
    expect(screen.getByTestId('signal-board-market')).toBeTruthy();
    expect(screen.getByText('Market')).toBeTruthy();
    expect(screen.getByTestId('signal-board-cond-vix_backwardation').props.accessibilityLabel)
      .toBe('VIX above 3-month VIX, Met, Has edge, 20-day S&P 500 return; true 10 times');
    // the headline still counts the stock's own conditions only
    expect(screen.getByTestId('signal-board-count').props.children).toBe('1 of 2 conditions met');
    rerenderWithTheme(<ConditionChecklistCard title="t" rows={rows} labels={labels} market={{ title: 'Market', rows: [] }} />);
    expect(screen.queryByTestId('signal-board-market')).toBeNull();
    expect(screen.queryByText('Market')).toBeNull();
  });

  it('renders nothing for an empty metric row', () => {
    renderWithTheme(<ConditionMetricRow items={[]} />);
    expect(screen.toJSON()).toBeNull();
  });

  it('draws a held adverse condition with a neutral mark and its label, never the check', () => {
    const adverseRows: ConditionChecklistRow[] = [
      { key: 'trend_up', label: 'Above 20- and 50-day averages', met: true, verdict: 'edge', verdictLabel: 'Has edge' },
      { key: 'margin_rising', label: 'Margin balance up most', met: false, adverse: true, verdict: 'edge', verdictLabel: 'Has edge' },
    ];
    const c = TEST_LIGHT_COLORS;
    renderWithTheme(
      <ConditionChecklistCard title="1 of 2 conditions met" rows={adverseRows} labels={{ ...labels, adverse: 'Adverse condition' }} />,
    );
    expect(screen.getByTestId('signal-board-cond-margin_rising').props.accessibilityLabel).toBe(
      'Margin balance up most, Adverse condition, Has edge',
    );
    expect(screen.getByTestId('signal-board-adverse-margin_rising').props.children).toBe('Adverse condition');
    expect(screen.getAllByText('icon:checkmark-circle')).toHaveLength(1); // trend_up only
    expect(screen.getByText('icon:alert-circle-outline')).toBeTruthy();
    const used = JSON.stringify(screen.toJSON());
    expect(used).not.toContain(c.positive);
    expect(used).not.toContain(c.negative);
  });

  it('without an adverse label an adverse row still never shows the check', () => {
    renderWithTheme(
      <ConditionChecklistCard
        title="t"
        rows={[{ key: 'margin_rising', label: 'Margin', met: false, adverse: true, verdict: 'edge', verdictLabel: 'Has edge' }]}
        labels={labels}
      />,
    );
    expect(screen.queryByText('icon:checkmark-circle')).toBeNull();
    expect(screen.getByTestId('signal-board-cond-margin_rising').props.accessibilityLabel).toBe('Margin, Not met, Has edge');
  });

  it('an adverse row never shows the check, even if a caller passes met: true', () => {
    renderWithTheme(
      <ConditionChecklistCard
        title="t"
        rows={[{ key: 'margin_rising', label: 'Margin', met: true, adverse: true, verdict: 'edge', verdictLabel: 'Has edge' }]}
        labels={{ ...labels, adverse: 'Adverse condition' }}
      />,
    );
    expect(screen.queryByText('icon:checkmark-circle')).toBeNull();
    expect(screen.getByText('icon:alert-circle-outline')).toBeTruthy();
    expect(screen.getByTestId('signal-board-cond-margin_rising').props.accessibilityLabel).toBe('Margin, Adverse condition, Has edge');
  });
});

