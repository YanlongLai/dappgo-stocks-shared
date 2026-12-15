export {
  DappGoUIProvider,
  useUITheme,
  createThemedStyles,
  scaleSize,
  fillTemplate,
  FALLBACK_THEME,
  UI_STRINGS_EN,
  type DappGoApp,
  type DappGoUIProviderProps,
  type UIColors,
  type UIIconRenderer,
  type UIGlassRenderer,
  type UIStringKey,
  type UITheme,
  type UITranslate,
} from './theme';
export { useReduceMotion, useReduceMotionSetting } from './useReduceMotion';
export { useReduceTransparency } from './useReduceTransparency';
export { IconButton, BackButton, type IconButtonProps, type BackButtonProps } from './IconButton';
export { Card, type CardProps } from './Card';
export { InfoCard, type InfoCardProps } from './InfoCard';
export { GLOW_OPACITY, INFO_CARD_RADIUS, type CardRank } from './info-card-style';
export { TapRow, TAP_ROW_MIN_HEIGHT, type TapRowProps, type TapRowValueTone } from './TapRow';
export { FlipCard, FlipHint, FLIP_MS, type FlipCardProps } from './FlipCard';
export { MarketPulseCard, type MarketPulseCardProps } from './MarketPulseCard';
export { TrendLine, TREND_DRAW_MS, type TrendLineProps } from './TrendLine';
export { ZoneMeter, type ZoneMeterProps, type ZoneMeterMark } from './ZoneMeter';
export { meterZone, valuationMeterPosition, type MeterZone, type ZoneMeterKind } from './zone-meter';
export { SettingsGroup, SettingsRow, type SettingsGroupProps, type SettingsRowProps } from './SettingsGroup';
export { contrastRatio, readableInk } from './contrast';
export { PricePill, type PricePillProps } from './PricePill';
export { Chip, ChipRow, SegmentedControl, type ChipProps, type SegmentedControlProps } from './Chip';
export { MetricCard, MetricGrid, type MetricCardProps, type MetricGridProps } from './MetricCard';
export { EmptyState, type EmptyStateProps } from './EmptyState';
export { SuggestedPicks, type Suggestion, type SuggestedPicksLabels, type SuggestedPicksProps } from './SuggestedPicks';
export { FadeIn, type FadeInProps } from './FadeIn';
export { Skeleton, type SkeletonProps } from './Skeleton';
export { DisclaimerNote, StaleNote, type DisclaimerNoteProps, type StaleNoteProps } from './QuietNotes';
export { NoticeBar, Toast, type NoticeBarProps, type ToastProps } from './StatusNotices';
export {
  Tile,
  TileGrid,
  TileSection,
  TileRow,
  useTileText,
  useActionCardTheme,
  type TileProps,
  type TileGridItem,
  type TileGridProps,
  type TileSectionProps,
  type TileRowProps,
} from './Tiles';
export { LoadingOverlay, overlayScale, LOADING_FADE_OUT_MS, type LoadingOverlayProps } from './LoadingOverlay';
export { AppStartupSurface, STARTUP_REVEAL_MS, type AppStartupSurfaceProps } from './AppStartupSurface';
export { PoweredByDappGo } from './PoweredByDappGo';
export { PriceTrendChart, recentCloses, chartDomain, TREND_DAYS, MAX_ALERT_LINES, type TrendPoint, type ChartAlertLine, type FormatNumber } from './PriceTrendChart';
export { SparkLine, sparkPoints, type SparkLineProps } from './SparkLine';
export { SwipeToDeleteCard, type SwipeDeleteHandler, type SwipeToDeleteCardProps } from './SwipeToDeleteCard';
export { AdFreeSheetView, type AdFreeSheetMode, type AdFreeSheetViewProps } from './AdFreeSheetView';
export {
  AdFreeNudgeCardView, INLINE_REMOVE_ADS_STYLE, ProPurchaseCardView, REMOVE_ADS_AD_GAP, REMOVE_ADS_LINK_HEIGHT, REMOVE_ADS_STRIP_HEIGHT,
  RemoveAdsLinkView, RemoveAdsStripView,
  type AdFreeNudgeCardViewProps, type ProPurchaseCardViewProps, type RemoveAdsLinkViewProps, type RemoveAdsStripViewProps,
} from './PurchaseEntries';
export {
  ThresholdAlertSheet, type ThresholdAlertDraft, type ThresholdAlertSheetLabels, type ThresholdAlertSheetProps,
} from './ThresholdAlertSheet';
export { AdNoticeOverlay } from './AdNoticeOverlay';
export {
  ReportEntryTile, CollapsibleListHeader, reportEntryToneColor,
  type ReportEntryTileProps, type ReportEntryLabels, type ReportEntryTone, type CollapsibleListHeaderProps,
} from './ReportEntry';
export {
  VerdictTile, MyStocksList, MarketQuad, DashboardBlocks, MARKET_QUAD_TILES,
  type VerdictTileProps, type VerdictBenchmark, type MyStocksListProps, type MyStocksListRow,
  type MarketQuadTile, type DashboardBlocksProps,
} from './SummaryDashboard';
export { Gauge, gaugeSegmentColor, type GaugeProps, type GaugeSize } from './Gauge';
export { HeaderActions, type HeaderActionsProps, type HeaderMenuItem } from './HeaderActions';
export {
  SignalGlance, GaugeRows, PeriodStrip, TurnBadge,
  type SignalGlanceProps, type GaugeRow, type GlanceDirection, type PeriodCell, type PeriodStripProps, type TurnBadgeProps,
} from './Glance';
export {
  ConditionChecklistCard, ConditionBlock, ConditionMetricRow, conditionVerdictColor,
  type ConditionChecklistCardProps, type ConditionChecklistRow,
} from './ConditionChecklist';
export { ValuationBandChart, type BandChartNumberFormat, type ValuationBandChartProps } from './ValuationBandChart';
export { AnalyticsIdLine, AppUserIdRow, SwitchRow, type CopyText } from './SettingsParts';
export { AiSummaryTile, estimateReadMinutes, OFFER_RECHECK_MS, OFFER_RECHECK_TIMES, type AiSummaryTileProps, type AiSummaryReveal, type AiSummaryBodyStyles } from './AiSummaryTile';
export { DappGoModal, DappGoModalHost, type DappGoModalProps } from './Modal';
export {
  useDappGoModalStore,
  showDappGoModal,
  closeDappGoModal,
  type DappGoModalAction,
  type DappGoModalConfig,
  type DappGoModalState,
} from './modal-store';
export { ScreenHeader, CollapsibleHeader, type HeaderBarProps, type ScreenHeaderProps, type CollapsibleHeaderProps } from './Header';
export {
  advanceHeaderScrollState,
  resetHeaderScrollState,
  headerContentTopPadding,
  DEFAULT_HEADER_SCROLL_CONFIG,
  INITIAL_HEADER_SCROLL_STATE,
  HEADER_ROW_HEIGHT,
  HEADER_CONTROL_INSET,
  type HeaderScrollConfig,
  type HeaderScrollState,
  type HeaderVisibility,
  type HeaderContentInset,
} from './header-scroll';
export { KitViewportContext, useKitViewport, useIsTablet } from './viewport';
export { KIT_PALETTES, UI_COLOR_KEYS, pickUIColors, withIndigoAccent } from './palettes';
export { SectionHeader, type SectionHeaderProps, type SectionHeaderAction, type SectionHeaderHelp, type SectionHeaderCollapse, type SectionHeaderIcon, type SectionHeaderBaseProps } from './SectionHeader';
export { SECTION_ICONS, SECTION_KINDS, sectionIcon, type SectionKind } from './section-icons';
export {
  CARD_RADIUS,
  CARD_PADDING,
  CARD_GAP_BELOW,
  SECTION_GAP,
  SECTION_HEADER_GAP,
  SECTION_BODY_GAP,
  cardShadow,
  cardSurface,
  skeletonColors,
  staleDotColor,
  noticeColors,
  tileTextStyles,
  tileRowHeight,
  TILE_GAP,
  TILE_RADIUS,
  type TileText,
  modalToneColor,
  modalActionColors,
  readableOn,
  DESTRUCTIVE_FILL,
  type ModalTone,
  type ModalActionVariant,
  TOAST_HOLD_MS,
  type NoticeTone,
  iconButtonColors,
  ICON_BUTTON_SIZE,
  type IconButtonVariant,
  type StaleTone,
  type SkeletonTone,
  hairlineColor,
  priceColor,
  priceVariantForChange,
  eyebrowText,
  chipColors,
  suggestionsToAdd,
  type SuggestionTone,
  metricToneColor,
  metricColumns,
  type MetricTone,
  type MetricSize,
  type CardVariant,
  type CardPadding,
  type PriceVariant,
  type PriceSize,
} from './styles';
export { WelcomePager, type WelcomePage, type WelcomePagerLabels, type WelcomePagerProps, type WelcomeResult } from './WelcomePager';
export {
  GuideProvider, GuideTarget, useGuideTour, tourLayout, dimPath, BUBBLE_ROOM,
  GUIDE_TARGET_KINDS, tourTargetProblems, sameRect, measureInWindow,
  type GuideStep, type GuideTourLabels, type GuideTourRun, type GuideTourResult, type GuideInsets,
  type GuideTargetKind, type TourTargetProblem, type GuideSettle, type GuideMeasure,
} from './GuideTour';
// 2.0.8 (0.55.0): tour sections, daily steps, explanations, featured entry, valuation palette.
export { GuideSection, SectionStack, type GuideSectionProps, type SectionStackProps } from './GuideSection';
export { SectionBodyContext, SectionBodyReset, SectionStackContext, useCardGapBelow } from './section-context';
export {
  DailyStepsCard, useDailySteps, useSeenOnScreen, isMostlyOnScreen, createUserActionGate, type UserActionGate,
  type DailyStepItem, type DailyStepsLabels, type DailyStepsCardProps, type UseDailySteps, type SeenOnScreenOptions,
} from './DailySteps';
export {
  ExplainProvider, ExplainSheet, InfoButton, SectionHint, useExplainEntry,
  type ExplainLabels, type ExplainProviderProps, type InfoButtonProps, type SectionHintProps,
} from './Explain';
export {
  FeatureEntryCard, FeatureSection, FEATURE_ACCENT, featureAccent, type FeatureEntryCardProps, type FeatureSectionProps, type FeatureEntryBadge,
} from './FeatureEntryCard';
export { RangePositionBar, medianLabelFits, type RangePositionBarProps } from './RangePositionBar';
export {
  VALUATION_BANDS, VALUATION_BAND_COLORS, BAND_LABEL_KEY, ZONE_LEVEL_KEY, RANGE_BAR_LOW_AT, RANGE_BAR_HIGH_AT,
  zoneBand, priceBand, valuationBandColor, valuationZoneColor, valuationBandTint, zoneWording, rangePosition,
  type ValuationBand,
} from '../../mobile/valuation/zone-palette';
export type { GlossaryEntry, Glossary, ExplainEvent, HintStore } from '../../mobile/guide/explain';
export { createHintStore } from '../../mobile/guide/explain';
export type { DailyStepsEvent, DailyStepsState, DailyStepsController, MarketTimeZone } from '../../mobile/guide/daily-steps';
export { createDailySteps, marketDayKey, msUntilNextMarketDay } from '../../mobile/guide/daily-steps';
// 2.1.0: content cards. Wording comes in through `text` (mobile/i18n/card-text); rules are in src/mobile.
export { ConclusionCard, CONCLUSION_KEYS, MAX_CONCLUSION_POINTS, type ConclusionCardProps, type ConclusionAnalysis, type ConclusionDirection, type ConclusionPoint, type ConclusionPointKind } from './ConclusionCard';
export { KeyLevels, type KeyLevelsProps } from './KeyLevels';
export { ConditionsFlip, type ConditionsFlipProps } from './ConditionsFlip';
export { ValuationEntry, ValuationConclusion, type ValuationEntryProps, type ValuationConclusionProps } from './ValuationCards';
export { PicksCard, type PicksCardProps } from './PicksCard';
export { DailyProgressCard, useDailyStreak, type DailyProgressCardProps, type DailyProgressStep } from './DailyProgress';
export {
  RewardSheet, PermissionSheet, PermissionSheetHost, NotificationCard, REWARD_SHEET_KEYS, PERMISSION_SHEET_KEYS, NOTIFICATION_CARD_KEYS,
  type RewardSheetProps, type RewardOfferContent, type PermissionSheetProps, type NotificationCardProps, type NotificationExample, type SheetFact,
} from './Sheets';
export { BottomSheet, useAfterClose, type BottomSheetProps } from './BottomSheet';
export { isSheetOpen, subscribeSheetOpen } from './sheet-activity';
export { CardTag, CardHeadline, CardButton, QuietButton } from './card-parts';
export { useRewardUnlock, type RewardUnlock, type RewardOfferTexts } from './useRewardUnlock';
export {
  DATA_STAMP_KEYS, DEFAULT_CARD_FORMAT, dictionaryText, joinLine, messageText, stampMessage,
  type CardFormat, type CardMessage, type CardText, type DataStamp, type DataState,
} from '../../mobile/i18n/card-text';
export { headlineParts, type HeadlinePart, type HeadlineTone } from '../../mobile/market/headline';
export { resetRewardUnlocksForTests } from './useRewardUnlock';
