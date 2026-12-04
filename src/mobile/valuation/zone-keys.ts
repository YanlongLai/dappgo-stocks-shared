import type { ValuationZone } from './valuation-v2';

/** i18n key of each zone's label. Research wording only: where the price sits against the range. */
export const ZONE_LABEL_KEY: Record<ValuationZone, string> = {
  deep_below: 'valuationPro.zone.deepBelow',
  below: 'valuationPro.zone.below',
  within: 'valuationPro.zone.within',
  above: 'valuationPro.zone.above',
  far_above: 'valuationPro.zone.farAbove',
};

/** Short zone names for tight spaces such as the hub's count row. */
export const ZONE_SHORT_KEY: Record<ValuationZone, string> = {
  deep_below: 'valuationPro.zoneShort.deepBelow',
  below: 'valuationPro.zoneShort.below',
  within: 'valuationPro.zoneShort.within',
  above: 'valuationPro.zoneShort.above',
  far_above: 'valuationPro.zoneShort.farAbove',
};
