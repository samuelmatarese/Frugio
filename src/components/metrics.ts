// Layout values shared by a component and the transition overlay that has to land exactly on it
// (CompartmentZoom). One place, so changing a padding moves both.

import { space, typography } from '@/theme';

/** Screen header (`Header` in ui.tsx): back arrow, title and subtitle. */
export const HEADER = {
  paddingHorizontal: 20,
  paddingVertical: space[2],
  gap: space[2],
  backIconSize: 28,
  /** Between title and subtitle. */
  textGap: 2,
} as const;

/** The bar at the top of every tab (`TabBar` in ui.tsx); tab content uses the same horizontal padding. */
export const TAB_BAR = {
  height: 44,
  paddingHorizontal: 20,
} as const;

/** Where the title and subtitle of a header with a back arrow sit, relative to the top of the safe area. */
export const headerTextFrame = () => {
  const titleHeight = typography.title.lineHeight ?? 26;
  const subtitleHeight = typography.caption.lineHeight ?? 16;
  const textHeight = titleHeight + HEADER.textGap + subtitleHeight;
  const rowHeight = Math.max(textHeight, HEADER.backIconSize);
  return {
    left: HEADER.paddingHorizontal + HEADER.backIconSize + HEADER.gap,
    right: HEADER.paddingHorizontal,
    titleTop: HEADER.paddingVertical + (rowHeight - textHeight) / 2,
    subtitleTop: HEADER.paddingVertical + (rowHeight - textHeight) / 2 + titleHeight + HEADER.textGap,
    titleHeight,
    backLeft: HEADER.paddingHorizontal,
    backTop: HEADER.paddingVertical + (rowHeight - HEADER.backIconSize) / 2,
  };
};

/** A compartment of the fridge (`CompartmentFace` in FridgeView). */
export const COMPARTMENT = {
  padding: space[2],
  gap: space[1],
  iconSize: 20,
} as const;

/** Where the compartment name sits inside its compartment. */
export const compartmentNameOffset = () => ({
  left: COMPARTMENT.padding,
  top: COMPARTMENT.padding + COMPARTMENT.iconSize + COMPARTMENT.gap,
  fontSize: typography.caption.fontSize ?? 12,
});
