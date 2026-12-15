import React, { useEffect } from 'react';
import { Modal, type ModalProps } from 'react-native';
import { noteSheetOpen } from './sheet-activity';

/** A Modal that counts as an open sheet, so no ad opens over it. */
export function NotedModal({ visible = true, ...rest }: ModalProps) {
  useEffect(() => (visible ? noteSheetOpen() : undefined), [visible]);
  return <Modal visible={visible} {...rest} />;
}
