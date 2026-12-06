'use client';
// Confirmation d'une action qui efface quelque chose (section, brouillon).

import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/src/components/ui/dialog';

export default function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="cockpit max-w-md bg-cockpit-surface-lowest font-cockpit-body">
        <DialogTitle className="font-cockpit-display text-lg font-bold text-cockpit-on-surface">{title}</DialogTitle>
        <DialogDescription className="text-sm leading-relaxed text-cockpit-on-surface-variant">{description}</DialogDescription>
        <div className="mt-2 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg px-4 text-sm font-semibold text-cockpit-on-surface hover:bg-cockpit-surface-low"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirm();
              onClose();
            }}
            className="h-10 rounded-lg bg-cockpit-error px-4 text-sm font-semibold text-cockpit-on-error hover:opacity-90"
          >
            {confirmLabel}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
