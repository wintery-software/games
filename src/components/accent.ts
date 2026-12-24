/** The accent's fill, soft candy sky. Its text is always dark, under the mouse too. */
const FILL = 'bg-chosen text-chosen-foreground hover:text-chosen-foreground dark:bg-chosen dark:text-chosen-foreground dark:hover:text-chosen-foreground'
/** The one to press, or a tinted glass control that is on: a little off its own colour under the mouse (the plain button's own hover is white). */
export const ACCENT = `${FILL} hover:bg-chosen-lit dark:hover:bg-chosen-lit`
/** The one chosen among several, the same under the mouse. */
export const CHOSEN = `${FILL} hover:bg-chosen dark:hover:bg-chosen`
