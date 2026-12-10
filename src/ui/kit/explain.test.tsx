import React, { useCallback } from 'react';
import { StyleSheet } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { createHintStore, type ExplainEvent, type GlossaryEntry } from '../../mobile/guide/explain';
import { memoryStorage } from '../../mobile/storage/memory-storage';
import { ExplainProvider, InfoButton, SectionHeader, SectionHint } from './index';
import { renderWithTheme } from './testing';

const GLOSSARY: Record<string, GlossaryEntry> = {
  ma20: { term: 'Monthly line', what: 'Average of 20 days', how: 'Above = strong month', note: 'Short-term, whipsaws' },
  partial: { what: 'x', how: '', note: 'y' },
};
const labels = { what: 'What', how: 'How to read', note: 'Note', close: 'Close', open: 'About {term}', dismiss: 'Don’t show again' };

function Provider({ enabled = true, children, onEvent, hints }: { enabled?: boolean; children: React.ReactNode; onEvent?: (e: ExplainEvent) => void; hints?: ReturnType<typeof createHintStore> }) {
  const lookup = useCallback((id: string) => GLOSSARY[id], []);
  return <ExplainProvider enabled={enabled} lookup={lookup} labels={labels} onEvent={onEvent} hints={hints}>{children}</ExplainProvider>;
}

describe('InfoButton', () => {
  it('opens the three lines once per tap, reports it once, and closes', () => {
    const events: ExplainEvent[] = [];
    renderWithTheme(<Provider onEvent={(e) => events.push(e)}><InfoButton term="ma20" source="dashboard" /></Provider>);
    const btn = screen.getByRole('button', { name: 'About Monthly line' });
    fireEvent.press(btn);
    fireEvent.press(btn); // double tap
    expect(screen.getByText('Monthly line')).toBeTruthy();
    for (const text of ['What', 'Average of 20 days', 'How to read', 'Above = strong month', 'Note', 'Short-term, whipsaws']) expect(screen.getByText(text)).toBeTruthy();
    expect(events).toEqual([{ type: 'explain_opened', term: 'ma20', source: 'dashboard' }]);
    fireEvent.press(screen.getByTestId('explain-close'));
    expect(screen.queryByTestId('explain-sheet')).toBeNull();
    fireEvent.press(btn);
    expect(events).toHaveLength(2);
  });

  it('has a 44 pt touch area', () => {
    renderWithTheme(<Provider><InfoButton term="ma20" /></Provider>);
    const btn = screen.getByTestId('info-ma20');
    const style = StyleSheet.flatten(btn.props.style);
    expect((style.width as number) + 2 * 10).toBeGreaterThanOrEqual(44);
    expect((style.height as number) + 2 * 10).toBeGreaterThanOrEqual(44);
  });

  it('renders nothing when off, outside a provider, or for a missing / incomplete term', () => {
    const a = renderWithTheme(<Provider enabled={false}><InfoButton term="ma20" /></Provider>);
    expect(a.toJSON()).toBeNull();
    a.unmount();
    const b = renderWithTheme(<InfoButton term="ma20" />);
    expect(b.toJSON()).toBeNull();
    b.unmount();
    const c = renderWithTheme(<Provider><InfoButton term="nope" /><InfoButton term="partial" /></Provider>);
    expect(c.toJSON()).toBeNull();
  });

  it('switching explanations off closes an open sheet', () => {
    const view = renderWithTheme(<Provider><InfoButton term="ma20" /></Provider>);
    fireEvent.press(screen.getByTestId('info-ma20'));
    expect(screen.getByTestId('explain-sheet')).toBeTruthy();
    view.rerenderWithTheme(<Provider enabled={false}><InfoButton term="ma20" /></Provider>);
    expect(screen.queryByTestId('explain-sheet')).toBeNull();
  });
});

describe('SectionHeader info', () => {
  const shape = (json: unknown): unknown => JSON.parse(JSON.stringify(json, (k, v) => (typeof v === 'function' ? undefined : v)));

  it('shows the ⓘ only when enabled and the term exists; otherwise the header is unchanged', () => {
    const plain = renderWithTheme(<SectionHeader kind="indicators" title="Monthly line" />);
    const base = shape(plain.toJSON());
    plain.unmount();
    for (const [enabled, info] of [[false, 'ma20'], [true, 'nope'], [true, undefined]] as const) {
      const v = renderWithTheme(<Provider enabled={enabled}><SectionHeader kind="indicators" title="Monthly line" info={info} /></Provider>);
      expect(shape(v.toJSON())).toEqual(base);
      v.unmount();
    }
    renderWithTheme(<Provider><SectionHeader kind="indicators" title="Monthly line" info="ma20" testID="h" /></Provider>);
    expect(screen.getByTestId('h-info')).toBeTruthy();
  });

  it('the ⓘ replaces the old help (?) while shown; help stays when explanations are off', () => {
    const help = { term: 'Old', definition: 'Old text' };
    const on = renderWithTheme(<Provider><SectionHeader kind="indicators" title="T" info="ma20" help={help} /></Provider>);
    expect(screen.queryByText('icon:help-circle-outline')).toBeNull();
    expect(screen.getByText('icon:information-circle-outline')).toBeTruthy();
    on.unmount();
    renderWithTheme(<Provider enabled={false}><SectionHeader kind="indicators" title="T" info="ma20" help={help} /></Provider>);
    expect(screen.getByText('icon:help-circle-outline')).toBeTruthy();
  });
});

describe('SectionHint', () => {
  it('shows once read, hides for good on 「不再顯示」 (persisted), and reports it', async () => {
    const storage = memoryStorage();
    const events: ExplainEvent[] = [];
    const first = renderWithTheme(<Provider hints={createHintStore(storage)} onEvent={(e) => events.push(e)}><SectionHint id="dash.market" text="The market in one line." /></Provider>);
    expect(screen.queryByText('The market in one line.')).toBeNull(); // not before the dismissed list is read
    await act(async () => {});
    expect(screen.getByText('The market in one line.')).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByRole('button', { name: 'Don’t show again' })); });
    expect(screen.queryByText('The market in one line.')).toBeNull();
    expect(events).toEqual([{ type: 'hint_dismissed', hint: 'dash.market' }]);
    first.unmount();
    renderWithTheme(<Provider hints={createHintStore(storage)}><SectionHint id="dash.market" text="The market in one line." /></Provider>);
    await act(async () => {});
    expect(screen.queryByText('The market in one line.')).toBeNull();
  });

  it('nothing when explanations are off or the app says it is not the first visit', async () => {
    const a = renderWithTheme(<Provider enabled={false}><SectionHint id="x" text="hint" /></Provider>);
    await act(async () => {});
    expect(a.toJSON()).toBeNull();
    a.unmount();
    const b = renderWithTheme(<Provider><SectionHint id="x" text="hint" visible={false} /></Provider>);
    expect(b.toJSON()).toBeNull();
  });
});
