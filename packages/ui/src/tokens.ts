/**
 * Campus ERP Design Tokens (matching Figma variables collection)
 */
export const colors = {
  board: '#23362F',         // Dark green sidebar
  boardHi: '#34503F',       // Selected sidebar row
  chalkText: '#E9EFEA',     // Sidebar text
  chalkMuted: '#9DB3A7',    // Sidebar secondary text
  chalk: '#F4F6F3',         // Page background
  paper: '#FFFFFF',         // Cards and tables
  text: '#22272B',          // Body text
  muted: '#5D676E',         // Muted/secondary text
  ink: '#1E3A5F',           // Primary buttons, links, focus outline
  inkSoft: '#E6ECF3',       // Subtle ink background
  marigold: '#E3A21A',      // Selected marker, active highlights
  mariSoft: '#FBF1DA',      // Subtle marigold tint
  red: '#B42318',           // Danger / error text & icons
  redSoft: '#FCE9E7',       // Danger background
  green: '#1F7A4D',         // Success text & icons
  greenSoft: '#E5F3EB',     // Success background
  line: '#D5DBD7',          // Borders and dividers
} as const;

export const typography = {
  fontFamily: '"Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  body: '14px / 20px',
  table: '13px / 18px',
  pageTitle: '24px / 32px',
} as const;
