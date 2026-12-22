import type { SeatType } from '@seatfirst/seat-picker/core';

/** Line colors per seat type, on the dark plan. */
export const TYPE_COLORS: Record<SeatType, string> = {
  standard: '#a9dcff',
  recliner: '#f2b880',
  couch: '#e6a3c8',
  wheelchair: '#3cb7cc',
  companion: '#8fe0c6',
};

export const SEAT_TYPES: { value: SeatType; label: string; color: string }[] = [
  { value: 'standard', label: 'Standard', color: TYPE_COLORS.standard },
  { value: 'recliner', label: 'Recliner', color: TYPE_COLORS.recliner },
  { value: 'couch', label: 'Couch', color: TYPE_COLORS.couch },
  { value: 'wheelchair', label: 'Wheelchair', color: TYPE_COLORS.wheelchair },
  { value: 'companion', label: 'Companion', color: TYPE_COLORS.companion },
];
