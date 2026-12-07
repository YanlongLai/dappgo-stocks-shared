import React from 'react';
import { fireEvent } from '@testing-library/react-native';
import { renderWithTheme } from '../kit/testing';
import { CompactTitleBar, type ScrollChromeLabels, type ScrollChromeTheme } from './ScrollChrome';

const theme: ScrollChromeTheme = {
  accent: '#5b6cf7', onAccent: '#fff', card: '#15191f', border: '#30363d', background: '#0d1117',
  textHeading: '#f0f6fc', textMuted: '#8b949e', text: { label: { fontSize: 13 }, body: { fontSize: 16 } },
};
const labels = { backToTop: 'Back to top', back: 'Back' } as ScrollChromeLabels;

describe('CompactTitleBar', () => {
  it('uses the kit back button, the same one ScreenHeader shows', () => {
    const onBack = jest.fn();
    const view = renderWithTheme(<CompactTitleBar title="Alerts" onBack={onBack} onTitlePress={jest.fn()} top={47} theme={theme} labels={labels} />);
    const back = view.getByTestId('scroll-chrome-title-back');
    expect(back.props.accessibilityLabel).toBe('Back');
    expect(view.getByText('icon:chevron-back')).toBeTruthy();
    expect(view.queryByText('‹')).toBeNull();
    fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('keeps the title centred when there is no back action', () => {
    const view = renderWithTheme(<CompactTitleBar title="Alerts" onTitlePress={jest.fn()} top={0} theme={theme} labels={labels} />);
    expect(view.queryByTestId('scroll-chrome-title-back')).toBeNull();
    expect(view.getByText('Alerts')).toBeTruthy();
  });
});
