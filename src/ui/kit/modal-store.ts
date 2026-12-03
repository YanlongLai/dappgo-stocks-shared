/**
 * App-wide modal state: one modal at a time, opened from anywhere (including
 * non-React helpers) and drawn by DappGoModalHost at the app root.
 *
 * The API matches the zustand store the apps used before (getState, setState,
 * subscribe, and a selector hook), without adding a dependency to the kit.
 */
import { useSyncExternalStore } from 'react';
import type { ModalActionVariant, ModalTone } from './styles';

export interface DappGoModalAction {
  label: string;
  onPress: () => void | Promise<void>;
  variant?: ModalActionVariant;
  /** Close the modal when pressed. Default true. */
  dismissOnPress?: boolean;
  disabled?: boolean;
}

export interface DappGoModalConfig {
  title: string;
  message?: string;
  /** Default: one primary "Close" button. */
  actions?: DappGoModalAction[];
  tone?: ModalTone;
  /** Icon name from the app's icon set; defaults by tone. */
  icon?: string;
  /** Shows a spinner instead of the buttons and blocks dismissal. */
  loading?: boolean;
  /** Tap outside to close. Default true. */
  closeOnBackdrop?: boolean;
  testID?: string;
}

export interface DappGoModalState {
  modal: DappGoModalConfig | null;
  openModal: (config: DappGoModalConfig) => void;
  closeModal: () => void;
}

type Listener = (state: DappGoModalState, previous: DappGoModalState) => void;
const listeners = new Set<Listener>();

function setState(partial: Partial<DappGoModalState> | ((s: DappGoModalState) => Partial<DappGoModalState>)): void {
  const previous = state;
  const next = typeof partial === 'function' ? partial(state) : partial;
  state = { ...state, ...next };
  listeners.forEach((l) => l(state, previous));
}

let state: DappGoModalState = {
  modal: null,
  openModal: (modal) => setState({ modal }),
  closeModal: () => setState({ modal: null }),
};

const getState = (): DappGoModalState => state;
function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Selector hook plus getState / setState / subscribe, as in zustand. */
export const useDappGoModalStore = Object.assign(
  function useDappGoModalStore<T>(selector: (s: DappGoModalState) => T): T {
    return useSyncExternalStore(subscribe, () => selector(state), () => selector(state));
  },
  { getState, setState, subscribe },
);

/** Show a modal from any action, including non-React helpers. */
export function showDappGoModal(config: DappGoModalConfig): void {
  state.openModal(config);
}

export function closeDappGoModal(): void {
  state.closeModal();
}
