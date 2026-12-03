import { closeDappGoModal, showDappGoModal, useDappGoModalStore } from './modal-store';
import { DESTRUCTIVE_FILL, modalActionColors, modalToneColor, readableOn } from './styles';

describe('modal store', () => {
  beforeEach(() => useDappGoModalStore.getState().closeModal());

  it('opens a modal with its actions', () => {
    const onPress = jest.fn();
    showDappGoModal({ title: 'Confirm', message: 'Continue?', tone: 'warning', actions: [{ label: 'Continue', onPress }] });
    expect(useDappGoModalStore.getState().modal).toMatchObject({ title: 'Confirm', message: 'Continue?', tone: 'warning' });
    expect(useDappGoModalStore.getState().modal?.actions?.[0].onPress).toBe(onPress);
  });

  it('closes, and setState/subscribe behave like zustand', () => {
    const seen: Array<[string | undefined, string | undefined]> = [];
    const off = useDappGoModalStore.subscribe((s, prev) => seen.push([s.modal?.title, prev.modal?.title]));
    showDappGoModal({ title: 'Done' });
    useDappGoModalStore.setState({ modal: { title: 'Other' } });
    closeDappGoModal();
    off();
    showDappGoModal({ title: 'Unheard' });
    expect(seen).toEqual([['Done', undefined], ['Other', 'Done'], [undefined, 'Other']]);
  });
});

describe('modal colours', () => {
  const colors = { accent: '#5b6cf7', positive: '#00d966', border: '#2a3038', text: '#c9d1d9', textMuted: '#8b949e', textHeading: '#f0f6fc' };

  it('picks the more readable label on each fill', () => {
    expect(readableOn('#ffffff')).toBe('#111827');
    expect(readableOn('#4f5bd5')).toBe('#ffffff');
    expect(readableOn('#00d966')).toBe('#111827');
    expect(readableOn('#f5b740')).toBe('#111827');
    expect(readableOn(DESTRUCTIVE_FILL)).toBe('#ffffff');
  });

  it('maps variants to fills', () => {
    expect(modalActionColors('primary', colors)).toEqual({ fill: '#5b6cf7', border: '#5b6cf7', label: '#ffffff' });
    expect(modalActionColors('secondary', colors)).toEqual({ fill: 'transparent', border: '#2a3038', label: '#c9d1d9' });
    expect(modalActionColors('destructive', colors).fill).toBe(DESTRUCTIVE_FILL);
    expect(modalActionColors('success', colors).label).toBe('#111827');
  });

  it('warning is amber, error red, info muted', () => {
    expect(modalToneColor('warning', colors, false)).toBe('#d97706');
    expect(modalToneColor('error', colors, true)).toBe('#f87171');
    expect(modalToneColor('info', colors, true)).toBe('#8b949e');
  });
});
